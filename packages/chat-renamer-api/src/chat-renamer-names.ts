/** Identifiers that differ per host extension, so two extensions embedding the renamer do not collide. */
export type ChatRenamerNames = {
  /** Command id for renaming a chat by id and title. */
  renameChat: string;
  /** Command id for renaming a chat from prompt text. */
  renameChatFromPrompt: string;
  /** Command id for renaming the chats that already exist, oldest first. */
  renameExistingChats: string;
  /** Command id for renaming the chat the user currently has selected. */
  renameActiveChat: string;
  /** Command id for putting an emoji in front of the title of a chat, by id. */
  setChatEmoji: string;
  /** Configuration section holding `trigger`, `hookScope`, `activationPatterns`, `worktreePrefixes` and `renameExistingDays`. */
  configSection: string;
  /** File name of the hook script written to `.cursor/hooks/`. */
  hookScriptName: string;
};

export type ChatRenamerNamesInput = {
  /** Prefix of the command ids and the hook script name. Default `chat-renamer`. */
  commandPrefix?: string;
  /** Configuration section. Default: the command prefix. */
  configSection?: string;
};

export const chatRenamerNames = ({
  commandPrefix = "chat-renamer",
  configSection = commandPrefix,
}: ChatRenamerNamesInput = {}): ChatRenamerNames => ({
  renameChat: `${commandPrefix}.renameChat`,
  renameChatFromPrompt: `${commandPrefix}.renameChatFromPrompt`,
  renameExistingChats: `${commandPrefix}.renameExistingChats`,
  renameActiveChat: `${commandPrefix}.renameActiveChat`,
  setChatEmoji: `${commandPrefix}.setChatEmoji`,
  configSection,
  hookScriptName: `${commandPrefix}-chat-rename.sh`,
});
