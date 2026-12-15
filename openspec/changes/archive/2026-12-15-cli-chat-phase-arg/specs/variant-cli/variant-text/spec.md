## ADDED Requirements

### Requirement: Create, up and watch text name the main tree

The text output of `variant create`, `variant up` and `variant watch` SHALL show the line `maintree:` directly after the line `worktree:`, with the two values aligned. Its value SHALL be the absolute path of the primary (main) checkout of the repository, that is the first entry of `git worktree list`. The line SHALL be omitted when that path is the same as the `worktree:` path (the variant `main`). In `watch` the line is part of the start block, so it appears when the watches start and not only at the end. `status`, `list`, `--json` and `--yaml` SHALL NOT gain the line or a field.

#### Scenario: Create

- **WHEN** a person runs `variant -s demo create` in the checkout `/p/main`, whose worktrees live in `/p`
- **THEN** stdout is `Created demo`, then `worktree:  /p/_v-demo`, then `maintree:  /p/main`, then `database:` as before

#### Scenario: Run from a worktree

- **WHEN** a person runs `variant -s demo watch` from the worktree `/p/_v-other`
- **THEN** the start block shows `worktree:  /p/_v-demo` and `maintree:  /p/main`

#### Scenario: Up

- **WHEN** a person runs `variant -s demo up`
- **THEN** the lines after `Started demo (up)` are `worktree:`, `maintree:` and `target:`, in this order

#### Scenario: Main variant

- **WHEN** a person runs `variant -s main watch`
- **THEN** the start block has no `maintree:` line

#### Scenario: Structured output

- **WHEN** a person runs `variant -s demo create --json`
- **THEN** the JSON has no `maintree` field
