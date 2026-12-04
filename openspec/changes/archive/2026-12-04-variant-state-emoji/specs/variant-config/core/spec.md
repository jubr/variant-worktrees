## ADDED Requirements

### Requirement: The runtime state records the spec phase and its chats

The runtime state SHALL accept the keys `phase` and `chats`. `phase` SHALL be one of `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup` and `wrapup-done`. `chats.cursor` SHALL be a list of entries `{id, title, phase}` where `id` is a non-empty string, `title` is an optional non-empty string and `phase` is one of the same eight values; the order of the list SHALL be kept. Any other value or key in those places SHALL fail validation. Both keys SHALL be written to `.cache/variant/state.yaml` and SHALL survive `clearRuntime`, which removes only `mode`, `log` and `watches`. The JSON schema of `variants.local.yaml` SHALL describe them.

#### Scenario: Round trip

- **WHEN** a runtime with `phase: iterate` and `chats.cursor: [{id: c1, phase: iterate}]` is written and read
- **THEN** the read runtime holds the same `phase` and `chats`

#### Scenario: Unknown phase

- **WHEN** `state.yaml` holds `phase: finished`
- **THEN** reading it fails validation

#### Scenario: Cleared runtime keeps them

- **WHEN** `clearRuntime` runs on a runtime with `mode`, `watches`, `phase: pipeline` and one chat
- **THEN** `phase` and `chats` remain and `mode` and `watches` are gone

#### Scenario: Order kept

- **WHEN** `chats.cursor` lists `c2` before `c1`
- **THEN** a read returns `c2` before `c1`
