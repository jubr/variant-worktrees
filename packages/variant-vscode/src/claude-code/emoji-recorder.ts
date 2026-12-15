/**
 * Routes the recording after a `setChatEmoji` request to the tracker of the editor the chat lives in.
 * Specification: openspec/specs/variant-vscode/claude-code-harvest/spec.md
 */
export type MarkedChat = { chatId: string; emoji: string; title: string };

export const createChatEmojiRecorder =
  (input: {
    /** Whether `id` is a Claude Code session of the config home. */
    isClaudeSession: (id: string) => Promise<boolean>;
    claudeOn: () => boolean;
    cursorOn: () => boolean;
    claude?: { record: (chat: MarkedChat) => Promise<void> };
    cursor?: { record: (chat: MarkedChat) => Promise<void> };
  }) =>
  async (chat: MarkedChat): Promise<void> => {
    if (await input.isClaudeSession(chat.chatId)) {
      if (input.claudeOn()) {
        await input.claude?.record(chat);
      }
      return;
    }
    if (input.cursorOn()) {
      await input.cursor?.record(chat);
    }
  };
