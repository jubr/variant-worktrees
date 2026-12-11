# meta/spec-skills Specification

## Purpose

The spec skills are the only source of the spec phase of a variant, so each skill reports when it starts and when it is done with `variant chat phase`, in a way a test can check.


## Requirements

### Requirement: Each spec skill reports its phase

The skills `vw-spec-start`, `vw-spec-iterate`, `vw-spec-pipeline` and `vw-spec-wrapup` SHALL each contain the command `variant -s $slug chat phase <phase>` for their own phase as a numbered step when they start, and `variant -s $slug chat phase <phase>-done` as a bullet of their section `Done when`, not as a numbered step, except `vw-spec-wrapup`, whose done report is a numbered step (`start`, `iterate`, `pipeline`, `wrapup`). Both SHALL be that command followed by `fire-n-forget, no chat output`. The numbered steps of a skill SHALL be numbered one after the other, without gaps. The started step SHALL come before the first step that changes anything. `vw-spec-start` SHALL report `start` once the worktree exists, because the command needs it, and `start-done` after the commit of the change artifacts. `vw-spec-iterate` SHALL report `iterate-done` only after `task check:full` passes. `vw-spec-pipeline` SHALL report `pipeline-done` only after the pull request checks succeed. `vw-spec-wrapup` SHALL report `wrapup-done` in a numbered step before the step that runs `variant implode`, because implode removes the worktree and the phase with it. No skill SHALL pass a chat id: the command finds it. A failing or unknown `variant chat phase` (an older `variant` binary) SHALL NOT stop a skill: `fire-n-forget` means the result is not awaited and not acted on.

#### Scenario: Every skill reports twice

- **WHEN** the four skill files are read
- **THEN** each has one numbered step with `variant -s $slug chat phase` and its phase, and one `Done when` bullet with its done phase
- **AND** no numbered step names the done phase, except the one of `vw-spec-wrapup`, which has no such bullet

#### Scenario: Steps are numbered without gaps

- **WHEN** the numbered steps of a skill are read
- **THEN** their numbers are 1, 2, 3 and so on

#### Scenario: Wrapup reports done before implode

- **WHEN** the steps of `vw-spec-wrapup` are read in order
- **THEN** the step with `variant -s $slug chat phase wrapup-done` comes after the fast-forward step and before the implode step

#### Scenario: A failing report does not block

- **WHEN** a skill file is read
- **THEN** both reports are the command followed by `fire-n-forget, no chat output`

#### Scenario: Done follows the gate

- **WHEN** the `Done when` section of `vw-spec-iterate` is read in order
- **THEN** `variant -s $slug chat phase iterate-done` comes after the bullet that names `task check:full`
