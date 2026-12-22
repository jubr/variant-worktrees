## ADDED Requirements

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
