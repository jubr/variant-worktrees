## ADDED Requirements

### Requirement: Set chat emoji request

The socket SHALL answer the request `setChatEmoji` with `args` `chatId` and `emoji`, both strings, by running the embedded renamer's `setChatEmoji` command with them and answering `{"title":"<resulting title>"}`. Missing or non-string arguments, a renamer that is switched off, and a failure of the command SHALL produce an error response with a non-empty message. After the title is written, the extension SHALL record the chat like the harvest of `variant-vscode/chat-phase-harvest` does: when the emoji is the emoji of a phase in the resolved `variant.phase.emoji` table and the resulting title, without its emoji and trailing digits, is the slug of an active variant, `chatPhase` of that variant SHALL run with that phase and `backfill` and no editor hook, so the chat is upserted into `runtime.chats.cursor` and `runtime.phase` becomes the highest. An emoji that is no phase emoji, or a title that names no active variant, SHALL record nothing. A failure of the recording SHALL be logged and SHALL NOT change the response. `setChatEmoji` is not a lifecycle command: it SHALL NOT start or stop a variant.

#### Scenario: Request marks the chat

- **WHEN** a client sends `{"name":"setChatEmoji","args":{"chatId":"c1","emoji":"🔨"}}` and chat `c1` is titled `demo`
- **THEN** the chat is titled `🔨 demo` and the response line is `{"title":"🔨 demo"}`

#### Scenario: Missing argument

- **WHEN** the request has no `emoji`
- **THEN** the response has a non-empty `error.message` and no chat is renamed

#### Scenario: Renamer off

- **WHEN** chat renaming is switched off and the request arrives
- **THEN** the response has an `error.message` that says chat renaming is off

#### Scenario: Request records the chat

- **WHEN** the request `{"chatId":"c1","emoji":"🔨"}` is answered with the title `🔨 demo2`, `🔨` is the emoji of `iterate` and `demo` is an active variant
- **THEN** `runtime.chats.cursor` of `demo` holds `c1` at phase `iterate`, and `runtime.phase` is at least `iterate`
- **AND** no second title edit is made

#### Scenario: Not a phase emoji

- **WHEN** the emoji is `🎉`, which no phase uses
- **THEN** the chat is titled and nothing is recorded

#### Scenario: Recording fails

- **WHEN** the state file cannot be written
- **THEN** the response still carries the title and one `[phase]` error line is logged

#### Scenario: Not a lifecycle command

- **WHEN** the request `setChatEmoji` is handled
- **THEN** no `variant-api` lifecycle operation runs

#### Scenario: Title emoji ignored

- **WHEN** `variant.phase.titleEmoji` is `ignore` in the `variants.yaml` of the project and the request `setChatEmoji` arrives
- **THEN** the response has an `error.message` that says title emoji edits are ignored by `variant.phase.titleEmoji`
- **AND** no chat is renamed

### Requirement: A list invocation is not written

The Variant Worktrees channel SHALL NOT write a log event whose message is `list` or starts with `list `, from the CLI, from MCP, or with no origin. Other messages, including `listed variants`, SHALL still be written.

#### Scenario: Hidden from either origin

- **WHEN** a log request carries the message `list` or `list --verbose` and the origin `cli` or `mcp`
- **THEN** the channel has no line for that message
- **AND** a log request whose message is `listed variants` is still written
