/**
 * Which Claude Code sessions belong to this window, and the titles of the other ones, for numbering.
 * Specification: openspec/specs/chat-renamer/claude-code-renaming/spec.md
 */
import { isAbsolute, relative, resolve } from "node:path";
import {
  type ClaudeSession,
  type Logger,
  locateClaudeTranscript,
  readClaudeSessions,
  readClaudeTitle,
} from "chat-renamer-api";

import type { PanelTab } from "./panel-tabs";

export type ClaudeWindowInput = {
  log: Logger;
  configHome: () => string;
  workspaceFolders: () => readonly string[];
  /** The open Claude Code tabs of this window. Best effort: a failure leaves the numbering to the registry. */
  panelTabs?: () => Promise<PanelTab[]>;
  /** Replaces the pid check of the registry. For tests. */
  isRunning?: (pid: number) => boolean;
};

export type ClaudeWindow = {
  /** Whether the session was started by the Claude Code extension in a folder of this window. */
  followed(session: ClaudeSession): boolean;
  /** The title of the session, read from its transcript. */
  titleOf(session: Pick<ClaudeSession, "sessionId" | "cwd">): Promise<string | undefined>;
  /** The titles of the other followed sessions of the registry and of the open tabs. */
  peerTitles(selfId: string): Promise<string[]>;
  /** The followed sessions of the registry. */
  sessions(): Promise<ClaudeSession[]>;
};

const within = (folder: string, cwd: string): boolean => {
  const path = relative(resolve(folder), resolve(cwd));
  return path === "" || (!path.startsWith("..") && !isAbsolute(path));
};

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const createClaudeWindow = (input: ClaudeWindowInput): ClaudeWindow => {
  const { isRunning } = input;
  const followed = (session: ClaudeSession): boolean =>
    session.entrypoint === "claude-vscode" &&
    session.cwd !== undefined &&
    input.workspaceFolders().some((folder) => within(folder, session.cwd as string));

  const titleOf: ClaudeWindow["titleOf"] = async (session) => {
    const file = await locateClaudeTranscript({
      configHome: input.configHome(),
      sessionId: session.sessionId,
      cwd: session.cwd,
    });
    return file ? readClaudeTitle(file) : undefined;
  };

  const sessions: ClaudeWindow["sessions"] = async () =>
    (await readClaudeSessions({ configHome: input.configHome(), ...(isRunning ? { isRunning } : {}) })).filter(
      followed,
    );

  const peerTitles: ClaudeWindow["peerTitles"] = async (selfId) => {
    const titles: string[] = [];
    for (const session of await sessions()) {
      if (session.sessionId !== selfId) {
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
      input.log.debug("open Claude Code tabs unreadable, numbering by the registry only", { detail: message(error) });
    }
    return titles;
  };

  return { followed, titleOf, peerTitles, sessions };
};
