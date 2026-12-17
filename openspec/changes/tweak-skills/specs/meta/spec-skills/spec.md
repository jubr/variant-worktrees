## MODIFIED Requirements

### Requirement: Skills and contributor docs give the shell prefix that traces

Where `AGENTS.md`, `CONTRIBUTING.md` and the skills under `.agents/skills/` give the shell prefix an agent runs at the start of a series of commands, it SHALL be `cd <dir> && eval "$(mise hook-env -s bash)"`, with no `set -x` in it. They SHALL tell the agent to run commands in a subshell `( set -x; cmd1; cmd2 )`, so the trace covers only those commands, and to run a single command as `mise x -- cmd`. None of them SHALL contain `mise hook-env -s bash; set -x` inside one `$(...)`, nor `mise hook-env -s bash); set -x"` inside one `eval` string. `vw-spec-start` SHALL run `variant create` as `cd $workspace/$main && eval "$(mise hook-env -s bash)"; ( set -x; variant -s $slug create ... )` and SHALL say to run it with no discovery of the worktrees first (no `ls`, `git worktree`, or `git` calls to find the trees).

#### Scenario: Prefix form

- **WHEN** the three documents and the skills are searched for `hook-env -s bash`
- **THEN** each match is followed by `)"`, none is followed by `)"; set -x`, and none is followed by `; set -x)` or `); set -x"`

#### Scenario: Commands trace in a subshell

- **WHEN** `AGENTS.md` and the four `vw-spec-*` skills are read
- **THEN** each contains the subshell form `( set -x; cmd1; cmd2 )`

#### Scenario: Start runs create straight away

- **WHEN** the steps of `vw-spec-start` are read
- **THEN** the step that creates the workspace is the prefix, then the subshell with `variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start`, and says to run it without first listing directories, worktrees or branches
