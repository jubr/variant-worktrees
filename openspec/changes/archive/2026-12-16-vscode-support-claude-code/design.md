## Context

See proposal.md for why. The Cursor path is: Cursor's catalog title event, a read of the first prompt from Cursor's store, a rename through the borrowed built-in identity (`packages/chat-renamer-api/src/cursor/`, `packages/chat-renamer-vscode/src/cursor/`, `packages/variant-vscode/src/cursor/`). None of it exists in VS Code.

What the Claude Code extension (`anthropic.claude-code`, read at 2.1.346) offers to another extension in the same host:

| Candidate | Finding | Use |
| --- | --- | --- |
| Exports / API | `activate` returns nothing; no `exports`, no event emitters, no URI route for sessions (`/open`, `/install-plugin` only). | none |
| In-process stream | The extension runs the bundled `claude` binary per session over stdio (`stream-json`). `system` messages `session_state_changed` (`idle`, `running`, `requires_action`), `session_title_changed`, `post_turn_summary` and `result` are the real turn and title events, but only the extension sees them. | none; reachable only by wrapping the process (`claudeProcessWrapper`) or patching `child_process`, both rejected |
| Commands | `claude-vscode.renameSessionTab` and the `sessionList.*` commands open an input box or act on the active tab; none takes arguments. | none |
| Hook configuration | User `hooks` in Claude `settings.json`, or the SDK `hook_callback` the extension owns. | rejected: user-owned config, and the project avoids hooks |
| Peer messaging socket | Each CLI process listens on a Unix socket (`peerFeatures` include `notify_idle`) with an undocumented protocol. | rejected: undocumented, unstable |
| IDE lock files | The extension hosts a WebSocket MCP server for the CLI; one client. | rejected |
| Live session registry | The CLI writes `sessions/<pid>.json`: `sessionId`, `cwd`, `entrypoint` (`claude-vscode`), `kind`, `status` (`busy`, `shell`, `idle`, `waiting`), `name`, `updatedAt`, `statusUpdatedAt`, `procStart`. The extension itself scans this folder with file events and a liveness check to know which sessions another process holds. The status mirrors `session_state_changed`. | awake, session discovery |
| Transcript | `projects/<project>/<sessionId>.jsonl`: `user` lines with the prompt (a typed slash command is stored as `<command-name>`, `<command-message>`, `<command-args>` tags), `last-prompt`, `ai-title` after the first turn, `custom-title` when the user renames. The extension's own rename (`renameSession`) appends `{"type":"custom-title","sessionId","customTitle"}` to this file; the extension reads `custom-title` before `ai-title`. | first prompt, prompts, title events, rename |
| Editor databases (`state.vscdb`) | The extension has no SQLite code and writes no database of its own. It keeps small state in the editor's `globalState` and `workspaceState` mementos, which the editor stores in `state.vscdb` under the key `Anthropic.claude-code`, plus two JSON stores in its global storage folder (`session-permission-modes`, `session-bookmarks`). Global keys: archived session ids (`hiddenSessionIds`), `sessionListFilter`, `sessionUnarchivedAt`, `thinkingLevel`, `continueAfterReload.reruns:<sessionId>`. Workspace keys: `panelTabSessions` (`{sessionId, title, fullEditor, inferred?, holdsInput?}` of the tabs open in that window), `lastCliConfigHome`, `waitingPrompts`. No prompts, no turn status, and titles only for open tabs; the editor flushes mementos lazily. | `panelTabSessions` as best-effort peer titles for numbering (read-only, existing `sqlite3` runner); `lastCliConfigHome` as a cross-check of the config home; not an event source |
| Tab labels | A panel tab's label is the session title (`rename_tab`); `window.tabGroups` reports label changes but not the session id. | optional live hint, not a source |

The config home is `CLAUDE_CONFIG_DIR` (also settable in `claudeCode.environmentVariables`) or `.claude` in the home folder.

## Goals / Non-Goals

**Goals:**

- Rename, awake and harvest for Claude Code sessions in VS Code and Cursor from the registry and transcripts only.
- Keep the Claude Code code in `src/claude-code/` folders; the existing `src/cursor/` code changes only where a seam is needed.
- No setup failure, no warning in a host without Cursor's API.

