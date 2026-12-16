/**
 * Editor-independent logic of the chat renamer: parsing rename requests, numbering titles, reading a Cursor chat's
 * first prompt, installing the hook script, renaming through Cursor's private agent-host API, and reading and renaming
 * Claude Code sessions from the files the Claude Code extension and CLI leave on disk (`claude-code/`).
 * Nothing here imports `vscode`; chat-renamer wires it into an extension.
 */

export * from "./awake";
export * from "./chat-emoji";
export * from "./chat-existing-plan";
export * from "./chat-existing-rename";
export * from "./chat-rename-patterns";
export * from "./chat-rename-settings";
export * from "./chat-rename-slash";
export * from "./chat-renamer-claim";
export * from "./chat-renamer-names";
export * from "./chat-title-numbering";
export * from "./claude-code/config-home";
export * from "./claude-code/registry";
export * from "./claude-code/title-write";
export * from "./claude-code/transcript";
export * from "./claude-code/watch";
export * from "./cursor/chat-first-prompt";
export * from "./cursor/chat-prompts";
export * from "./cursor/chat-rename-hooks";
export * from "./cursor/composer-activity";
export * from "./cursor/cursor-chat-rename";
export * from "./cursor/cursor-dir";
export * from "./log";
