## MODIFIED Requirements

### Requirement: The chat is found from the flag, the environment, or the variant's last chat

The chat id SHALL be the value of `--chat-id` when given, else of the environment variable `CURSOR_CONVERSATION_ID`, else of the environment variable `CLAUDE_CODE_SESSION_ID`, else, as the last fallback, the id of the first entry of the list of the variant's chats for the editor (`runtime.chats.cursor`, or `runtime.chats.claudeCode` when the editor is `claudeCode`; the chat that reported most recently). An empty flag or variable counts as unset. The editor SHALL be the value of `--editor` when given (`cursor` or `claudeCode`), else `claudeCode` when the id came from `CLAUDE_CODE_SESSION_ID`, else `cursor`, and SHALL be passed to `chatPhase`. An `--editor` other than the two SHALL fail with exit code 1 and record nothing. When none of the sources yields an id, the command SHALL still record the phase for the variant, SHALL leave `runtime.chats` unchanged, SHALL ask the editor for nothing, and SHALL log a warning that no chat was found. It SHALL accept `--title` to record a chat title.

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

#### Scenario: Flag with an editor

- **WHEN** `--chat-id s9 --editor claudeCode` is given
- **THEN** the chat entry recorded is `s9` in `runtime.chats.claudeCode`

#### Scenario: Flag without an editor

- **WHEN** `--chat-id c9` is given and neither variable is set
- **THEN** the chat entry recorded is `c9` in `runtime.chats.cursor`

#### Scenario: Unknown editor

- **WHEN** `--editor vim` is given
- **THEN** the command exits with code 1 naming `cursor` and `claudeCode` and records nothing

#### Scenario: Last chat of the variant

- **WHEN** neither is set and `runtime.chats.cursor` of the variant lists `c2` then `c1`
- **THEN** the chat entry recorded is `c2`

#### Scenario: Last chat of the variant for Claude Code

- **WHEN** `--editor claudeCode` is given, no id is set, and `runtime.chats.claudeCode` lists `s2` then `s1` while `runtime.chats.cursor` lists `c2`
- **THEN** the chat entry recorded is `s2`

#### Scenario: Empty variable is unset

- **WHEN** `CURSOR_CONVERSATION_ID` is an empty string and `runtime.chats.cursor` lists `c2`
- **THEN** the chat entry recorded is `c2`

#### Scenario: No chat

- **WHEN** neither is set and the variant has no chats
- **THEN** `runtime.phase` is recorded, `runtime.chats` is unchanged, a warning says no chat was found, and the exit code is 0

## ADDED Requirements

### Requirement: The debug log names the Claude Code source

At the log level `debug` or lower the chat line of `variant chat phase` SHALL read `chatId=<id> from CLAUDE_CODE_SESSION_ID` when the id came from that variable, and SHALL read `editor=<editor>` after it when the editor is `claudeCode`.

#### Scenario: The chat comes from the Claude Code variable

- **WHEN** `CLAUDE_CODE_SESSION_ID` is `s1`, no `--chat-id` is given and the log level is `debug`
- **THEN** stderr has the line `[debug] chat chatId=s1 from CLAUDE_CODE_SESSION_ID editor=claudeCode`
