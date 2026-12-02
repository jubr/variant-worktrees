## ADDED Requirements

### Requirement: Set chat emoji request

The socket SHALL answer the request `setChatEmoji` with `args` `chatId` and `emoji`, both strings, by running the embedded renamer's `setChatEmoji` command with them and answering `{"title":"<resulting title>"}`. Missing or non-string arguments, a renamer that is switched off, and a failure of the command SHALL produce an error response with a non-empty message. `setChatEmoji` is not a lifecycle command: it SHALL NOT start, stop or change a variant.

#### Scenario: Request marks the chat

- **WHEN** a client sends `{"name":"setChatEmoji","args":{"chatId":"c1","emoji":"🔨"}}` and chat `c1` is titled `demo`
- **THEN** the chat is titled `🔨 demo` and the response line is `{"title":"🔨 demo"}`

#### Scenario: Missing argument

- **WHEN** the request has no `emoji`
- **THEN** the response has a non-empty `error.message` and no chat is renamed

#### Scenario: Renamer off

- **WHEN** chat renaming is switched off and the request arrives
- **THEN** the response has an `error.message` that says chat renaming is off

#### Scenario: Not a lifecycle command

- **WHEN** the request `setChatEmoji` is handled
- **THEN** no `variant-api` lifecycle operation runs

#### Scenario: Title emoji ignored

- **WHEN** `variant.phase.titleEmoji` is `ignore` in the `variants.yaml` of the project and the request `setChatEmoji` arrives
- **THEN** the response has an `error.message` that says title emoji edits are ignored by `variant.phase.titleEmoji`
- **AND** no chat is renamed
