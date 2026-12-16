## MODIFIED Requirements

### Requirement: The runtime state records the spec phase and its chats

The runtime state SHALL accept the keys `phase` and `chats`. `phase` SHALL be one of `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup` and `wrapup-done`. `chats.cursor` and `chats.claudeCode` SHALL each be a list of entries `{id, title, phase}` where `id` is a non-empty string, `title` is an optional non-empty string and `phase` is one of the same eight values; the order of each list SHALL be kept. A list SHALL be written only when it holds at least one entry, and `chats` only when at least one list is written; an empty list SHALL be omitted on write and SHALL read as absent. Any other key in those places SHALL be ignored with one warning that names the file and the path, as for an unknown key of an operational file. Any other value SHALL be dropped with one warning that names the file and the path, and the rest of the file SHALL still be read. Both keys SHALL be written to `.cache/variant/state.yaml` and SHALL survive `clearRuntime`, which removes only `mode`, `log` and `watches`. The JSON schema of `variants.local.yaml` SHALL describe them.

#### Scenario: Round trip

- **WHEN** a runtime with `phase: iterate` and `chats.cursor: [{id: c1, phase: iterate}]` is written and read
- **THEN** the read runtime holds the same `phase` and `chats`

#### Scenario: Claude Code list round trip

- **WHEN** a runtime with `chats.claudeCode: [{id: s1, title: demo, phase: start}]` is written and read
- **THEN** the read runtime holds the same list and no `chats.cursor`

#### Scenario: Empty lists are not written

- **WHEN** a runtime with `chats: {cursor: [], claudeCode: []}` is written
- **THEN** `state.yaml` has no `chats` key

#### Scenario: One empty list

- **WHEN** a runtime with `chats: {cursor: [], claudeCode: [{id: s1, phase: start}]}` is written
- **THEN** `state.yaml` has `chats.claudeCode` and no `chats.cursor`

#### Scenario: Unknown phase

- **WHEN** `state.yaml` holds `slug: demo` and `phase: finished`
- **THEN** reading succeeds, the resolved state has slug `demo` and no `phase`, and one warning names the file and `phase`

#### Scenario: Unknown key beside a chat

- **WHEN** one `chats.cursor` entry has `id`, `phase`, and an unknown key
- **THEN** the entry keeps `id` and `phase`, the unknown key is absent, and one warning names that key

#### Scenario: Unknown editor list

- **WHEN** `chats` holds a key `vim` beside `cursor`
- **THEN** `cursor` is kept, `vim` is absent, and one warning names that key

#### Scenario: Cleared runtime keeps them

- **WHEN** `clearRuntime` runs on a runtime with `mode`, `watches`, `phase: pipeline` and one chat
- **THEN** `phase` and `chats` remain and `mode` and `watches` are gone

#### Scenario: Order kept

- **WHEN** `chats.cursor` lists `c2` before `c1`
- **THEN** a read returns `c2` before `c1`
