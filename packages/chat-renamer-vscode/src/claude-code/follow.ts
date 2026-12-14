/**
 * Follows the Claude Code sessions of this window and renames a new session from its first prompt.
 * Specification: openspec/specs/chat-renamer/claude-code-renaming/spec.md
 */
import { existsSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import {
  applyRenameRequest,
  type ClaudePrompt,
  type ClaudeSession,
  claudeSessionsDir,
  type Logger,
  locateClaudeTranscript,
  type RenameOptions,
  readClaudeSessions,
  readClaudeTitle,
  titleEventDecision,
  watchClaudeSessions,
  writeClaudeTitle,
} from "chat-renamer-api";

import type { PanelTab } from "./panel-tabs";

export type ClaudeTitleChange = { sessionId: string; title: string; cwd?: string };

export type ClaudeFollowInput = {
  log: Logger;
  /** Patterns of the renamer; read when a prompt arrives, so a settings change applies. */
  options: RenameOptions;
  configHome: string;
  workspaceFolders: readonly string[];
  /** Epoch ms the renamer started. A session whose first prompt is older is not renamed by this source. */
  startedAtMs: number;
  now: () => number;
  /** Lines of the first prompt tested for a rename request. */
  maxLines: number;
  /** The open Claude Code tabs of this window. Best effort: a failure leaves the numbering to the registry. */
  panelTabs?: () => Promise<PanelTab[]>;
  /** Told of every title of a followed session, also the one this source wrote. A failure is logged only. */
  onTitle?: (change: ClaudeTitleChange) => void | Promise<void>;
  /** Seams of the session watch, for tests. */
  watch?: Partial<Parameters<typeof watchClaudeSessions>[0]>;
};

export type ClaudeFollow = { dispose(): void };

const within = (folder: string, cwd: string): boolean => {
  const path = relative(resolve(folder), resolve(cwd));
  return path === "" || (!path.startsWith("..") && !isAbsolute(path));
};

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Starts following. Resolves once the sessions that exist are known; they are never renamed as new. */
export const startClaudeFollow = async (input: ClaudeFollowInput): Promise<ClaudeFollow> => {
  const { configHome, options, now, startedAtMs, maxLines } = input;
  const log = input.log.child("claude-code");
  const isRunning = input.watch?.isRunning;
  log.info("following Claude Code sessions", { configHome, folders: input.workspaceFolders.length });
  if (!existsSync(claudeSessionsDir(configHome))) {
    log.info("no sessions folder in the Claude Code config home yet", { configHome });
  }

  const followed = (session: ClaudeSession): boolean =>
    session.entrypoint === "claude-vscode" &&
    session.cwd !== undefined &&
    input.workspaceFolders.some((folder) => within(folder, session.cwd as string));

  const titleOf = async (session: Pick<ClaudeSession, "sessionId" | "cwd">): Promise<string | undefined> => {
    const file = await locateClaudeTranscript({ configHome, sessionId: session.sessionId, cwd: session.cwd });
    return file ? readClaudeTitle(file) : undefined;
  };

  const peerTitles = async (selfId: string): Promise<string[]> => {
    const titles: string[] = [];
    const sessions = await readClaudeSessions({ configHome, ...(isRunning ? { isRunning } : {}) });
    for (const session of sessions) {
      if (session.sessionId !== selfId && followed(session)) {
        const title = await titleOf(session);
        if (title) {
          titles.push(title);
        }
      }
    }
    try {
      for (const tab of (await input.panelTabs?.()) ?? []) {
        if (tab.sessionId !== selfId) {
          titles.push(tab.title);
        }
      }
    } catch (error) {
      log.debug("open Claude Code tabs unreadable, numbering by the registry only", { detail: message(error) });
    }
    return titles;
  };

  const onPrompt = async (session: ClaudeSession, prompt: ClaudePrompt): Promise<void> => {
    const sessionId = session.sessionId;
    const renameOptions: RenameOptions = { ...options, log, peerTitles };
    await titleEventDecision(
      { sessionId, title: await titleOf(session) },
      {
        ...renameOptions,
        readFirstPrompt: async () => prompt,
        now,
        notBeforeMs: startedAtMs,
        maxLines,
        decisionLog: log.child("title-event"),
      },
      (request) =>
        applyRenameRequest(sessionId, request, renameOptions, async (title) => {
          const written = await writeClaudeTitle({ configHome, sessionId, cwd: session.cwd, title });
          if (written === "skipped") {
            throw new Error(`session ${sessionId} has no transcript`);
          }
        }),
    );
  };

  const failed = (what: string, session: ClaudeSession) => (error: unknown) =>
    log.error(what, error, { session: session.sessionId });

  const watch = await watchClaudeSessions({
    ...input.watch,
    configHome,
    onError: (error) => log.warn("reading Claude Code sessions failed", { detail: message(error) }),
    onEvent: (event) => {
      if (!followed(event.session)) {
        return;
      }
      if (event.type === "prompt") {
        void onPrompt(event.session, event.prompt).catch(failed("rename failed", event.session));
      } else if (event.type === "title") {
        const change: ClaudeTitleChange = { sessionId: event.session.sessionId, title: event.title };
        if (event.session.cwd !== undefined) {
          change.cwd = event.session.cwd;
        }
        try {
          Promise.resolve(input.onTitle?.(change)).catch(failed("title callback failed", event.session));
        } catch (error) {
          failed("title callback failed", event.session)(error);
        }
      }
    },
  });
  return { dispose: () => watch.dispose() };
};
