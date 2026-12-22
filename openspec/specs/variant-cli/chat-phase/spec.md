# variant-cli/chat-phase Specification

## Purpose

The `variant chat phase` command that the spec skills call to report a phase, and that finds the Cursor chat it runs in, so no skill needs to know a chat id.

## Requirements

### Requirement: variant chat phase records a phase

`variant chat phase <phase>` SHALL record the phase for the variant it resolves, as the library's `chatPhase` does, and SHALL accept exactly the eight phases `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup` and `wrapup-done`. The variant SHALL be the one of the global `--slug` option, else of the current worktree. An unknown or missing phase SHALL fail with exit code 1, naming the accepted phases, and SHALL record nothing.

#### Scenario: Record from a worktree

- **WHEN** `variant chat phase iterate` runs in the worktree of `demo`
- **THEN** the runtime state of `demo` records the phase `iterate`
- **AND** the exit code is 0

#### Scenario: Slug option

- **WHEN** `variant chat phase start -s demo` runs in another directory of the project
- **THEN** the phase is recorded for `demo`

#### Scenario: Unknown phase

- **WHEN** `variant chat phase finished` runs
- **THEN** it exits with code 1, names the eight phases, and records nothing

### Requirement: The chat is found from the flag, the environment, or the variant's last chat

The chat id SHALL be the value of `--chat-id` when given, else of the environment variable `CURSOR_CONVERSATION_ID`, else of the environment variable `CLAUDE_CODE_SESSION_ID`, else, as the last fallback, the id of the first entry of `runtime.chats.cursor` (the chat that reported most recently), else of `runtime.chats.claudeCode`. An empty flag or variable counts as unset. The command SHALL have no flag that names the editor. The list the chat is recorded in SHALL be `runtime.chats.claudeCode` when the id came from `CLAUDE_CODE_SESSION_ID`, and else the one `chatPhase` detects from the id (`variant-api/chat-phase`). When none of the sources yields an id, the command SHALL still record the phase for the variant, SHALL leave `runtime.chats` unchanged, SHALL ask the editor for nothing, and SHALL log a warning that no chat was found. It SHALL accept `--title` to record a chat title.

#### Scenario: Environment variable

- **WHEN** `CURSOR_CONVERSATION_ID` is `c1` and no `--chat-id` is given
- **THEN** the chat entry recorded is `c1`

#### Scenario: Flag wins

- **WHEN** `CURSOR_CONVERSATION_ID` is `c1` and `--chat-id c9` is given
- **THEN** the chat entry recorded is `c9`

#### Scenario: Claude Code session variable

- **WHEN** `CLAUDE_CODE_SESSION_ID` is `s1`, `CURSOR_CONVERSATION_ID` is unset and no `--chat-id` is given
- **THEN** the chat entry recorded is `s1` in `runtime.chats.claudeCode`, and `runtime.chats.cursor` is unchanged

#### Scenario: Cursor variable wins over the Claude Code one

- **WHEN** `CURSOR_CONVERSATION_ID` is `c1` and `CLAUDE_CODE_SESSION_ID` is `s1`
- **THEN** the chat entry recorded is `c1` in `runtime.chats.cursor`

#### Scenario: Flag with a Claude Code session

- **WHEN** `--chat-id s9` is given, neither variable is set, and a transcript of session `s9` exists in the Claude Code config home
- **THEN** the chat entry recorded is `s9` in `runtime.chats.claudeCode`

#### Scenario: Flag with an id that is no session

- **WHEN** `--chat-id c9` is given, neither variable is set, and no transcript of `c9` exists
- **THEN** the chat entry recorded is `c9` in `runtime.chats.cursor`

#### Scenario: No editor flag

- **WHEN** `--editor claudeCode` is given
- **THEN** the command exits with code 1 as for any unknown flag and records nothing

#### Scenario: Last chat of the variant

- **WHEN** neither is set and `runtime.chats.cursor` of the variant lists `c2` then `c1`
- **THEN** the chat entry recorded is `c2`

#### Scenario: Last chat of the variant for Claude Code

- **WHEN** neither is set, `runtime.chats.cursor` is empty and `runtime.chats.claudeCode` of the variant lists `s2` then `s1`
- **THEN** the chat entry recorded is `s2` in `runtime.chats.claudeCode`

#### Scenario: Empty variable is unset

