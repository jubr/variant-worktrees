export type { ChatRenamerNames, ChatRenamerNamesInput, Logger } from "chat-renamer-api";
export {
  type CatalogTitleChange,
  type ChatPrompts,
  readUserPrompts,
  withoutLeadingEmoji,
} from "chat-renamer-api";
export { cursorStateDbPath } from "./cursor/state-db";
export { createExtensionLog, DEFAULT_LOG_CHANNEL_NAME } from "./log";
export { type RegisterChatRenamerOptions, registerChatRenamer } from "./register";
