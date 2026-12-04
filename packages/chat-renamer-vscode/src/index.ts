export type { ChatRenamerNames, ChatRenamerNamesInput, Logger } from "chat-renamer-api";
export {
  type CatalogTitleChange,
  type ChatPrompts,
  readFirstPrompt,
  readUserPrompts,
  withoutLeadingEmoji,
} from "chat-renamer-api";
export { cursorStateDbPath } from "./cursor/state-db";
export type { ExistingChatsWindow, OnExistingChats } from "./existing-chats";
export { createExtensionLog, DEFAULT_LOG_CHANNEL_NAME } from "./log";
export { type RegisterChatRenamerOptions, registerChatRenamer } from "./register";