- **WHEN** `CURSOR_CONVERSATION_ID` is an empty string and `runtime.chats.cursor` lists `c2`
- **THEN** the chat entry recorded is `c2`

#### Scenario: No chat

- **WHEN** neither is set and the variant has no chats
- **THEN** `runtime.phase` is recorded, `runtime.chats` is unchanged, a warning says no chat was found, and the exit code is 0

### Requirement: A raised phase is sent to the editor over the socket

When the reported phase is the phase of the known chat (given, or found by the fallback) and `variant.phase.titleEmoji` is `update`, the command SHALL send the request `{"name":"setChatEmoji","args":{"chatId":<id>,"emoji":<emoji of that phase>}}` on the editor socket of the project and SHALL store the `title` of the answer, also when `runtime.phase` did not change. It SHALL NOT send it when the reported phase is below the chat's phase, when `variant.phase.titleEmoji` is `ignore`, or when no chat is known. When no editor listens, the request fails or does not answer within five seconds, the command SHALL still exit 0 and SHALL report the emoji as `failed` or `skipped` with the reason at the `info` log level. The command SHALL NOT start an editor and SHALL NOT retry.

#### Scenario: Editor listening

- **WHEN** the reported phase raises `runtime.phase`, a chat id is known, and the editor answers `{"title":"🔨 demo"}`
- **THEN** the socket received `setChatEmoji` with that chat id and 🔨
- **AND** the chat entry has title `🔨 demo`

#### Scenario: No editor

- **WHEN** the reported phase raises `runtime.phase` and no socket exists
- **THEN** the phase is recorded, the exit code is 0 and the output reports the emoji as not set

#### Scenario: Phase not raised

- **WHEN** the chat is at `iterate` and the command records `start` for it
- **THEN** nothing is sent to the socket

#### Scenario: Chat phase lands without raising the variant

- **WHEN** `runtime.phase` is `pipeline` and the command records `pipeline` for another chat
- **THEN** the socket received `setChatEmoji` with that chat id and 🚦

### Requirement: Output formats

The text output SHALL be one line: the slug, the phase with its emoji, `was` and the earlier phase when it changed, and the emoji outcome. `--json` and `--yaml` SHALL print the result of `chatPhase`: `slug`, `reported` (the phase given), `previous` and `phase` (the highest phase after the call), `phaseEmoji`, `changed`, `chat` (id and title, when known) and `emoji` (`set`, `skipped` or `failed`, with `reason` when failed).

#### Scenario: Text line

- **WHEN** `variant chat phase iterate-done` raises `demo` from `iterate`
- **THEN** the output is a single line that names `demo`, `iterate-done`, 🧪 and `iterate`

#### Scenario: JSON

- **WHEN** the same command runs with `--json`
- **THEN** the output is one JSON object with `phase: iterate-done`, `phaseEmoji: 🧪`, `changed: true` and `emoji.status`

### Requirement: Shell completion covers the command

The generated completions SHALL offer `chat`, its subcommand `phase` and the eight phases, and the help SHALL describe the command and its flags.

#### Scenario: Phases completed

- **WHEN** a completion is requested after `variant chat phase `
- **THEN** the eight phases are offered

### Requirement: The debug log shows the chat and the editor exchange

At the log level `debug` or lower, `variant chat phase` SHALL write these lines to stderr, so that a run can be followed without a debugger. The chat id and where it came from, one line with the step `chat`: `chatId=<id> from --chat-id`, `chatId=<id> from CURSOR_CONVERSATION_ID`, or `chatId=<id> from the last chat of the variant`. When a request goes to the editor socket, the request as one line with the step `ipc` and the message `send:` and its JSON, and then the answer as the message `recv:` and its JSON, or `recv failed:` and the reason when the editor fails the request, does not answer, or is not there. The lines of the step `ipc` SHALL stay on stderr and SHALL NOT be sent to the editor. Without a request nothing is logged for the socket, and at the default level none of these lines is written.

#### Scenario: The chat comes from the environment

- **WHEN** `CURSOR_CONVERSATION_ID` is `c1`, no `--chat-id` is given and the log level is `debug`
- **THEN** stderr has the line `[debug] chat chatId=c1 from CURSOR_CONVERSATION_ID`

#### Scenario: The chat comes from the flag

- **WHEN** `--chat-id c9` is given and the log level is `debug`
- **THEN** stderr has the line `[debug] chat chatId=c9 from --chat-id`

#### Scenario: The chat comes from the last chat of the variant

