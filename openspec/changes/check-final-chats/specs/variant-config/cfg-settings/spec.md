## MODIFIED Requirements

### Requirement: Phase emoji setting

The system SHALL accept an optional `variant.phase` for the settings of the spec phases. The system SHALL accept an optional `variant.phase.emoji`, a map from a spec phase (`start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`) or from `final` to one emoji. `final` SHALL NOT be a spec phase: it names the quiet mark that `wrapup-done` puts on the other listed chats (`variant-api/chat-phase`). Each value SHALL be exactly one emoji: a single grapheme that is a pictographic character, with its variation selector, skin tone or zero-width-joined sequence, or a flag. Any other key SHALL be reported as an unknown key, as for every other setting, and SHALL have no effect. Any value that is empty, has several emoji or is not an emoji SHALL fail validation. The configured emoji SHALL replace those of the default table of `variant-api/chat-phase` for the phases it names, and SHALL replace the default quiet mark ✔️ when it names `final`. The resolved configuration SHALL always carry `variant.phase.emoji` as a complete table: the configured emoji for the phases named, the default for every other phase, and `final` as the configured quiet mark or ✔️. The JSON schema of `variants.yaml` SHALL describe the setting.

#### Scenario: Defaults

- **WHEN** `variants.yaml` does not set `variant.phase.emoji`
- **THEN** the resolved `variant.phase.emoji` is the default table, 🔨 for `iterate` and 🎁 for `wrapup-done` among the eight
- **AND** the resolved `variant.phase.emoji.final` is ✔️

#### Scenario: One phase overridden

- **WHEN** `variant.phase.emoji` is `{iterate: "🛠️"}`
- **THEN** the resolved `variant.phase.emoji.iterate` is 🛠️
- **AND** every other phase keeps its default emoji
- **AND** `variant.phase.emoji.final` is ✔️

#### Scenario: Quiet mark overridden

- **WHEN** `variant.phase.emoji` is `{final: "☑️"}`
- **THEN** the resolved `variant.phase.emoji.final` is ☑️
- **AND** every phase keeps its default emoji

#### Scenario: Unknown phase

- **WHEN** `variant.phase.emoji` has the key `finished`
- **THEN** loading the configuration warns about the unknown key `variant.phase.emoji.finished`
- **AND** the resolved table has the eight default phases, `final` ✔️, and no `finished`

#### Scenario: Other keys of variant.phase

- **WHEN** `variant.phase` has the key `other`
- **THEN** loading the configuration warns about the unknown key `variant.phase.other`
- **AND** `variant.phase.emoji` still resolves to the default table

#### Scenario: Not exactly one emoji

- **WHEN** a value of `variant.phase.emoji` is `""`, `"ok"`, `"7"` or `"🔨🧪"`
- **THEN** loading the configuration fails validation

#### Scenario: Compound emoji accepted

- **WHEN** a value of `variant.phase.emoji` is a flag, a skin-tone emoji or a zero-width-joined sequence
- **THEN** loading the configuration succeeds

## ADDED Requirements

### Requirement: Phase final emoji setting

The system SHALL accept `variant.phase.finalEmoji`, `update` or `ignore`, defaulting to `update`. With `ignore`, recording `wrapup-done` SHALL leave the titles of the other listed chats alone (`variant-api/chat-phase`); the reporting chat SHALL still receive the emoji of `wrapup-done` when `variant.phase.titleEmoji` is `update`. With `update`, those other chats SHALL receive the quiet mark of `variant.phase.emoji.final`. Any other value SHALL fail validation. The resolved configuration SHALL always carry `variant.phase.finalEmoji`. The JSON schema of `variants.yaml` SHALL describe the setting.

#### Scenario: Default

- **WHEN** `variants.yaml` does not set `variant.phase.finalEmoji`
- **THEN** the resolved `variant.phase.finalEmoji` is `update`

#### Scenario: Configured ignore

- **WHEN** `variant.phase.finalEmoji` is `ignore`
- **THEN** the resolved configuration carries `ignore`

#### Scenario: Other values

- **WHEN** `variant.phase.finalEmoji` is `off` or `true`
- **THEN** loading the configuration fails validation
