/**
 * Renames the Claude Code sessions that existed before the renamer started, within `renameExistingDays` days.
 * Specification: openspec/specs/chat-renamer/claude-code-renaming/spec.md
 */
import { isAbsolute, relative, resolve } from "node:path";
import {
  type ExistingChat,
  findRenameRequest,
  type Logger,
  listClaudeTranscripts,
  planExistingRenames,
  type RenameOptions,
  readClaudeTitle,
  readFirstClaudePrompt,
  writeClaudeTitle,
} from "chat-renamer-api";

const DAY_MS = 86_400_000;

export type ClaudeExistingTrigger = "startup" | "setting changed" | "command";

export type ClaudeExistingResult = {
  listed: number;
  examined: number;
  renamed: Array<{ sessionId: string; title: string; previousTitle?: string; createdAtMs: number }>;
  failed: Array<{ sessionId: string; error: string }>;
};

export type ClaudeExistingOutcome =
  | { kind: "off"; setting: string }
  | { kind: "done"; setting: string; result: ClaudeExistingResult }
  | { kind: "failed"; setting: string; error: string };

export type ClaudeExistingInput = {
  log: Logger;
  options: RenameOptions;
  configHome: () => string;
  workspaceFolders: () => readonly string[];
  /** Epoch ms the renamer started. The window ends here; the realtime source owns everything later. */
  startedAtMs: number;
  days: () => number;
  now?: () => number;
  /** Sessions an earlier run examined, so a title the user changed by hand stays. */
  isRecorded?: (sessionId: string) => boolean;
  record?: (sessionIds: string[]) => void | Promise<void>;
  /** The setting name for log lines, such as `chat-renamer.renameExistingDays`. */
  settingName?: string;
};

export type ClaudeExistingRunner = {
  run(trigger: ClaudeExistingTrigger, options?: { ignoreRecord?: boolean }): Promise<ClaudeExistingOutcome>;
};

const within = (folders: readonly string[], cwd: string): boolean =>
  folders.some((folder) => {
    const path = relative(resolve(folder), resolve(cwd));
    return path === "" || (!path.startsWith("..") && !isAbsolute(path));
  });

export const createClaudeExistingRunner = (input: ClaudeExistingInput): ClaudeExistingRunner => {
  const log = input.log.child("claude-code").child("existing-chats");
  const now = input.now ?? Date.now;
  const settingName = input.settingName ?? "renameExistingDays";
  let queue: Promise<unknown> = Promise.resolve();

  const execute = async (trigger: ClaudeExistingTrigger, ignoreRecord: boolean): Promise<ClaudeExistingOutcome> => {
    const windowDays = input.days();
    const setting = `${settingName}=${windowDays}`;
    if (windowDays === 0) {
      log.debug(`off, nothing to do for ${trigger}: ${setting}`);
      return { kind: "off", setting };
    }
    const began = now();
    const notBeforeMs = input.startedAtMs - windowDays * DAY_MS;
    const folders = input.workspaceFolders();
    log.debug(
      `run started by ${trigger}, obeying ${setting}: sessions created from ${new Date(notBeforeMs).toISOString()}`,
    );
    try {
      const listed = await listClaudeTranscripts({ configHome: input.configHome(), workspaceFolders: folders });
      const candidates: ExistingChat[] = [];
      const examined: string[] = [];
      for (const entry of listed) {
        if (!ignoreRecord && input.isRecorded?.(entry.sessionId)) {
          continue;
        }
        if (entry.mtimeMs < notBeforeMs) {
          continue;
        }
        const prompt = await readFirstClaudePrompt(entry.file);
        if (!prompt || prompt.submittedAtMs === undefined) {
          continue;
        }
        if (prompt.cwd !== undefined && !within(folders, prompt.cwd)) {
          continue;
        }
        if (prompt.submittedAtMs < notBeforeMs) {
          continue;
        }
        examined.push(entry.sessionId);
        if (prompt.submittedAtMs >= input.startedAtMs) {
          continue;
        }
        const request = findRenameRequest(prompt.text, input.options.patterns ?? []);
        if (request.kind === "rename") {
          candidates.push({
            sessionId: entry.sessionId,
            currentTitle: await readClaudeTitle(entry.file),
            createdAtMs: prompt.submittedAtMs,
            request,
          });
        }
      }

      const result: ClaudeExistingResult = {
        listed: listed.length,
        examined: examined.length,
        renamed: [],
        failed: [],
      };
      const byId = new Map(candidates.map((chat) => [chat.sessionId, chat]));
      for (const planned of planExistingRenames(candidates)) {
        try {
          const written = await writeClaudeTitle({
            configHome: input.configHome(),
            sessionId: planned.sessionId,
            title: planned.title,
          });
          if (written === "skipped") {
            throw new Error("no transcript");
          }
          result.renamed.push({
            ...planned,
            previousTitle: byId.get(planned.sessionId)?.currentTitle,
            createdAtMs: byId.get(planned.sessionId)?.createdAtMs ?? 0,
          });
          log.debug(
            `renamed ${planned.sessionId}: ${JSON.stringify(byId.get(planned.sessionId)?.currentTitle ?? null)} -> ${JSON.stringify(planned.title)} (existing sessions plan)`,
          );
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          result.failed.push({ sessionId: planned.sessionId, error: detail });
          log.warn(`could not rename ${planned.sessionId}: ${detail}`);
        }
      }
      await input.record?.(examined);
      const skipped = result.listed - result.renamed.length;
      log.debug(
        `run finished (${trigger}, ${setting}): listed ${result.listed}, renamed ${result.renamed.length}, skipped ${skipped} in ${Math.max(0, now() - began)}ms`,
      );
      return { kind: "done", setting, result };
    } catch (error) {
      log.error(`run failed (${trigger}, ${setting})`, error);
      return { kind: "failed", setting, error: error instanceof Error ? error.message : String(error) };
    }
  };

  return {
    run: (trigger, { ignoreRecord = false } = {}) => {
      const next = queue.then(() => execute(trigger, ignoreRecord));
      queue = next;
      return next;
    },
  };
};
