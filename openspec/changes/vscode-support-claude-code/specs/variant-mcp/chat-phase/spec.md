## MODIFIED Requirements

### Requirement: variant_chat_phase tells the caller to pass the chat id

The server SHALL list a tool named `variant_chat_phase`. The tool description SHALL be exactly:

> Record the spec phase of the Cursor chat or Claude Code session calling this tool and put that phase emoji on its title. The tool call does not include the chat id. In Cursor pass chatId as the output of `printenv CURSOR_CONVERSATION_ID` from this chat's shell, unchanged. In Claude Code pass the output of `printenv CLAUDE_CODE_SESSION_ID` and the editor `claudeCode`.

The input SHALL be a strict object whose properties are `slug`, `phase`, `chatId`, `title` and `editor`. `phase` and `chatId` SHALL be required. `slug`, `title` and `editor` SHALL be optional. `phase` SHALL accept only `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, and `wrapup-done`. `editor` SHALL accept only `cursor` and `claudeCode`. The `slug` description SHALL be exactly `Variant slug; defaults to the current git worktree`. The `phase` description SHALL be exactly `Spec phase just reached: start, start-done, iterate, iterate-done, pipeline, pipeline-done, wrapup, or wrapup-done.` The `chatId` description SHALL be exactly:

> Id of the Cursor chat or Claude Code session calling this tool. Required. The tool call does not include it, and this server does not read it from the environment. In a Cursor chat's shell run `printenv CURSOR_CONVERSATION_ID` and pass that output unchanged; in Claude Code run `printenv CLAUDE_CODE_SESSION_ID`. Do not invent an id and do not reuse an id from another chat.

The `title` description SHALL be exactly `Title of this chat to record. Omit when unknown.` The `editor` description SHALL be exactly `Where the chat lives: cursor (default) or claudeCode. Pass claudeCode for a Claude Code session.` An argument other than those five SHALL fail the call and SHALL record nothing.

#### Scenario: Tools list names the chat id source

- **WHEN** an MCP client lists tools
- **THEN** `variant_chat_phase` is listed with that tool description and those five parameter descriptions
- **AND** `phase` and `chatId` are required
- **AND** `slug`, `title` and `editor` are not required

#### Scenario: Unknown argument

- **WHEN** a client calls `variant_chat_phase` with an argument other than `slug`, `phase`, `chatId`, `title` and `editor`
- **THEN** the call fails and the variant state is unchanged

## ADDED Requirements

### Requirement: The editor selects the list of chats

A call with `editor` `claudeCode` SHALL record the chat in `runtime.chats.claudeCode` and SHALL leave `runtime.chats.cursor` unchanged; without `editor`, or with `cursor`, it SHALL record in `runtime.chats.cursor`. An `editor` outside the two values SHALL fail the call and SHALL record nothing. The server SHALL NOT read `CLAUDE_CODE_SESSION_ID` from its environment.

#### Scenario: Claude Code session

- **WHEN** a client calls `variant_chat_phase` with `phase` `start`, `chatId` `s1` and `editor` `claudeCode`
- **THEN** `runtime.chats.claudeCode` lists `s1` at `start` and `runtime.chats.cursor` is absent

#### Scenario: Default editor

- **WHEN** a client calls it without `editor`
- **THEN** the chat is recorded in `runtime.chats.cursor`

#### Scenario: Unknown editor

- **WHEN** a client calls it with `editor` `vim`
- **THEN** the call fails and the variant state is unchanged

#### Scenario: Environment is not read

- **WHEN** the server process has `CLAUDE_CODE_SESSION_ID` set to `s1` and the client calls it with `phase` `start` and no `chatId`
- **THEN** the call fails and the variant state is unchanged
