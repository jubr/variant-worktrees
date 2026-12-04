## ADDED Requirements

### Requirement: The phase emoji leads the row label

A row whose record has a `phaseEmoji` SHALL start its label with that emoji and one space, before the slug (`🔨 demo`), and a `dbOnly` suffix SHALL still follow the slug. A row without it SHALL show the slug alone. The emoji SHALL be the first character of the label for every row that has one, including `main`. The tooltip SHALL name the spec phase besides the run state. Sorting and the rule that `main` comes first SHALL use the slug, not the label.

#### Scenario: Emoji before the slug

- **WHEN** the record of `demo` has `phaseEmoji: 🔨` and `phase: iterate`
- **THEN** the label of its row is `🔨 demo` and its tooltip names `iterate`

#### Scenario: No phase

- **WHEN** a record has no `phaseEmoji`
- **THEN** the label of its row is the slug

#### Scenario: Sorting by slug

- **WHEN** the records `zeta` with 🟢 and `alpha` with 🔨 are listed with `variant.sort` `name-asc`
- **THEN** the rows are `🔨 alpha` then `🟢 zeta`

#### Scenario: Update

- **WHEN** a phase is recorded for `demo` while the view is open
- **THEN** the label of the `demo` row shows the new emoji without a reload
