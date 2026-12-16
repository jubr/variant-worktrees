## Why

The chat renamer, awake and phase harvest all hang on Cursor's private agent-host API (`cursor.onDidChangeAgentHostSessionCatalogTitle`, `createAgentHostTurnWatcher`, `projectAgentHostSessionTitle`). In VS Code that API does not exist: the trigger setup fails with `cursor.onDidChangeAgentHostSessionCatalogTitle is not available in this build`, and a Claude Code chat gets no rename, no awake hold and no harvested phase. The Claude Code extension (`anthropic.claude-code`) has no public API and no exports, and the only hook mechanism it offers is the user's `hooks` settings, which this project avoids because they are user-owned configuration. The extension and its CLI do, however, leave stable on-disk signals that any extension in the same host can watch.

## What Changes

- Add a Claude Code source of chat events that uses no hook configuration and no private editor API:
  - the live session registry the Claude Code process writes, `<config home>/sessions/<pid>.json` (`sessionId`, `cwd`, `entrypoint`, `status` of `busy`, `shell`, `idle` or `waiting`);
  - the session transcript `<config home>/projects/<project>/<sessionId>.jsonl`, which holds the user prompts and the title entries `ai-title` and `custom-title`.
- Rename: a new Claude Code session whose first prompt holds a rename request (slash command or activation pattern) gets its title written as the same `custom-title` transcript entry the extension's own rename writes. Numbering, patterns and the existing-chats window behave as for Cursor chats.
- Awake: a Claude Code process of this window whose registry `status` is `busy` or `shell` holds the machine awake through the existing `caffeinate` controller, in VS Code and in Cursor.
- Harvest: Claude Code sessions whose title names an active variant are harvested like Cursor chats, reading their prompts from the transcript. They are recorded in a new list `runtime.chats.claudeCode`; `runtime.chats.*` lists are written only when non-empty.
- A host without Cursor's agent-host API no longer fails or warns at startup: the Cursor trigger stays off, with one info line, and the Claude Code source runs. In Cursor both sources run.
- A sorted opt-out setting `providers.enabled` lists the providers `Claude Code Extension` and `Cursor/Grok Build IDE` as checkboxes, all enabled by default, and a provider added later is enabled too; clearing one turns that source off (rename, awake input, existing-chats run, harvest).
- The rename commands (`renameChat`, `renameChatFromPrompt`, **Rename active chat**, **Rename Existing Chats**) and `setChatEmoji` also act on Claude Code sessions, gated by the same providers.
- `variant chat phase` reports from a Claude Code shell: the chat id falls back to `CLAUDE_CODE_SESSION_ID`, the list of chats follows the id (no editor flag or parameter), and the `variant_chat_phase` tool describes `CLAUDE_CODE_SESSION_ID`. The editor socket's `setChatEmoji` request marks and records a session by its id.
- Numbering also reads the open Claude Code tabs (`panelTabSessions`) from the window's `state.vscdb`, read-only and best effort. The extension has no database of its own; that memento is the only part of its stored state used.
- Code lives in `src/claude-code/` of the packages that need it, next to the existing `src/cursor/`.

Non-goals:

- No `hooks.json`, no Claude `settings.json` hooks, no `claudeProcessWrapper`, and no patching of the Claude Code extension or of `child_process`.
- Updating the title of an already open Claude Code panel tab without a reload is a goal only when the spike finds a supported way; otherwise the new title shows in the session list and after the tab is reopened.

## Capabilities

### New Capabilities

- `chat-renamer-api/claude-code-sessions`: editor-independent reading and writing of Claude Code state: the config home, the live session registry, transcripts (first prompt, user prompts, titles), the `custom-title` write, and the session events.
- `chat-renamer/claude-code-renaming`: the trigger that renames Claude Code sessions in VS Code and Cursor.
- `chat-renamer/claude-code-commands`: the rename commands and `setChatEmoji` on Claude Code sessions.
- `chat-renamer/providers`: the `providers.enabled` opt-out list and what each provider switches.
- `chat-renamer/claude-code-awake`: awake while a Claude Code session is `busy` or `shell`, and no Cursor-store polling in hosts that have none.
- `variant-vscode/claude-code-harvest`: phase harvest for Claude Code sessions.

### Modified Capabilities

- `chat-renamer/chat-renaming`: "Title event trigger" no longer requires Cursor's catalog event to exist.
- `variant-api/chat-phase`: `chatPhase` takes an optional `editor`, detects it from the id when omitted, and records Claude Code sessions in `runtime.chats.claudeCode` (added requirement).
- `variant-cli/chat-phase`: the chat id from `CLAUDE_CODE_SESSION_ID`; the editor is detected.
- `variant-mcp/chat-phase`: the descriptions that name Claude Code; the list follows the id.
- `variant-config/core`: the runtime state accepts `chats.claudeCode` and writes a chats list only when it is non-empty.

## Impact

- `packages/chat-renamer-api/src/claude-code/` (new), exported from `index.ts`.
- `packages/chat-renamer-vscode/src/claude-code/` (new) and `src/trigger.ts` (host check, wiring of the second source into the one owner, awake sources), `package.json` (setting), `README.md`, `CHANGELOG.md`.
- `packages/variant-vscode/src/claude-code/` (new) for the harvest host, `package.json` (setting copy), `extension.ts` wiring.
- `packages/variant-config` (schema and JSON schema of `variants.local.yaml`) and `packages/variant-api` (`chatPhase` option `editor`, `list`/`status` meta).
- `docs/vscode/extension.md`, `README.md` and `CHANGELOG.md` describe the Claude Code support and its limits.
- `packages/variant-cli` (`chat phase`), `packages/variant-mcp` (`variant_chat_phase`), `packages/variant-vscode/src/ipc.ts` and `extension.ts` (recording of a marked session); the request format of the editor socket does not change.
