# variant-mcp/chat-phase Specification

## Purpose

Lets an MCP client record the spec phase of the Cursor chat that is calling, by passing that chat's id itself.

## Requirements

### Requirement: variant_chat_phase tells the caller to pass the chat id

The server SHALL list a tool named `variant_chat_phase`. The tool description SHALL be exactly:

> Record the spec phase of the Cursor chat or Claude Code session calling this tool and put that phase emoji on its title. The tool call does not include the chat id. In Cursor pass chatId as the output of `printenv CURSOR_CONVERSATION_ID` from this chat's shell, unchanged. In Claude Code pass the output of `printenv CLAUDE_CODE_SESSION_ID`, unchanged.

The input SHALL be a strict object whose properties are `slug`, `phase`, `chatId` and `title`. `phase` and `chatId` SHALL be required. `slug` and `title` SHALL be optional. `phase` SHALL accept only `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, and `wrapup-done`. The `slug` description SHALL be exactly `Variant slug; defaults to the current git worktree`. The `phase` description SHALL be exactly `Spec phase just reached: start, start-done, iterate, iterate-done, pipeline, pipeline-done, wrapup, or wrapup-done.` The `chatId` description SHALL be exactly:

> Id of the Cursor chat or Claude Code session calling this tool. Required. The tool call does not include it, and this server does not read it from the environment. In a Cursor chat's shell run `printenv CURSOR_CONVERSATION_ID` and pass that output unchanged; in Claude Code run `printenv CLAUDE_CODE_SESSION_ID`. Do not invent an id and do not reuse an id from another chat.

The `title` description SHALL be exactly `Title of this chat to record. Omit when unknown.` An argument other than those four SHALL fail the call and SHALL record nothing.

#### Scenario: Tools list names the chat id source

- **WHEN** an MCP client lists tools
- **THEN** `variant_chat_phase` is listed with that tool description and those four parameter descriptions
- **AND** `phase` and `chatId` are required
- **AND** `slug` and `title` are not required

#### Scenario: Unknown argument

- **WHEN** a client calls `variant_chat_phase` with an argument other than `slug`, `phase`, `chatId` and `title`
- **THEN** the call fails and the variant state is unchanged

### Requirement: The chat id is only the argument

`variant_chat_phase` SHALL record the chat id from the `chatId` argument and from nowhere else. It SHALL NOT read `CURSOR_CONVERSATION_ID`. It SHALL NOT take a chat id from request metadata. A missing `chatId` or a `chatId` that is empty or only whitespace SHALL fail the call and SHALL record nothing, including when the server process has `CURSOR_CONVERSATION_ID` set and when the variant already has a chat. A `phase` outside the eight phases SHALL fail the call and SHALL record nothing.

#### Scenario: Argument wins over the server environment

- **WHEN** the server process has `CURSOR_CONVERSATION_ID` set to `c1` and the client calls `variant_chat_phase` with `phase` `start` and `chatId` `c9`
- **THEN** the chat recorded for the variant is `c9`

#### Scenario: Environment does not fill a missing id

- **WHEN** the server process has `CURSOR_CONVERSATION_ID` set to `c1` and the client calls `variant_chat_phase` with `phase` `start` and no `chatId`
- **THEN** the call fails and the variant state is unchanged

#### Scenario: Empty chat id

- **WHEN** the client calls `variant_chat_phase` with `phase` `start` and `chatId` `""`
- **THEN** the call fails and the variant state is unchanged

#### Scenario: Whitespace chat id

- **WHEN** the client calls `variant_chat_phase` with `phase` `start` and `chatId` `"   "`
- **THEN** the call fails and the variant state is unchanged

#### Scenario: Request metadata is ignored

- **WHEN** the client calls `variant_chat_phase` with `phase` `start` and `chatId` `c9`, and the request metadata names chat `c1`
- **THEN** the chat recorded for the variant is `c9`

#### Scenario: Metadata does not fill a missing id

- **WHEN** the client calls `variant_chat_phase` with `phase` `start` and no `chatId`, and the request metadata names chat `c1`
- **THEN** the call fails and the variant state is unchanged

#### Scenario: No last-chat fallback

- **WHEN** the variant's most recent chat is `c2` and the client calls `variant_chat_phase` with `phase` `iterate` and no `chatId`
- **THEN** the call fails and the chat `c2` is unchanged

#### Scenario: Unknown phase

- **WHEN** the client calls `variant_chat_phase` with `phase` `finished` and `chatId` `c1`
- **THEN** the call fails and the variant state is unchanged

### Requirement: A valid call records the phase and asks the editor

A call with a known `phase` and a non-empty `chatId` SHALL record that phase for the variant of `slug`, or of the current worktree when `slug` is omitted, and SHALL record that chat id. When `title` is present it SHALL record that title. The call SHALL ask the editor to put the phase emoji on that chat under the same conditions as `variant chat phase`, and SHALL still succeed when no editor answers. The successful result SHALL be JSON text and SHALL NOT be a tool error.

#### Scenario: Record and notify the editor

- **WHEN** a client calls `variant_chat_phase` with `slug` `demo`, `phase` `iterate`, and `chatId` `c1`, and an editor is listening
- **THEN** the runtime state of `demo` records phase `iterate` and chat `c1`
- **AND** the editor socket received `setChatEmoji` for chat `c1` with the emoji of `iterate`
- **AND** the tool result is JSON and is not an error

#### Scenario: No editor

- **WHEN** a client calls `variant_chat_phase` with `phase` `start` and `chatId` `c1`, and no editor is listening
- **THEN** the phase and the chat are recorded
- **AND** the tool result is JSON and is not an error

#### Scenario: Title is stored

- **WHEN** a client calls `variant_chat_phase` with `phase` `start`, `chatId` `c1`, and `title` `My chat`
- **THEN** the recorded chat title is `My chat`

#### Scenario: Omitted slug uses the worktree

- **WHEN** a client calls `variant_chat_phase` with `phase` `start` and `chatId` `c1` from the worktree of `demo`
- **THEN** the phase is recorded for `demo`

### Requirement: The id selects the list of chats

The tool SHALL have no parameter that names the editor. The call SHALL record a `chatId` that is a Claude Code session in `runtime.chats.claudeCode` and SHALL leave `runtime.chats.cursor` unchanged, and SHALL record any other `chatId` in `runtime.chats.cursor`, as `chatPhase` detects the list (`variant-api/chat-phase`). The server SHALL NOT read `CLAUDE_CODE_SESSION_ID` from its environment.

#### Scenario: Claude Code session

- **WHEN** a client calls `variant_chat_phase` with `phase` `start` and `chatId` `s1`, and a transcript of session `s1` exists in the Claude Code config home
- **THEN** `runtime.chats.claudeCode` lists `s1` at `start` and `runtime.chats.cursor` is absent

#### Scenario: Cursor chat

- **WHEN** a client calls it with an id that is no session
- **THEN** the chat is recorded in `runtime.chats.cursor`

#### Scenario: Editor argument

- **WHEN** a client calls it with `editor` `claudeCode`
- **THEN** the call fails as for any unknown argument and the variant state is unchanged

#### Scenario: Environment is not read

- **WHEN** the server process has `CLAUDE_CODE_SESSION_ID` set to `s1` and the client calls it with `phase` `start` and no `chatId`
- **THEN** the call fails and the variant state is unchanged

### Requirement: wrapup-done quiets the other listed chats

A successful `variant_chat_phase` call with `phase` `wrapup-done` SHALL quiet every other chat listed for that variant, under the same conditions as `variant chat phase wrapup-done` (`variant-cli/chat-phase`, `variant-api/chat-phase`). The reporting chat SHALL still receive the emoji of `wrapup-done`. The call SHALL still succeed when no editor answers. The successful result SHALL be JSON text and SHALL NOT be a tool error.

#### Scenario: Tool quiets the earlier chat

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and a client calls `variant_chat_phase` with `phase` `wrapup-done` and `chatId` `c2`, and an editor is listening
- **THEN** the editor socket received `setChatEmoji` for chat `c2` with 🎁
- **AND** the editor socket received `setChatEmoji` for chat `c1` with ✔️
- **AND** the tool result is JSON and is not an error

#### Scenario: No editor

- **WHEN** a client calls `variant_chat_phase` with `phase` `wrapup-done` and `chatId` `c2`, another chat is listed, and no editor is listening
- **THEN** the phase and the chats are recorded
- **AND** the tool result is JSON and is not an error