- **WHEN** neither is set, the variant lists `c2` first and the log level is `debug`
- **THEN** stderr has the line `[debug] chat chatId=c2 from the last chat of the variant`

#### Scenario: Request and answer

- **WHEN** the phase rises, the editor answers `{"title":"🔨 demo"}` and the log level is `debug`
- **THEN** stderr has the line `[debug] ipc send: {"name":"setChatEmoji","args":{"chatId":"c1","emoji":"🔨"}}`
- **AND** a later line is `[debug] ipc recv: {"title":"🔨 demo"}`

#### Scenario: Failed request

- **WHEN** the phase rises, the editor fails the request with `chat renamer is off` and the log level is `debug`
- **THEN** stderr has an `ipc` line that starts with `recv failed:` and names `chat renamer is off`

#### Scenario: No request

- **WHEN** the phase does not raise `runtime.phase` and the log level is `debug`
- **THEN** stderr has no line with `ipc send:`

#### Scenario: Default level

- **WHEN** the log level is not given
- **THEN** none of these lines is written

### Requirement: The debug log names the Claude Code source

At the log level `debug` or lower the chat line of `variant chat phase` SHALL read `chatId=<id> from CLAUDE_CODE_SESSION_ID` when the id came from that variable.

#### Scenario: The chat comes from the Claude Code variable

- **WHEN** `CLAUDE_CODE_SESSION_ID` is `s1`, no `--chat-id` is given and the log level is `debug`
- **THEN** stderr has the line `[debug] chat chatId=s1 from CLAUDE_CODE_SESSION_ID`

### Requirement: wrapup-done quiets the other listed chats on the socket

When `variant chat phase wrapup-done` records the phase, `variant.phase.titleEmoji` is `update`, and `variant.phase.finalEmoji` is `update`, the command SHALL send `setChatEmoji` for the reporting chat with the emoji of `wrapup-done`, as it does for any landed phase, and SHALL then send `{"name":"setChatEmoji","args":{"chatId":<id>,"emoji":<quiet mark>}}` for every other chat listed in `runtime.chats.cursor` and `runtime.chats.claudeCode` of that variant. The quiet mark SHALL be the resolved `variant.phase.emoji.final`, which is ✔️ when the configuration does not override it. It SHALL store each answered `title` in that chat's entry. It SHALL NOT send the quiet mark when `variant.phase.titleEmoji` is `ignore` or when `variant.phase.finalEmoji` is `ignore`. When `finalEmoji` is `ignore` and `titleEmoji` is `update`, it SHALL still send the emoji of `wrapup-done` for the reporting chat. A missing editor, a failed request, or a request that does not answer within five seconds SHALL NOT fail the command: the phase stays recorded and the command still exits 0. The command SHALL NOT start an editor and SHALL NOT retry.

#### Scenario: Earlier chat is quieted

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and `variant chat phase wrapup-done` records `wrapup-done` for `c2`, and the editor is listening
- **THEN** the socket received `setChatEmoji` with `c2` and 🎁
- **AND** the socket received `setChatEmoji` with `c1` and ✔️

#### Scenario: Ignore leaves titles

- **WHEN** `variant.phase.titleEmoji` is `ignore` and `wrapup-done` is recorded
- **THEN** nothing is sent to the socket

#### Scenario: Final emoji ignore leaves earlier titles

- **WHEN** `variant.phase.finalEmoji` is `ignore`, `runtime.chats.cursor` lists `c2` then `c1`, and `wrapup-done` is recorded for `c2`
- **THEN** the socket received `setChatEmoji` with `c2` and 🎁
- **AND** the socket did not receive `setChatEmoji` with `c1`

#### Scenario: No editor

- **WHEN** `wrapup-done` is recorded, another chat is listed, and no socket exists
- **THEN** the phase is recorded and the exit code is 0

### Requirement: The debug log shows each quieting request

At the log level `debug` or lower, each `setChatEmoji` the command sends for the quiet mark SHALL be logged the same way as the phase emoji request: one `ipc` line `send:` with the JSON, then `recv:` with the answer or `recv failed:` with the reason. At the default level none of these lines is written.

#### Scenario: Quiet request logged

- **WHEN** `wrapup-done` quiets chat `c1` and the log level is `debug`
- **THEN** stderr has the line `[debug] ipc send: {"name":"setChatEmoji","args":{"chatId":"c1","emoji":"✔️"}}`
