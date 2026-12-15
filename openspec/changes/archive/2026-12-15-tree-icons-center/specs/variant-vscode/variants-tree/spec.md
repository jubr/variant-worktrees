## MODIFIED Requirements

### Requirement: The phase emoji is the row icon

A row whose record has a `phaseEmoji` SHALL use that emoji as its icon, drawn at 50% saturation inside the icon square with a 2px inset (1pt). Every such emoji SHALL use one text anchor: `x` 8, `y` 8.5, `text-anchor` middle, `dominant-baseline` central, and `font-size` 12. A variation selector SHALL NOT change that anchor. The emoji SHALL NOT be put in the label. The label SHALL be the slug, and a `dbOnly` suffix SHALL still follow the slug. A row without a `phaseEmoji` SHALL use the monochrome variant mark `vw-mini-icon.svg` as its icon, centered in that same square with a 2px inset (1pt) and painted so it reads on the fill (`#E6E6E6` in a dark theme, `#FFFFFF` in high contrast, `#333333` in a light theme, `#292929` in high-contrast light), and SHALL show the slug alone as its label. The square SHALL be filled with `#3C3C3C` in a dark or high-contrast theme, `#D4D4D4` in a light theme, and `#C4C4C4` in a high-contrast light theme, and SHALL have no outline. A change of color theme SHALL rewrite that square without a reload. A `watching` or `up` row SHALL show a green filled circle after the slug, the character 🟢, and SHALL NOT set a file-decoration color, so the slug stays the normal text color. A `down` row, including a stale record, SHALL show no circle. These icon rules apply to every variant row, including `main`. The tooltip SHALL name the spec phase besides the run state when the record has a phase. Sorting and the rule that `main` comes first SHALL use the slug, not the label. A change of `phaseEmoji` while the view is open SHALL update the icon without a reload. While the row shows the loading icon, that icon SHALL replace the phase or fallback icon and the row SHALL show no green circle.

#### Scenario: Emoji is the icon

- **WHEN** the record of `demo` has `phaseEmoji: 🔨`, `phase: iterate`, and state `down`
- **THEN** the label is `demo`, the icon is the 🔨 emoji at 50% saturation centered in a gray square with no outline, the row shows no green circle, and the tooltip names `iterate`

#### Scenario: Running dot on the phase icon

- **WHEN** the record of `demo` has `phaseEmoji: 🔨` and state `watching`, and the record of `other` has `phaseEmoji: 🔨` and state `up`
- **THEN** both icons are that emoji at 50% saturation centered in a gray square, both rows show a green filled circle after the slug, neither decoration sets a color, and both labels are the slug alone

#### Scenario: Dark and light fills

- **WHEN** the color theme is dark, and then light
- **THEN** the square fill is `#3C3C3C` in the dark theme and `#D4D4D4` in the light theme, and the fallback mark is `#E6E6E6` then `#333333`

#### Scenario: No phase

- **WHEN** a record has no `phaseEmoji` and state `down`
- **THEN** the label is the slug, the icon is `vw-mini-icon.svg` centered in a gray square, and the row shows no green circle

#### Scenario: No phase and running

- **WHEN** a record has no `phaseEmoji` and state `up`
- **THEN** the icon is `vw-mini-icon.svg` centered in a gray square and the row shows a green filled circle after the slug without recoloring it

#### Scenario: Database only

- **WHEN** the record of `demo` is database-only and has `phaseEmoji: ▶️`
- **THEN** the label is the slug plus the database-only suffix, and the icon is that emoji

#### Scenario: Sorting by slug

- **WHEN** the records `zeta` with 🟢 and `alpha` with 🔨 are listed with `variant.sort` `name-asc`
- **THEN** the rows are `alpha` then `zeta` and neither label contains an emoji

#### Scenario: Update

- **WHEN** a phase is recorded for `demo` while the view is open
- **THEN** the icon of the `demo` row shows the new emoji without a reload and the label stays `demo`

#### Scenario: Loading replaces the icon

- **WHEN** play has started on `demo` and the ready check has not finished
- **THEN** the row shows the loading icon and does not show the phase emoji or the green circle

#### Scenario: One anchor

- **WHEN** the icon document is produced for ▶️, for ▶, for 🔨, and for an emoji that is not a default phase emoji
- **THEN** each document places that text at `x` 8 and `y` 8.5, with `text-anchor` middle, `dominant-baseline` central, and `font-size` 12
