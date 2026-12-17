# meta/spec-skills Specification

## Purpose

The spec skills are the only source of the spec phase of a variant, so each skill reports when it starts and when it is done with `variant chat phase`, in a way a test can check.


## Requirements

### Requirement: Each spec skill reports its phase

The skills `vw-spec-iterate`, `vw-spec-pipeline` and `vw-spec-wrapup` SHALL each contain the command `variant -s $slug chat phase <phase>` for their own phase as a numbered step when they start, and `variant -s $slug chat phase <phase>-done` as a bullet of their section `Done when`, not as a numbered step, except `vw-spec-wrapup`, whose done report is a numbered step (`iterate`, `pipeline`, `wrapup`). Both SHALL be that command followed by `fire-n-forget, no chat output`. The skill `vw-spec-start` SHALL report `start` with the global option `--chat-phase=start` on its `variant -s $slug create` command, which reports as soon as the worktree exists, and SHALL have no numbered step with `variant -s $slug chat phase start`. It SHALL report `start-done` as a bullet of its `Done when` section, as the other skills do. The numbered steps of a skill SHALL be numbered one after the other, without gaps. The started step SHALL come before the first step that changes anything, except that for `vw-spec-start` the `create` command is that step. `vw-spec-start` SHALL report `start-done` after the commit of the change artifacts. `vw-spec-iterate` SHALL report `iterate-done` only after `task check:full` passes. `vw-spec-pipeline` SHALL report `pipeline-done` only after the pull request checks succeed. `vw-spec-wrapup` SHALL report `wrapup-done` in a numbered step before the step that runs `variant implode`, because implode removes the worktree and the phase with it. No skill SHALL pass a chat id: the command finds it. A failing or unknown `variant chat phase` (an older `variant` binary) SHALL NOT stop a skill: `fire-n-forget` means the result is not awaited and not acted on.

#### Scenario: Every skill reports twice

- **WHEN** the four skill files are read
- **THEN** `vw-spec-iterate`, `vw-spec-pipeline` and `vw-spec-wrapup` each have one numbered step with `variant -s $slug chat phase` and its phase, and `vw-spec-start` has the command `variant -s $slug create` with `--chat-phase=start`
- **AND** each has one `Done when` bullet with its done phase
- **AND** no numbered step names the done phase, except the one of `vw-spec-wrapup`, which has no such bullet

#### Scenario: Start reports through create

- **WHEN** the steps of `vw-spec-start` are read
- **THEN** the step that runs `variant -s $slug create` contains `--chat-phase=start`
- **AND** no step contains `chat phase start` followed by a space or the end of the line

#### Scenario: Steps are numbered without gaps

- **WHEN** the numbered steps of a skill are read
- **THEN** their numbers are 1, 2, 3 and so on

#### Scenario: Wrapup reports done before implode

- **WHEN** the steps of `vw-spec-wrapup` are read in order
- **THEN** the step with `variant -s $slug chat phase wrapup-done` comes after the fast-forward step and before the implode step

#### Scenario: A failing report does not block

- **WHEN** a skill file is read
- **THEN** every `variant -s $slug chat phase` report is the command followed by `fire-n-forget, no chat output`

#### Scenario: Done follows the gate

- **WHEN** the `Done when` section of `vw-spec-iterate` is read in order
- **THEN** `variant -s $slug chat phase iterate-done` comes after the bullet that names `task check:full`

### Requirement: Skills and contributor docs give the shell prefix that traces

Where `AGENTS.md`, `CONTRIBUTING.md` and the skills under `.agents/skills/` give the shell prefix an agent runs at the start of a series of commands, it SHALL be `cd <dir> && eval "$(mise hook-env -s bash)"; set -x;`, with `set -x` outside the command substitution so it applies to the shell that runs the commands. None of them SHALL contain `mise hook-env -s bash; set -x` inside one `$(...)`, nor `mise hook-env -s bash); set -x"` inside one `eval` string. `vw-spec-start` SHALL run `variant create` as `cd {workspace}/{main} && eval "$(mise hook-env -s bash)"; set -x; variant -s $slug create ...` and SHALL say to run it with no discovery of the worktrees first (no `ls`, `git worktree`, or `git` calls to find the trees).

#### Scenario: Prefix form

- **WHEN** the three documents and the skills are searched for `hook-env`
- **THEN** each match is followed by `)"; set -x` and none is followed by `; set -x)` or `); set -x"`

#### Scenario: Start runs create straight away

- **WHEN** the steps of `vw-spec-start` are read
- **THEN** the step that creates the workspace is the prefix, then `variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start`, and says to run it without first listing directories, worktrees or branches
