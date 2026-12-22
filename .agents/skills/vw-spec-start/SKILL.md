---
name: vw-spec-start
description: >
  Bootstrap a variant-worktrees OpenSpec change: kebab slug, variant create,
  propose artifacts, rename chat. Start variant watch only when the user asks.
  Use when starting a new feature/spec slice, /vw-spec-start $slug
---

# vw-spec-start

Bootstrap one OpenSpec change `$slug` (kebab-case). Slug: prefer prefix like existing `openspec/changes/archive/*`, for sortability. Planning + workspace only. Stop when propose artifacts exist. No product code here. Work only in initially mentioned worktree; ask before working elsewhere.

## Hard gate — read IN FULL before any work

Before proposing, branching, or writing tests/code, **Read** each file below **in full** (entire file via Read tool — no skim, no summary-only). Skip nothing. Re-read if session context lost content.

| Doc                   | Relative path     | Why read                                                         |
| --------------------- | ----------------- | ---------------------------------------------------------------- |
| Source-of-truth map   | `AGENTS.md`       | Where requirements, design, docs live; conflict order            |
| Contributing workflow | `CONTRIBUTING.md` | Outside-in TDD, verification commands, commits, branch/PR, no agent merge |

**Violation**: starting without those two Reads complete.

Scope unclear before proposing: MUST read skill `openspec-explore` first.

## Tools

- Not in `mise hook-env`: always `mise x -- …` for `openspec`, `task`, `bun`, other project tools.
  Applies to all commands in this file. `mise` manages env vars for child processes.
- Shell: define `ai-exec` once (`AGENTS.md`). Later commands: only `ai-exec cmd args`. Never `cd`/`eval`/redefine. No `set -x`, no `echo '---what---'`. `set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output.
- `variant create` options:
  - `--from={branch}` only when caller names a start
  - `--pull-ff` fast-forwards that start branch before new variant branch is created
  - `--mise-install=bg|sync|no`
  - `--chat-phase=start` reports phase `start`

## Steps

1. **Resolve** `$slug`**.** User gives kebab name, or derive from request. Announce: `Using change: $slug` (override: re-run with another slug). Use kebab name literally, no date prefix.
2. **Variant Worktree.** Run as written, from `$main=variant-worktrees` tree, `ai-exec` defined first in same shell, no discovery first (no `ls`, `git worktree`, `git` calls to find trees):

   `cd $workspace/$main && eval "$(mise hook-env -s bash)"; ai-exec variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start`

     Output names `worktree:` and `maintree:`. Continue in `worktree:` path.
3. **GitHub CLI.** Ensure `gh` authenticated before later PR/pipeline work: `gh auth status`. Never commit tokens.
4. **Watch, only when asked.** User explicitly asks for watch: run `variant watch --detach`. Report each watch URL in chat.
5. **Read openspec-propose skill.** Read in FULL `.agents/skills/openspec-propose/SKILL.md` change creation protocol.
6. **Propose.** Follow skill `openspec-propose` with change name `$slug`. Wait for explicit apply/iterate request before coding.
7. **Commit.** One Conventional Commit with only `openspec/changes/$slug/` (proposal, design, delta specs, `tasks.md` as planned). No product code. First OpenSpec commit. Wrapup later commits leftover `tasks.md` checkboxes if needed, then separate **sync-archive** commit on **same** feature branch.

Chat report has markdown links opening [proposal.md](http://proposal.md) & friends in editor, correct worktree.

## Done when

- Propose artifacts exist and are committed.
- Lastly `variant -s $slug chat phase start-done` fire-n-forget, no chat output.

## Hand-off

Next: skill `vw-spec-iterate`. Pipeline/PR: skill `vw-spec-pipeline`. Sync-archive and cleanup: skill `vw-spec-wrapup`, same feature branch.
