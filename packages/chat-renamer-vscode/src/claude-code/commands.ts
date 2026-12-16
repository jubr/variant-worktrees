/**
 * The rename commands of the renamer for Claude Code sessions: rename, rename from a prompt, set an emoji and rename
 * the active session. The command layer asks {@link ClaudeCommands.has} first and handles any other id as a Cursor chat.
 * Specification: openspec/specs/chat-renamer/claude-code-commands/spec.md
 */
import {
  applyRenameRequest,
  findRenameRequest,
  type Logger,
  locateClaudeTranscript,
  type RenameOptions,
  readClaudeTitle,
  readFirstClaudePrompt,
  titleEventDecision,
  withLeadingEmoji,
  writeClaudeTitle,
} from "chat-renamer-api";

import type { PanelTab } from "./panel-tabs";
import { createClaudeWindow } from "./window";

export type ClaudeCommandsInput = {
  log: Logger;
  /** Patterns of the renamer; read when a command runs, so a settings change applies. */
  options: RenameOptions;
  configHome: () => string;
  workspaceFolders: () => readonly string[];
  /** Whether the provider `Claude Code Extension` is enabled now. */
  providerOn: () => boolean;
  panelTabs?: () => Promise<PanelTab[]>;
  /** Replaces the pid check of the registry. For tests. */
  isRunning?: (pid: number) => boolean;
};

export type ActiveSessionOutcome =
  | { kind: "renamed"; sessionId: string; title: string }
  | { kind: "kept"; sessionId: string; reason: string }
  | { kind: "none"; reason: "no chat found" };

export type ClaudeCommands = {
  /** Whether `id` is a Claude Code session with a transcript and the provider is on. */
  has(id: string): Promise<boolean>;
  rename(id: string, title: string): Promise<void>;
  /** Resolves false when the prompt holds no rename request. Throws the reason of a malformed request. */
  renameFromPrompt(id: string, prompt: string): Promise<boolean>;
  /** Resolves with the resulting title. */
  setEmoji(id: string, emoji: string): Promise<string>;
  /** Renames the session of this window that was updated last, from its whole first prompt and with no age limit. */
  renameActive(): Promise<ActiveSessionOutcome>;
};

export const createClaudeCommands = (input: ClaudeCommandsInput): ClaudeCommands => {
  const log = input.log.child("claude-code");
  const window = createClaudeWindow({
    log,
    configHome: input.configHome,
    workspaceFolders: input.workspaceFolders,
    panelTabs: input.panelTabs,
    isRunning: input.isRunning,
  });
  const transcript = (sessionId: string, cwd?: string): Promise<string | undefined> =>
    locateClaudeTranscript({ configHome: input.configHome(), sessionId, cwd });

  const write = async (sessionId: string, title: string, cwd?: string): Promise<void> => {
    const written = await writeClaudeTitle({ configHome: input.configHome(), sessionId, title, cwd });
    if (written === "skipped") {
      throw new Error(`session ${sessionId} has no transcript`);
    }
  };
  const renameOptions = (): RenameOptions => ({ ...input.options, log, peerTitles: window.peerTitles });

  return {
    has: async (id) => input.providerOn() && (await transcript(id)) !== undefined,

    rename: async (id, title) => {
      log.info(`rename ${id}: explicit title; title ${JSON.stringify(title.trim())}`);
      await write(id, title);
    },

    renameFromPrompt: async (id, prompt) => {
      const request = findRenameRequest(prompt, input.options.patterns ?? []);
      if (request.kind === "none") {
        return false;
      }
      if (request.kind === "error") {
        throw new Error(`/chat-rename: ${request.reason}`);
      }
      await applyRenameRequest(id, request, renameOptions(), (title) => write(id, title));
      return true;
    },

    setEmoji: async (id, emoji) => {
      const file = await transcript(id);
      const current = file === undefined ? undefined : await readClaudeTitle(file);
      if (current === undefined || current.trim().length === 0) {
        throw new Error(`Claude Code session ${id} has no title yet`);
      }
      const title = withLeadingEmoji(current, emoji);
      if (title !== current) {
        await write(id, title);
      }
      return title;
    },

    renameActive: async () => {
      const sessions = (await window.sessions()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      const session = sessions[0];
      if (session === undefined) {
        return { kind: "none", reason: "no chat found" };
      }
      const sessionId = session.sessionId;
      const file = await transcript(sessionId, session.cwd);
      const prompt = file === undefined ? undefined : await readFirstClaudePrompt(file);
      const options = renameOptions();
      let renamed: string | undefined;
      const decision = await titleEventDecision(
        { sessionId, title: await window.titleOf(session) },
        {
          ...options,
          readFirstPrompt: async () => prompt,
          notBeforeMs: Number.NEGATIVE_INFINITY,
          maxAgeMs: Number.POSITIVE_INFINITY,
          maxLines: Number.POSITIVE_INFINITY,
          decisionLog: log.child("active-chat"),
        },
        async (request) => {
          renamed = await applyRenameRequest(sessionId, request, options, (title) =>
            write(sessionId, title, session.cwd),
          );
          return renamed;
        },
      );
      if (decision.outcome === "renamed" && renamed !== undefined) {
        return { kind: "renamed", sessionId, title: renamed };
      }
      const why = decision.detail ? `${decision.reason}: ${decision.detail}` : decision.reason;
      return { kind: "kept", sessionId, reason: why };
    },
  };
};
