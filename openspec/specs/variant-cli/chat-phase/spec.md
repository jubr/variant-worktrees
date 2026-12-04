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

The chat id SHALL be the value of `--chat-id` when given, else of the environment variable `CURSOR_CONVERSATION_ID`, else, as the last fallback, the id of the first entry of `runtime.chats.cursor` of the variant (the chat that reported most recently). An empty flag or variable counts as unset. When none of the three yields an id, the command SHALL still record the phase for the variant, SHALL leave `runtime.chats` unchanged, SHALL ask the editor for nothing, and SHALL log a warning that no chat was found. It SHALL accept `--title` to record a chat title.

#### Scenario: Environment variable

- **WHEN** `CURSOR_CONVERSATION_ID` is `c1` and no `--chat-id` is given
- **THEN** the chat entry recorded is `c1`

#### Scenario: Flag wins

- **WHEN** `CURSOR_CONVERSATION_ID` is `c1` and `--chat-id c9` is given
- **THEN** the chat entry recorded is `c9`

#### Scenario: Last chat of the variant

- **WHEN** neither is set and `runtime.chats.cursor` of the variant lists `c2` then `c1`
- **THEN** the chat entry recorded is `c2`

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