**Non-Goals:**

- Anything that needs a Claude Code hook, wrapper, patch or private API.
- Claude Code sessions of other windows, terminal (`cli`) sessions, remote sessions, or sessions that are not in the config home.

## Decisions

### Two files are the event source

`chat-renamer-api/src/claude-code/` holds editor-independent modules, each with a sibling `*.spec.ts`: `config-home.ts`, `registry.ts` (`readClaudeSessions`), `transcript.ts` (locate, first prompt, prompts, title), `title-write.ts` (`writeClaudeTitle`), and `watch.ts` (`watchClaudeSessions`). Nothing there imports `vscode`; the extension setting is passed in as data, as `readSettings` does elsewhere.

`watchClaudeSessions` watches the `sessions` folder (not recursive) and one file per listed session, coalesces events (a short debounce), keeps a per-session byte offset so a transcript read after an event parses only the appended lines, and polls every 5 seconds as the safety net. The first prompt is found by reading lines from the start until the first user prompt, not by a fixed-size head read, because transcripts begin with large request records. The snapshot at start is delivered separately from events, so only sessions that appear later can be renamed as new.

Alternative: one `FileSystemWatcher` of the editor on `~/.claude/**`. Rejected: it is outside the workspace (not watched reliably in remote and web hosts, and slow on `projects/**`) and would drag `vscode` into the API package.

### Rename is the same append the extension does

`writeClaudeTitle` appends one `custom-title` line. The reader of the session list and the tab prefers `custom-title` over the `ai-title` that the CLI writes after the first turn, so the order of the two writes does not matter. It never creates a file and never edits a line.

