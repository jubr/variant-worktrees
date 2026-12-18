export type { ChatRenamerNames, ChatRenamerNamesInput, Logger } from "chat-renamer-api";
export {
  type CatalogTitleChange,
  type ChatPrompts,
  locateClaudeTranscript,
  readClaudePrompts,
  readClaudeTitle,
  readFirstClaudePrompt,
  readFirstPrompt,
  readUserPrompts,
  resolveClaudeConfigHome,
  withLeadingEmoji,
  withoutLeadingEmoji,
  writeClaudeTitle,
} from "chat-renamer-api";
export type { ClaudeTitleChange } from "./claude-code/follow";
export { cursorStateDbPath } from "./cursor/state-db";
export type { ExistingChatsWindow, OnExistingChats } from "./existing-chats";
export {
  createExtensionLog,
  createExtensionLogChannel,
  DEFAULT_LOG_CHANNEL_NAME,
  type ExtensionLogChannel,
} from "./log";
export { type RegisterChatRenamerOptions, registerChatRenamer } from "./register";
export { type ProviderSwitches, readProviders } from "./settings";
