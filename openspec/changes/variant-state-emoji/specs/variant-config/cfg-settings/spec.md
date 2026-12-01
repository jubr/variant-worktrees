## ADDED Requirements

### Requirement: Phase emoji setting

The system SHALL accept an optional `variant.phaseEmoji`, a map from a spec phase (`start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`) to the emoji that stands for it. Each value SHALL be exactly one emoji: a single grapheme that is a pictographic character, with its variation selector, skin tone or zero-width-joined sequence, or a flag. Any other key SHALL be reported as an unknown key, as for every other setting, and SHALL have no effect. Any value that is empty, has several emoji or is not an emoji SHALL fail validation. The configured emoji SHALL replace those of the default table of `variant-api/chat-phase` for the phases it names. The resolved configuration SHALL always carry `variant.phaseEmoji` as a complete table: the configured emoji for the phases named, the default for every other. The JSON schema of `variants.yaml` SHALL describe the setting.

#### Scenario: Defaults

- **WHEN** `variants.yaml` does not set `variant.phaseEmoji`
- **THEN** the resolved `variant.phaseEmoji` is the default table, 🔨 for `iterate` and 🎁 for `wrapup-done` among the eight

#### Scenario: One phase overridden

- **WHEN** `variant.phaseEmoji` is `{iterate: "🛠️"}`
- **THEN** the resolved `variant.phaseEmoji.iterate` is 🛠️
- **AND** every other phase keeps its default emoji

#### Scenario: Unknown phase

- **WHEN** `variant.phaseEmoji` has the key `finished`
- **THEN** loading the configuration warns about the unknown key `variant.phaseEmoji.finished`
- **AND** the resolved table has the eight default phases and no `finished`

#### Scenario: Not exactly one emoji

- **WHEN** a value of `variant.phaseEmoji` is `""`, `"ok"`, `"7"` or `"🔨🧪"`
- **THEN** loading the configuration fails validation

#### Scenario: Compound emoji accepted

- **WHEN** a value of `variant.phaseEmoji` is a flag, a skin-tone emoji or a zero-width-joined sequence
- **THEN** loading the configuration succeeds
