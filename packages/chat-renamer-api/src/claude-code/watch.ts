/**
 * Turns the files of Claude Code into events: sessions that start, their first prompt, status and title. Watches the
 * registry folder and the transcripts of the listed sessions, and polls as the safety net for a missed file event.
 * Specification: openspec/specs/chat-renamer-api/claude-code-sessions/spec.md
 */
import { watch as fsWatch } from "node:fs";

import { claudeSessionsDir } from "./config-home";
import { type ClaudeSession, type ClaudeSessionStatus, readClaudeSessions } from "./registry";
import {
  type ClaudePrompt,
  claudeTitle,
  locateClaudeTranscript,
  readTranscriptDigest,
  type TranscriptDigest,
} from "./transcript";

export type ClaudeWatchEvent =
  | { type: "started"; session: ClaudeSession }
  | { type: "prompt"; session: ClaudeSession; prompt: ClaudePrompt }
  | {
      type: "status";
      session: ClaudeSession;
      from: ClaudeSessionStatus | undefined;
      to: ClaudeSessionStatus | undefined;
    }
  | { type: "title"; session: ClaudeSession; title: string };

/** Watches a file or folder; `onChange` runs for every file system event. */
export type PathWatcher = (path: string, onChange: () => void) => { close(): void };

/** Timers, injectable so a test controls time. Both return a function that cancels. */
export type Scheduler = {
  after(ms: number, fn: () => void): () => void;
  every(ms: number, fn: () => void): () => void;
};

export type ClaudeWatch = {
  /** The sessions that existed when the watch started. They are not delivered as events. */
  snapshot: ClaudeSession[];
  /** Resolves when no read is running or waiting. */
  whenIdle(): Promise<void>;
  dispose(): void;
};

export const realScheduler: Scheduler = {
  after: (ms, fn) => {
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  },
  every: (ms, fn) => {
    const timer = setInterval(fn, ms);
    timer.unref?.();
    return () => clearInterval(timer);
  },
};

/** `fs.watch` that never throws: a path that cannot be watched is left to the poll. */
export const watchWithFs: PathWatcher = (path, onChange) => {
  try {
    const watcher = fsWatch(path, () => onChange());
    watcher.on("error", () => undefined);
    return { close: () => watcher.close() };
  } catch {
    return { close: () => undefined };
  }
};

type Tracked = {
  status: ClaudeSessionStatus | undefined;
  title: string | undefined;
  promptDelivered: boolean;
  transcript?: string;
  digest?: TranscriptDigest;
  closeTranscript?: () => void;
};

/**
 * Starts watching. Resolves after the first read, so the snapshot is known before any event can come. Read errors go
 * to `onError` and never stop the watch.
 */
export const watchClaudeSessions = async ({
  configHome,
  onEvent,
  onError = () => undefined,
  pollMs = 5000,
  debounceMs = 100,
  isRunning,
  readSessions = readClaudeSessions,
  scheduler = realScheduler,
  watchPath = watchWithFs,
}: {
  configHome: string;
  onEvent: (event: ClaudeWatchEvent) => void;
  onError?: (error: unknown) => void;
  pollMs?: number;
  debounceMs?: number;
  isRunning?: (pid: number) => boolean;
  readSessions?: typeof readClaudeSessions;
  scheduler?: Scheduler;
  watchPath?: PathWatcher;
}): Promise<ClaudeWatch> => {
  const tracked = new Map<string, Tracked>();
  let disposed = false;
  let running: Promise<void> | undefined;
  let again = false;
  let cancelDebounce: (() => void) | undefined;
  let closeFolder: (() => void) | undefined;

  const report = (error: unknown): void => {
    try {
      onError(error);
    } catch {}
  };
  const emit = (event: ClaudeWatchEvent): void => {
    try {
      onEvent(event);
    } catch (error) {
      report(error);
    }
  };

  const schedule = (): void => {
    if (disposed || cancelDebounce) {
      return;
    }
    cancelDebounce = scheduler.after(debounceMs, () => {
      cancelDebounce = undefined;
      void refresh();
    });
  };

  const follow = async (session: ClaudeSession, state: Tracked, emitEvents: boolean): Promise<void> => {
    if (!state.transcript) {
      state.transcript = await locateClaudeTranscript({ configHome, sessionId: session.sessionId, cwd: session.cwd });
      if (state.transcript) {
        state.closeTranscript = watchPath(state.transcript, schedule).close;
      }
    }
    if (!state.transcript) {
      return;
    }
    const digest = await readTranscriptDigest(state.transcript, state.digest);
    if (!digest) {
      throw new Error(`cannot read the transcript of Claude Code session ${session.sessionId}`);
    }
    state.digest = digest;
    if (!state.promptDelivered && digest.firstPrompt) {
      state.promptDelivered = true;
      if (emitEvents) {
        emit({ type: "prompt", session, prompt: digest.firstPrompt });
      }
    }
    const title = claudeTitle(digest);
    if (title !== undefined && title !== state.title) {
      state.title = title;
      if (emitEvents) {
        emit({ type: "title", session, title });
      }
    }
  };

  const read = async (initial: boolean): Promise<ClaudeSession[]> => {
    let sessions: ClaudeSession[];
    try {
      sessions = await readSessions({ configHome, ...(isRunning ? { isRunning } : {}) });
    } catch (error) {
      report(error);
      return [];
    }
    if (disposed) {
      return sessions;
    }
    if (!closeFolder) {
      closeFolder = watchPath(claudeSessionsDir(configHome), schedule).close;
    }
    const listed = new Set(sessions.map((session) => session.sessionId));
    for (const [sessionId, state] of tracked) {
      if (!listed.has(sessionId)) {
        state.closeTranscript?.();
        tracked.delete(sessionId);
      }
    }
    for (const session of sessions) {
      if (disposed) {
        break;
      }
      let state = tracked.get(session.sessionId);
      const created = state === undefined;
      if (!state) {
        state = { status: session.status, title: undefined, promptDelivered: false };
        tracked.set(session.sessionId, state);
        if (!initial) {
          emit({ type: "started", session });
        }
      }
      try {
        // A session that exists at start only has its baseline recorded: what it holds then is not an event.
        await follow(session, state, !initial);
      } catch (error) {
        report(error);
      }
      if (!created && state.status !== session.status) {
        const from = state.status;
        state.status = session.status;
        emit({ type: "status", session, from, to: session.status });
      }
    }
    return sessions;
  };

  const refresh = (): Promise<void> => {
    if (disposed) {
      return Promise.resolve();
    }
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await read(false);
      } while (again && !disposed);
    })().finally(() => {
      running = undefined;
    });
    return running;
  };

  const snapshot = await read(true);
  const cancelPoll = scheduler.every(pollMs, () => void refresh());

  return {
    snapshot,
    whenIdle: async () => {
      while (running) {
        await running;
      }
    },
    dispose: () => {
      disposed = true;
      cancelPoll();
      cancelDebounce?.();
      cancelDebounce = undefined;
      closeFolder?.();
      for (const state of tracked.values()) {
        state.closeTranscript?.();
      }
      tracked.clear();
    },
  };
};
