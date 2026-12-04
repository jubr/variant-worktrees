## ADDED Requirements

### Requirement: The phase emoji leads the row

A row whose variant has a `phaseEmoji` SHALL show it as the first character of the row, followed by one space and the slug (`🔨 demo`), and SHALL name the spec phase (`phase`) as the tooltip of the emoji. A row without it SHALL show the slug alone. The accessible name of the row SHALL stay the slug, and the emoji SHALL be hidden from assistive technology because the spec phase is named by the tooltip text. The order of rows SHALL use the slug.

#### Scenario: Emoji before the slug

- **WHEN** a record has `slug: demo`, `phase: iterate-done` and `phaseEmoji: 🧪`
- **THEN** the text of its row begins with `🧪 demo`
- **AND** the emoji's tooltip is `iterate-done`

#### Scenario: Accessible name is the slug

- **WHEN** the same row is looked up by accessible name
- **THEN** its name is `demo`

#### Scenario: No phase

- **WHEN** a record has no `phaseEmoji`
- **THEN** the row shows `demo` alone

#### Scenario: Update

- **WHEN** the host delivers a new set where `demo` has another `phaseEmoji`
- **THEN** the row shows the new emoji
