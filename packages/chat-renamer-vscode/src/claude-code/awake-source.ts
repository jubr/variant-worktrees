/**
 * Awake input from Claude Code: true while a Claude Code process of this window works, that is while the `status` of
 * its registry record is `busy` or `shell`. A permission prompt (`waiting`) and `idle` do not count.
 * Specification: openspec/specs/chat-renamer/claude-code-awake/spec.md
 */
import { isAbsolute, relative, resolve } from "node:path";
import {
  type ClaudeSession,
  claudeSessionsDir,
  type PathWatcher,
  readClaudeSessions,
  realScheduler,
  type Scheduler,
  watchWithFs,
} from "chat-renamer-api";

export type ClaudeAwakeSource = {
  /** Whether a followed session is busy or running a shell command at the last read. */
  active(): boolean;
  dispose(): void;
};

export type ClaudeAwakeInput = {
  configHome: () => string;
  workspaceFolders: () => readonly string[];
  /** Called with the new value each time it changes. */
  onActive: (active: boolean) => void;
  /** Seams for tests. */
  watch?: {
    isRunning?: (pid: number) => boolean;
    pollMs?: number;
    debounceMs?: number;
    scheduler?: Scheduler;
    watchPath?: PathWatcher;
  };
};

const within = (folder: string, cwd: string): boolean => {
  const path = relative(resolve(folder), resolve(cwd));
  return path === "" || (!path.startsWith("..") && !isAbsolute(path));
};

const working = (session: ClaudeSession): boolean => session.status === "busy" || session.status === "shell";

export const startClaudeAwakeSource = (input: ClaudeAwakeInput): ClaudeAwakeSource => {
  const {
    isRunning,
    pollMs = 5000,
    debounceMs = 100,
    scheduler = realScheduler,
    watchPath = watchWithFs,
  } = input.watch ?? {};
  let active = false;
  let disposed = false;
  let reading = false;
  let again = false;
  let cancelDebounce: (() => void) | undefined;

  const set = (next: boolean): void => {
    if (next !== active) {
      active = next;
      input.onActive(next);
    }
  };

  const read = async (): Promise<void> => {
    if (reading) {
      again = true;
      return;
    }
    reading = true;
    try {
      do {
        again = false;
        const sessions = await readClaudeSessions({
          configHome: input.configHome(),
          ...(isRunning ? { isRunning } : {}),
        });
        const folders = input.workspaceFolders();
        if (!disposed) {
          set(
            sessions.some(
              (session) =>
                working(session) &&
                session.entrypoint === "claude-vscode" &&
                session.cwd !== undefined &&
                folders.some((folder) => within(folder, session.cwd as string)),
            ),
          );
        }
      } while (again && !disposed);
    } catch {
      // A failed read keeps the last value; the next event or poll reads again.
    } finally {
      reading = false;
    }
  };

  const schedule = (): void => {
    if (disposed || cancelDebounce) {
      return;
    }
    cancelDebounce = scheduler.after(debounceMs, () => {
      cancelDebounce = undefined;
      void read();
    });
  };

  const folder = watchPath(claudeSessionsDir(input.configHome()), schedule);
  const cancelPoll = scheduler.every(pollMs, () => void read());
  void read();

  return {
    active: () => active,
    dispose: () => {
      if (disposed) {
        return;
      }
      disposed = true;
      cancelPoll();
      cancelDebounce?.();
      folder.close();
      set(false);
    },
  };
};