Alternatives: the control request `rename_session` (only the extension's channel to its own CLI), the rename command (needs an input box), a Claude `settings.json` hook (user config). All rejected.

### Trigger on the first prompt, not on the first title

Cursor reports a title for a new chat at once. A Claude Code session has no title until after its first turn, which is too late for a prompt that should rename it. The session registry record appears when the process starts, and the first prompt appears in the transcript when it is sent, so the rename decision is made on the `prompt` event. The `title` event is what the harvest uses: after the rename, the `custom-title` we wrote arrives as a title event whose title is the slug, which is the existing harvest trigger.

### One owner, two sources

`trigger.ts` keeps the ownership claim and `awake` controller. The Cursor trigger setup (`subscribeCatalogTitleChanges`) is skipped with one `info` line when `vscode.cursor?.onDidChangeAgentHostSessionCatalogTitle` is not a function; it no longer throws into the "trigger setup failed" warning. The Claude source is started by the owner next to it (`startClaudeCodeSource`) and shares the settings reader, the logger (child category `claude-code`) and `now`. For awake, the poll read and the turn watcher feed the existing `publishActivity`; the Claude registry becomes a third input to the same OR. In a host that has neither Cursor input (`createAgentHostTurnWatcher` missing and no `state.vscdb`), the Cursor poll is not scheduled, so no `read failed` line is written.

### The workspace database only helps numbering

Peer titles for numbering come from the registry (live processes) and from `panelTabSessions` in the window's `state.vscdb` (open tabs, including tabs whose process has not started). The read goes through the existing read-only `sqlite3` runner on the sibling of `context.storageUri`, as the awake poll does for Cursor, and any failure falls back to the registry. It is not used for events: the memento is flushed lazily, holds no prompt or turn state, and its layout is private.

### Existing-chats window reuses the plan code

`chat-existing-plan.ts` and `chat-title-numbering.ts` take chat lists. The Claude window builds the same list from transcripts of the workspace's project folders (`CatalogTitleChange`-like `{sessionId, title, firstPromptAt}`), so numbering by creation order and the cutoff logic are shared, not copied.

### Harvest tracker gets an editor

`createChatPhaseTracker` takes `editor` (default `cursor`) in its host and passes it to `chatPhase`. The Claude host (`variant-vscode/src/claude-code/`) supplies `readPrompts`, `firstPromptAt` and `setEmoji` (a `custom-title` write with the emoji in front, through `withLeadingEmoji`), and feeds title events and window runs. One tracker instance per editor, one shared write queue, because every write goes to the same `state.yaml`.

### Commands dispatch on the id

`renameChat`, `renameChatFromPrompt` and `setChatEmoji` keep one entry point per host. A `ClaudeCommands` object (`chat-renamer-vscode/src/claude-code/commands.ts`) answers `has(id)` (the provider is on and a transcript for the id exists) and does the rename, the numbering (the window and peer-title code of `follow.ts`, moved to a shared module and not copied) and the emoji. `commands.ts` asks `has` first and falls through to the Cursor path otherwise, so a Cursor chat id is never read as a session. The existing-sessions runner is created once in `register.ts` and shared by the command and the trigger. The active session of **Rename active chat** is the registry session of this window with the newest `updatedAt`: Claude Code has no API for the focused tab, and the label of `window.tabGroups` carries no session id. Cursor's own choice wins where a Cursor chat is found.

### Chat phase from a Claude Code shell

`variant chat phase` takes the id from `--chat-id`, `CURSOR_CONVERSATION_ID`, then `CLAUDE_CODE_SESSION_ID`, so the Cursor contract is unchanged and a shell that has both stays a Cursor shell. No flag names the editor: ids of the two editors never collide, so `chatPhase` detects the list from the id (a list that holds it, then a transcript below the Claude Code config home, else Cursor), and the CLI passes `claudeCode` itself when the id came from `CLAUDE_CODE_SESSION_ID`. The socket request `setChatEmoji` needs no editor: the extension resolves a session id by its transcript, and the recorder after the request picks the Claude tracker or the Cursor tracker by the same test. `variant_chat_phase` has no editor parameter, detects like the CLI, and, as before, never reads the environment. Whether Claude Code exports `CLAUDE_CODE_SESSION_ID` to the shells of its Bash tool is checked in the spike (task 1.5); `--chat-id` works either way.

### State: a second list, only when non-empty

`runtime.chats.claudeCode` is a new list beside `cursor` (`variant-config` schema and JSON schema, `variant-api` `chatPhase` option `editor`). `runtime.phase` stays shared. Empty lists are omitted on write so an older `variant` that rejects unknown keys never sees `claudeCode` unless a Claude session was recorded.

## Risks / Trade-offs

- [The registry and transcript formats are internal to Claude Code and can change] → Parse defensively and ignore unknown fields; unknown `status` values read as absent; test against fixtures captured from 2.1.346; log one `warn` under `claude-code` when the `sessions` folder has records but none parses.
- [A session title written to the transcript may not refresh an already open panel tab] → The session list and a reopened tab read the file; the spike (task 1.2) measures it. Documented as a limit; if a supported live path exists, it is added as a separate task, not worked around with private API.
- [Two windows (VS Code and Cursor) own renaming for the same workspace] → The write is idempotent: a session whose title already has the requested base is not written again.
- [A crashed process leaves `busy` in the registry] → Liveness by pid; a recycled pid is an accepted false positive, bounded by the grace delay once the record is rewritten or removed.
- [`panelTabSessions` is private and lazily flushed] → Best effort only: a stale or unreadable value costs a number in a title, never a rename.
- [Large transcripts] → Streaming line reads with early exit, per-session byte offsets, and no whole-file reads on events.
- [Appending while the CLI appends] → One `O_APPEND` write of one line, as the extension's own rename does.
- [`fs.watch` is unreliable on some file systems] → The 5-second poll delivers every change.

## Migration Plan

Additive. `providers.enabled` defaults to every provider, so existing installs gain the Claude source on update; users clear its checkbox to opt out. The setting is an object of booleans keyed by provider name, which the settings editor shows as a checkbox table in manifest order, and a name missing from a saved value is enabled, so providers added later are on without the user doing anything. An array of enabled names was rejected: a saved array would leave a later provider off. `variants.local.yaml` state written with `chats.claudeCode` is read only by versions that know the key; older versions warn once about the unknown key. Rollback is the setting or a revert.

## Open Questions

- Whether `shell` means a background shell command only, or any tool shell, matters only for awake tuning, and both count as active here.
- Whether the focused Claude Code tab can be known; until then **Rename active chat** takes the newest session of the window.
- Whether the registry `name` follows a `custom-title` write (a cheaper title signal than tailing transcripts); the transcript stays the source either way.
