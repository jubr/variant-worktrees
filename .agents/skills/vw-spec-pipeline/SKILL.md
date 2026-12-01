---
name: vw-spec-pipeline
description: >
  Push the feature branch, open or update a GitHub PR with gh, and loop on
  Actions until success. Use after local `task check:full` is green, /vw-spec-pipeline.
---

# vw-spec-pipeline

Ship `$slug` through GitHub Actions. Assume local `task check:full` already passed (`vw-spec-iterate`). Assume `gh auth status` succeeded in `vw-spec-start`. Work only in the initially mentioned worktree, ask before doing work somewhere else.

## Required reads (MUST)

- MUST read `CONTRIBUTING.md` Verification if CI fails on a gate you did not run locally (skip if already in chat history).
- MUST read skill `vw-spec-iterate` when a pipeline failure needs a code/test fix, then return here.
- Do not restate OpenSpec propose/apply/archive flows; this skill is push + PR + CI only.
- Do not restate `gh` auth; if `gh` fails auth, follow the GitHub CLI step in skill `vw-spec-start`, then continue.

## Tools

- If not in `mise hook-env`: Always `mise x -- …` for `openspec`, `task`, `bun`, and other project tools.
  This applies to all command invocations in this file. Also note `mise` manages env vars for child processes.
- `variant watch -s $slug` may be required for a live stack. `variant down -s $slug` stops the watches and leaves schemas. `variant deprovision -s $slug` also drops that slug's schemas. Do not deprovision or implode in this skill.
- Git: commit only when the user asked or when fixing CI requires a new commit; never `--no-verify` unless explicitly requested. Stop and ask when non-trivial uncommitted work is present. Product-code pushes must not use `[skip ci]`.

## Caffeinate

Start `caffeinate -disu` in the background for the whole pipeline loop so the host does not sleep mid-wait.
One short note in chat (opt-out): running under `caffeinate -disu` — say **stop caffeinate** to kill it.
Stop caffeinate when the pipeline is SUCCESS (or the user aborts). If wrapup follows immediately, leave caffeinate running until wrapup finishes.

## Loop

1. Report the phase: `variant chat phase pipeline -s $slug`. It records the phase of the variant and finds this chat itself: pass no chat id. If the command fails (an older `variant` has no `chat phase`), continue and mention it in chat.
2. Ensure branch `feat/$slug` (or current feature branch) is pushed: `git push -u origin HEAD` as needed.
3. Open PR if missing: `gh pr create --base main --title '…' --body '…'` with summary + test plan. If a PR already exists for the branch, reuse it (`gh pr view --json url`). Note the PR URL in chat asap.
4. Find the Actions run for the tip commit (`gh run list --branch <branch>`). Prefer `gh run watch <id>`.
5. On **failure**: pull job logs (`gh run view <id> --log-failed`), fix root cause (follow `vw-spec-iterate` / `tdd`), commit, push, wait again. Do not put `[skip ci]` on a product-code push.
6. While a run is in progress, if the pull request is not mergeable, merge `origin/main` into the branch, fix conflicts, commit, and push. Do not use `[skip ci]` on that push. Then wait on the new run. Bringing `main` in is not `gh pr merge`.
7. Repeat until overall result is **success** (lint, build, test, and other default gates green).
8. Report done: only when that result is success, run `variant chat phase pipeline-done -s $slug`. If the command fails (an older `variant` has no `chat phase`), continue and mention it in chat.
9. Report the pull request URL and the green run number. Do not `gh pr merge` here and do not `variant implode` here. Hand off to `vw-spec-wrapup` for sync-archive, then merge and implode.

## Notes

- Default workflows run on push to a branch other than `main`. A pull request shows that push run. Treat the CI workflow as the gate.
- Keep the pull request description updated if scope shifted during CI fixes.
- Sync-archive `[skip ci]`, `gh pr merge`, and `variant implode` belong to `vw-spec-wrapup`, not this skill.
