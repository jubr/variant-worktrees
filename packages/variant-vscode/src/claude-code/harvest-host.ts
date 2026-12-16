import {
  locateClaudeTranscript,
  readClaudePrompts,
  readClaudeTitle,
  readFirstClaudePrompt,
  withLeadingEmoji,
  writeClaudeTitle,
} from "chat-renamer";
import type { HarvestHost } from "../cursor/chat-phase-harvest.ts";

/**
 * The parts of the harvest host that read and write a Claude Code session: its transcript under the config home.
 * Specification: openspec/specs/variant-vscode/claude-code-harvest/spec.md
 */
export const createClaudeHarvestHost = (input: {
  configHome: () => string;
}): Pick<HarvestHost, "readPrompts" | "firstPromptAt" | "setEmoji"> => {
  const transcript = (sessionId: string): Promise<string | undefined> =>
    locateClaudeTranscript({ configHome: input.configHome(), sessionId });
  return {
    readPrompts: async (sessionId) => {
      const file = await transcript(sessionId);
      return file === undefined ? [] : readClaudePrompts(file);
    },
    firstPromptAt: async (sessionId) => {
      const file = await transcript(sessionId);
      return file === undefined ? undefined : (await readFirstClaudePrompt(file))?.submittedAtMs;
    },
    // AIDEV-NOTE: the emoji goes on the title by appending a `custom-title` line, as the renamer renames a session.
    setEmoji: async (chatId, emoji) => {
      const file = await transcript(chatId);
      const current = file === undefined ? undefined : await readClaudeTitle(file);
      if (current === undefined) {
        throw new Error(`Claude Code session ${chatId} has no title to mark`);
      }
      const title = withLeadingEmoji(current, emoji);
      if (title !== current) {
        await writeClaudeTitle({ configHome: input.configHome(), sessionId: chatId, title });
      }
      return { title };
    },
  };
};
