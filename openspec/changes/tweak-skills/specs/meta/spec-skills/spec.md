## MODIFIED Requirements

### Requirement: Skills and contributor docs give the shell prefix that traces

Where `AGENTS.md`, `CONTRIBUTING.md` and the skills under `.agents/skills/` give the shell prefix an agent runs at the start of a series of commands, it SHALL be `cd <dir> && eval "$(mise hook-env -s bash)"`, with no `set -x` in it. `AGENTS.md` SHALL give that prefix followed on the same line by the definition of the shell function `ai-exec`, which writes the command and then its exit status to stderr around an `eval` of its arguments. `AGENTS.md` and the four `vw-spec-*` skills SHALL tell the agent to run each command as `ai-exec cmd args`, so the trace covers only those commands and stdout is not affected. `AGENTS.md` SHALL tell the agent to run a command in another directory as `mise -C <dir> x -- cmd`. None of them SHALL contain `mise hook-env -s bash; set -x` inside one `$(...)`, nor `mise hook-env -s bash); set -x"` inside one `eval` string. `vw-spec-start` SHALL run `variant create` as `cd $workspace/$main && eval "$(mise hook-env -s bash)"; ai-exec variant -s $slug create ...` and SHALL say to run it with `ai-exec` defined first and with no discovery of the worktrees first (no `ls`, `git worktree`, or `git` calls to find the trees).

#### Scenario: Prefix form

- **WHEN** the three documents and the skills are searched for `hook-env -s bash`
- **THEN** each match is followed by `)"`, none is followed by `)"; set -x`, and none is followed by `; set -x)` or `); set -x"`

#### Scenario: Commands run through ai-exec

- **WHEN** `AGENTS.md` and the four `vw-spec-*` skills are read
- **THEN** each says to run commands as `ai-exec cmd args`
- **AND** `AGENTS.md` follows the prefix with the definition of `ai-exec`, which writes the command and the exit status to stderr

#### Scenario: Start runs create straight away

- **WHEN** the steps of `vw-spec-start` are read
- **THEN** the step that creates the workspace is the prefix, then `ai-exec variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start`, and says to run it without first listing directories, worktrees or branches
