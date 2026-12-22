---
name: vw-spec-pipeline
description: >
  Push the feature branch, open or update a GitHub PR with gh, and loop on
  Actions until success. Use after local `task check:full` is green, /vw-spec-pipeline.
---

# vw-spec-pipeline

Ship `$slug` through GitHub Actions. Assume local `task check:full` passed (`vw-spec-iterate`). Assume `gh auth status` succeeded in `vw-spec-start`. Work only in initially mentioned worktree; ask before working elsewhere.

## Required reads (MUST)

- MUST read `CONTRIBUTING.md` Verification if CI fails on gate not run locally (skip if already in chat history).
- MUST read skill `vw-spec-iterate` when pipeline failure needs code/test fix, then return here.
- Do not restate OpenSpec propose/apply/archive flows; this skill is push + PR + CI only.
- Do not restate `gh` auth; `gh` fails auth: follow GitHub CLI step in skill `vw-spec-start`, then continue.

## Tools

- Not in `mise hook-env`: always `mise x -- …` for `openspec`, `task`, `bun`, other project tools.
  Applies to all commands in this file. `mise` manages env vars for child processes.
- Shell: define `ai-exec` once (`AGENTS.md`). Later commands: only `ai-exec cmd args`. Never `cd`/`eval`/redefine. No `set -x`, no `echo '---what---'`. `set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output.
- `variant -s $slug watch` may be required for live stack. `variant -s $slug down` stops watches, leaves schemas. `variant -s $slug deprovision` also drops that slug's schemas. No deprovision or implode in this skill.
- Git: commit only when user asked or when fixing CI needs new commit; never `--no-verify` unless explicitly requested. Non-trivial uncommitted work present: stop and ask. Product-code pushes never use `[skip ci]`.

## Caffeinate

Start `caffeinate -disu` in background for whole pipeline loop so host does not sleep mid-wait.
One short chat note (opt-out): running under `caffeinate -disu` — say **stop caffeinate** to kill it.
Stop caffeinate when pipeline SUCCESS (or user aborts). Wrapup follows immediately: leave caffeinate running until wrapup finishes.

## Loop

1. Report `variant -s $slug chat phase pipeline` fire-n-forget, no chat output.
2. Ensure branch `feat/$slug` (or current feature branch) pushed: `git push -u origin HEAD` as needed.
3. PR missing: `gh pr create --base main --title '…' --body '…'` with summary + test plan. PR exists for branch: reuse (`gh pr view --json url`). Note PR URL in chat asap.
4. Find Actions run for tip commit (`gh run list --branch <branch>`). Prefer `gh run watch <id>`.
5. On **failure**: pull job logs (`gh run view <id> --log-failed`), fix root cause (follow `vw-spec-iterate` / `tdd`), commit, push, wait again. No `[skip ci]` on product-code push.
6. Run in progress and pull request not mergeable: merge `origin/main` into branch, fix conflicts, commit, push. No `[skip ci]` on that push. Then wait on new run. Bringing `main` in is not `gh pr merge`.
7. Repeat until overall result **success** (lint, build, test, other default gates green).
8. Report pull request URL and green run number. No `gh pr merge` here, no `variant implode` here. Hand off to `vw-spec-wrapup` for sync-archive, then merge and implode.

## Done when

- Overall result **success**.
- Lastly `variant -s $slug chat phase pipeline-done` fire-n-forget, no chat output.

## Notes

- Default workflows run on push to branch other than `main`. Pull request shows that push run. CI workflow is the gate.
- Keep pull request description updated if scope shifted during CI fixes.
- Sync-archive `[skip ci]`, `gh pr merge`, `variant implode` belong to `vw-spec-wrapup`, not this skill.

## Hand-off

Next: skill `vw-spec-wrapup`, optionally add `merge`.
