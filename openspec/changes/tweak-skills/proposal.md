## Why

The shell prefix agents run starts with `set -x` for the whole shell, so every later command in the series traces, including ones that need no trace. A subshell `( set -x; cmd1; cmd2 )` traces only the commands that matter and the trace dies with it. Several skill texts also repeat the same hints in different words, and `vw-spec-pipeline` has no hand-off to `vw-spec-wrapup`.

## What Changes

- The shell prefix agents run is `cd <dir> && eval "$(mise hook-env -s bash)"` without `set -x`.
- Agents run commands in a subshell `( set -x; cmd1; cmd2 )`, with no `echo '---what---'`, and run a single command as `mise x -- cmd`.
- `AGENTS.md` and `CONTRIBUTING.md` carry that text; `AGENTS.md` lists the command-execution rules as bullets.
- `vw-spec-start` runs `variant create` inside the subshell, lists the `variant create` options in the `Tools` section, names `$main=variant-worktrees` as the tree to start from, and requires two Reads (`AGENTS.md`, `CONTRIBUTING.md`).
- `vw-spec-iterate` lists its phases as bullets under `Phases`, `Loop` follows.
- `vw-spec-pipeline` gains a `Hand-off` section: next is `vw-spec-wrapup`, optionally with `merge`.
- `vw-spec-iterate`, `vw-spec-pipeline`, `vw-spec-wrapup` and `vw-spec-start` each get the subshell bullet in `Tools`.
- `vw-spec-wrapup` implodes a clean worktree (description wording).

Non-goals: no change to `variant` commands, no product code.

## Capabilities

### New Capabilities

### Modified Capabilities

- `meta/spec-skills`: the shell prefix is `cd <dir> && eval "$(mise hook-env -s bash)"` and commands run in a `set -x` subshell.

## Impact

`AGENTS.md`, `CONTRIBUTING.md`, `.agents/skills/vw-spec-{start,iterate,pipeline,wrapup}/SKILL.md`, `scripts/spec-skills.spec.ts` (text test of the prefix), `CHANGELOG.md`.
