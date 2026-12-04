## ADDED Requirements

### Requirement: Phase emoji setting

The system SHALL accept an optional `variant.phase`, the settings of the spec phases, whose only setting today is `variant.phase.emoji`; any other key of `variant.phase` SHALL be reported as an unknown key, as for every other setting, so that later phase settings join `emoji` there. The system SHALL accept an optional `variant.phase.emoji`, a map from a spec phase (`start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`) to the emoji that stands for it. Each value SHALL be exactly one emoji: a single grapheme that is a pictographic character, with its variation selector, skin tone or zero-width-joined sequence, or a flag. Any other key SHALL be reported as an unknown key, as for every other setting, and SHALL have no effect. Any value that is empty, has several emoji or is not an emoji SHALL fail validation. The configured emoji SHALL replace those of the default table of `variant-api/chat-phase` for the phases it names. The resolved configuration SHALL always carry `variant.phase.emoji` as a complete table: the configured emoji for the phases named, the default for every other. The JSON schema of `variants.yaml` SHALL describe the setting.

#### Scenario: Defaults

- **WHEN** `variants.yaml` does not set `variant.phase.emoji`
- **THEN** the resolved `variant.phase.emoji` is the default table, 🔨 for `iterate` and 🎁 for `wrapup-done` among the eight

#### Scenario: One phase overridden

- **WHEN** `variant.phase.emoji` is `{iterate: "🛠️"}`
- **THEN** the resolved `variant.phase.emoji.iterate` is 🛠️
- **AND** every other phase keeps its default emoji

#### Scenario: Unknown phase

- **WHEN** `variant.phase.emoji` has the key `finished`
- **THEN** loading the configuration warns about the unknown key `variant.phase.emoji.finished`
- **AND** the resolved table has the eight default phases and no `finished`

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

### Requirement: Phase display settings

The system SHALL accept two more settings under `variant.phase`. `variant.phase.treeEmoji` SHALL be `show` or `hide` and default to `show`; it decides whether the views show the phase emoji. `variant.phase.titleEmoji` SHALL be `update` or `ignore` and default to `update`; with `ignore` no chat title is edited for a phase. Any other value SHALL fail validation. The resolved configuration SHALL always carry both. The JSON schema of `variants.yaml` SHALL describe them.

#### Scenario: Defaults

- **WHEN** `variants.yaml` sets neither setting
- **THEN** the resolved `variant.phase.treeEmoji` is `show` and `variant.phase.titleEmoji` is `update`

#### Scenario: Configured values

- **WHEN** `variant.phase.treeEmoji` is `hide` and `variant.phase.titleEmoji` is `ignore`
- **THEN** the resolved configuration carries exactly those values

#### Scenario: Other values

- **WHEN** `variant.phase.treeEmoji` is `off` or `variant.phase.titleEmoji` is `true`
- **THEN** loading the configuration fails validation
