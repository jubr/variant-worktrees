## ADDED Requirements

### Requirement: Recording a phase for a Claude Code session

`chatPhase` SHALL accept the option `editor`, `cursor` (the default) or `claudeCode`. With `claudeCode`, every rule of "Recording a phase" and "Backfilling a chat" SHALL apply to the list `runtime.chats.claudeCode` instead of `runtime.chats.cursor`: the entry `{id, title, phase}`, the order of most recently reported first, the fallback to the front entry when no chat id is given, the one-per-chat rule, and the call of the editor hook with the id and the emoji. `runtime.phase` SHALL be shared: it becomes the highest of its value and the phase whichever editor reports. The other list SHALL NOT be changed by the call. A list SHALL be written only when it holds at least one entry; an empty list SHALL be omitted. Both lists SHALL be part of the meta information of `status` and `list` with `verbose`.

#### Scenario: First Claude Code session

- **WHEN** `demo` has no recorded phase and `start` is recorded for session `s1` with editor `claudeCode`
- **THEN** `runtime.chats.claudeCode` is `[{id: s1, phase: start}]` and `runtime.chats.cursor` is absent
- **AND** `runtime.phase` is `start`

#### Scenario: Lists stay apart

- **WHEN** `runtime.chats.cursor` lists `c1` and `iterate` is recorded for session `s1` with editor `claudeCode`
- **THEN** `runtime.chats.cursor` is still `c1` and `runtime.chats.claudeCode` lists `s1`
- **AND** `runtime.phase` is at least `iterate`

#### Scenario: No chat id falls back inside the editor's list

- **WHEN** `runtime.chats.claudeCode` lists `s2` then `s1`, `runtime.chats.cursor` lists `c1`, and a phase is recorded without a chat id with editor `claudeCode`
- **THEN** the phase is recorded for `s2`

#### Scenario: Backfill appends

- **WHEN** `runtime.chats.claudeCode` lists `s2` then `s1` and `start` is backfilled for `s3` with editor `claudeCode`
- **THEN** the list is `s2`, `s1`, `s3`

#### Scenario: Default editor

- **WHEN** no `editor` is given
- **THEN** the chat is recorded in `runtime.chats.cursor` as before
