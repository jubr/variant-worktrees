## Why

The shell prefix agents run starts with `set -x` for the whole shell, so every later command in the series traces, including ones that need no trace, and the trace does not show the exit status. A shell function `ai-exec` echoes only the commands that matter, with their exit status, on stderr. The agent docs and skills are also verbose: every session pays their tokens, and several skill texts repeat the same hints in different words. `vw-spec-pipeline` has no hand-off to `vw-spec-wrapup`.

## What Changes

- The shell prefix agents run is `cd <dir> && eval "$(mise hook-env -s bash)"` without `set -x`.
- `AGENTS.md` gives the prefix followed by the definition of `ai-exec`. Agents run it once per shell series, run each command as `ai-exec cmd args` (no `set -x`, no `echo '---what---'`), and run a command in another directory as `mise -C <dir> x -- cmd`.
- `AGENTS.md` is the one place with that text, listed as bullets; `CONTRIBUTING.md` no longer repeats it.
- `vw-spec-start` runs `variant create` through `ai-exec`, lists the `variant create` options in the `Tools` section, names `$main=variant-worktrees` as the tree to start from, and requires two Reads (`AGENTS.md`, `CONTRIBUTING.md`).
- `vw-spec-iterate` lists its phases as bullets under `Phases`, `Loop` follows.
- `vw-spec-pipeline` gains a `Hand-off` section: next is `vw-spec-wrapup`, optionally with `merge`.
- `vw-spec-iterate`, `vw-spec-pipeline`, `vw-spec-wrapup` and `vw-spec-start` each get the `ai-exec` bullet in `Tools`.
- `vw-spec-wrapup` implodes a clean worktree (description wording).
- `AGENTS.md`, `CONTRIBUTING.md` and the four `vw-spec-*` skills are rewritten tersely (caveman style), with code, commands and tables unchanged. `result.md` tabulates the token savings per file.
- `scripts/spec-skills.spec.ts` finds skill steps by their command or keyword, not by bold step titles.

Non-goals: no change to `variant` commands, no product code.

## Capabilities

### New Capabilities

### Modified Capabilities

- `meta/spec-skills`: the shell prefix is `cd <dir> && eval "$(mise hook-env -s bash)"` and commands run through `ai-exec`.

## Impact

`AGENTS.md`, `CONTRIBUTING.md`, `.agents/skills/vw-spec-{start,iterate,pipeline,wrapup}/SKILL.md`, `scripts/spec-skills.spec.ts` (text tests), `CHANGELOG.md`.
