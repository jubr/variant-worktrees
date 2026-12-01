## Purpose

The spec skills are the only source of the spec phase of a variant, so each skill reports when it starts and when it is done with `variant chat phase`, in a way a test can check.

## ADDED Requirements

### Requirement: Each spec skill reports its phase

The skills `vw-spec-start`, `vw-spec-iterate`, `vw-spec-pipeline` and `vw-spec-wrapup` SHALL each contain, as numbered steps, the command `variant chat phase <phase>` for their own phase when they start and `variant chat phase <phase>-done` when they are done (`start`, `iterate`, `pipeline`, `wrapup`). The started step SHALL come before the first step that changes anything. `vw-spec-start` SHALL report `start` once the worktree exists, because the command needs it, and `start-done` after the commit of the change artifacts. `vw-spec-iterate` SHALL report `iterate-done` only after `task check:full` passes. `vw-spec-pipeline` SHALL report `pipeline-done` only after the pull request checks succeed. `vw-spec-wrapup` SHALL report `wrapup-done` before `variant implode`, because implode removes the worktree and the phase with it. No skill SHALL pass a chat id: the command finds it. A failing or unknown `variant chat phase` (an older `variant` binary) SHALL NOT stop a skill: each step says to continue and to mention the failure in chat.

#### Scenario: Every skill has both steps

- **WHEN** the four skill files are read
- **THEN** each names `variant chat phase` with its phase and with its done phase

#### Scenario: Wrapup reports done before implode

- **WHEN** the steps of `vw-spec-wrapup` are read in order
- **THEN** `variant chat phase wrapup-done` comes before `variant implode`

#### Scenario: A failing report does not block

- **WHEN** a skill file is read
- **THEN** each `variant chat phase` step says to continue when the command fails

#### Scenario: Done follows the gate

- **WHEN** the steps of `vw-spec-iterate` are read in order
- **THEN** `variant chat phase iterate-done` comes after the step that runs `task check:full`
