## ADDED Requirements

### Requirement: README Bun slim section

The repository README SHALL have a second-level section headed `Bun slim` immediately after `Packages` and immediately before `Contributing`. The section SHALL link to `https://github.com/jubr/bun-slim` and to `https://jubr.github.io/variant-worktrees/development/bun-standalone-slim.html`. It SHALL contain the same two size tables as the Bun standalone slim page, character for character, including the line that names the slim release. It SHALL NOT describe the compile, the fetch, or `task package:cli`. The `variant-vscode` package README SHALL NOT have a `Bun slim` section.

#### Scenario: The section sits after Packages

- **WHEN** the second-level headings of the repository README are listed in order
- **THEN** `Bun slim` follows `Packages` and precedes `Contributing`

#### Scenario: Links and both tables

- **WHEN** the `Bun slim` section of the repository README is read
- **THEN** it links to `https://github.com/jubr/bun-slim`
- **AND** it links to `https://jubr.github.io/variant-worktrees/development/bun-standalone-slim.html`
- **AND** its two size tables equal the two size tables of `docs/development/bun-standalone-slim.md`

#### Scenario: The section stays short

- **WHEN** the `Bun slim` section of the repository README is read
- **THEN** it does not contain `task package:cli` or `VARIANT_BUN_RUNTIME`

#### Scenario: The extension README has no Bun slim section

- **WHEN** the `variant-vscode` package README is read
- **THEN** it has no second-level heading `Bun slim`
