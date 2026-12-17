---
name: vw-spec-start
description: >
  Bootstrap a variant-worktrees OpenSpec change: kebab slug, variant create,
  propose artifacts, rename chat. Start variant watch only when the user asks.
  Use when starting a new feature/spec slice, /vw-spec-start $slug
---

# vw-spec-start

Bootstrap one OpenSpec change `$slug` (kebab-case). For slugs, prefer a prefix similar to existing `openspec/changes/archive/*` for sortability. Planning + workspace only. Stop when propose artifacts exist. Do not implement product code here. Work only in the initially mentioned worktree, ask before doing work somewhere else.

## Hard gate — read IN FULL before any work

Before proposing, branching, or writing tests/code, **Read** each file below **in full** (entire file via the Read tool — no skim, no summary-only). Skip nothing. Re-read if session context lost the content.

| Doc                   | Relative path     | Why read                                                                  |
| --------------------- | ----------------- | ------------------------------------------------------------------------- |
| Source-of-truth map   | `AGENTS.md`       | Where requirements, design, and docs live; conflict order                 |
| Contributing workflow | `CONTRIBUTING.md` | Outside-in TDD, verification commands, commits, branch/PR, no agent merge |

**Violation**: starting without those two Reads complete.

If scope is unclear before proposing, MUST read skill `openspec-explore` first.

## Tools

- If not in `mise hook-env`: Always `mise x -- …` for `openspec`, `task`, `bun`, and other project tools.
This applies to all command invocations in this file. Also note `mise` manages env vars for child processes.
- Run commands in subshell `( set -x; cmd1; cmd2 )`, no need for `echo '---what---'`.
- `variant create` options:
  - `--from={branch}` only when the caller names a start
  - `--pull-ff` fast-forwards that start branch before new variant branch is created
  - `--mise-install=bg|sync|no`
  - `--chat-phase=start` reports the phase `start`

## Steps

1. **Resolve** `$slug`**.** User supplies kebab name, or derive from the request. Announce: `Using change: $slug` (override: re-run with another slug). Use kebab name literally, do not prepend date.
2. **Variant Worktree.** Run this as written, from `$main=variant-worktrees` tree, no discovery first (no `ls`, `git worktree`, or `git` calls to find the trees):

   `cd $workspace/$main && eval "$(mise hook-env -s bash)"; ( set -x; variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start )`

     The output names `worktree:` and `maintree:`. Continue in the `worktree:` path.
3. **GitHub CLI.** Ensure `gh` is authenticated before later PR/pipeline work: `gh auth status`. Do not commit tokens.
4. **Watch, only when asked.** When the user explicitly asks for a watch, run `variant watch --detach`. Report each watch URL in the chat.
5. **Read openspec-propose skill.** Read in FULL `.agents/skills/openspec-propose/SKILL.md` change creation protocol.
6. **Propose.** Follow skill `openspec-propose` with change name `$slug`. Wait for an explicit apply/iterate request before coding.
7. **Commit the change.** One Conventional Commit containing only `openspec/changes/$slug/` (proposal, design, delta specs, `tasks.md` as planned). No product code. This is first OpenSpec commit. Wrapup later commits leftover `tasks.md` checkboxes if needed, then separate **sync-archive** commit on **same** feature branch.

Report in chat contains markdown links that open  [proposal.md](http://proposal.md) & friends in editor in the correct worktree.

## Done when

- The propose artifacts exist and are committed.
- Lastly `variant -s $slug chat phase start-done` fire-n-forget, no chat output.

## Hand-off

Next: skill `vw-spec-iterate`. Pipeline/PR is skill `vw-spec-pipeline`. Sync-archive and cleanup are skill `vw-spec-wrapup` on this same feature branch.
