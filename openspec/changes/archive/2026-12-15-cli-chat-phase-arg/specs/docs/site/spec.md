## ADDED Requirements

### Requirement: The Global flags table lists --chat-phase

The table of *Global flags* on the CLI page SHALL have a row `--chat-phase <phase>`, after the `-s` row, that lists the eight phases, says that the report runs once the worktree exists for `create`, `provision`, `up` and `watch` and before the command for the others, that text output prints the line of `variant chat phase` and `--json` and `--yaml` print nothing extra, and that a failed report does not fail the command. The Commands page options tables SHALL NOT have the row. Every example in the documentation that shows the text output of `variant create` SHALL show the `maintree:` line under `worktree:`.

#### Scenario: Row present

- **WHEN** the built CLI page is read
- **THEN** the Global flags table has a `--chat-phase` row directly after the `-s` row, and names `start-done` and `wrapup-done`

#### Scenario: Not a command option

- **WHEN** the options tables of the Commands page are read
- **THEN** none has a `--chat-phase` row

#### Scenario: Create examples

- **WHEN** a documentation example shows the output of `variant create`
- **THEN** the line after `worktree:` starts with `maintree:`
