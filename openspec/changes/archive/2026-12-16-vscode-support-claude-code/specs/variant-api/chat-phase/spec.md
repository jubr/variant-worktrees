## ADDED Requirements

### Requirement: Recording a phase for a Claude Code session

`chatPhase` SHALL accept the option `editor`, `cursor` or `claudeCode`, and SHALL detect the editor when it is omitted ("The editor is detected"). With `claudeCode`, every rule of "Recording a phase" and "Backfilling a chat" SHALL apply to the list `runtime.chats.claudeCode` instead of `runtime.chats.cursor`: the entry `{id, title, phase}`, the order of most recently reported first, the fallback to the front entry when no chat id is given, the one-per-chat rule, and the call of the editor hook with the id and the emoji. `runtime.phase` SHALL be shared: it becomes the highest of its value and the phase whichever editor reports. The other list SHALL NOT be changed by the call. A list SHALL be written only when it holds at least one entry; an empty list SHALL be omitted. Both lists SHALL be part of the meta information of `status` and `list` with `verbose`.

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

#### Scenario: Explicit editor wins

- **WHEN** `editor` is `claudeCode` and the id is listed in `runtime.chats.cursor`
- **THEN** the chat is recorded in `runtime.chats.claudeCode`

### Requirement: The editor is detected

An id of one editor SHALL never resolve in the other, so callers SHALL NOT have to name the editor. With `editor` omitted, `chatPhase` SHALL take the editor of the first rule that applies: the list of `runtime.chats` that holds the chat id (`claudeCode` before `cursor`); `claudeCode` when a transcript `projects/<project>/<chatId>.jsonl` exists below the Claude Code config home (the option `claudeConfigHome`, else `CLAUDE_CONFIG_DIR` of the environment, else `.claude` in the home folder; an id with a path separator never matches); `cursor`. With no chat id, the editor SHALL be `cursor` when `runtime.chats.cursor` is not empty, else `claudeCode` when `runtime.chats.claudeCode` is not empty, else `cursor`. The detection SHALL be logged at `debug` as `editor=<editor> from <rule>`.

#### Scenario: Listed id

- **WHEN** `runtime.chats.claudeCode` lists `s1` and `iterate` is recorded for `s1` without an editor
- **THEN** `s1` stays in `runtime.chats.claudeCode` and `runtime.chats.cursor` is absent

#### Scenario: Transcript

- **WHEN** no list holds `s1` and the config home has `projects/-work/s1.jsonl`
- **THEN** `s1` is recorded in `runtime.chats.claudeCode`

#### Scenario: Unknown id

- **WHEN** no list holds `c1` and no transcript has that id
- **THEN** `c1` is recorded in `runtime.chats.cursor`

#### Scenario: Path-like id

- **WHEN** the id is `../sessions/x`
- **THEN** no transcript is read and the chat is recorded in `runtime.chats.cursor`

#### Scenario: No id and only Claude Code sessions listed

- **WHEN** no chat id is given, `runtime.chats.cursor` is empty and `runtime.chats.claudeCode` lists `s2` then `s1`
- **THEN** the phase is recorded for `s2`

#### Scenario: Default editor

- **WHEN** no `editor` is given, the id is listed nowhere and no transcript exists
- **THEN** the chat is recorded in `runtime.chats.cursor` as before
