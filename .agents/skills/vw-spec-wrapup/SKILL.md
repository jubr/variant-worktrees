---
name: vw-spec-wrapup
description: >
  After a green feature PR: stop the watch, sync-archive the OpenSpec change
  on the same feature branch, commit and push, merge on an explicit request,
  fast-forward main, implode clean worktree. Use for /vw-spec-wrapup
  or /vw-spec-archive.
---

# vw-spec-wrapup

Close out `$slug` after implementation CI green.
**Sync-archive** (sync delta specs into `openspec/specs/`, then move change under `openspec/changes/archive/`) lives on **same feature branch** (`$type/$slug` or current). Work only in initially mentioned worktree; ask before working elsewhere.

## Required reads (MUST)

- MUST read skill `openspec-archive-change`, follow it for artifact/task checks, delta sync prompts, archive move. Do not duplicate its prompts or sync rules.
- Sync chosen: that skill already requires inline `openspec-sync-specs` behavior — follow it; no second merge procedure. Wrapup default action: **sync-archive** (sync, then archive).
- MUST read `AGENTS.md` / `CONTRIBUTING.md` only as needed for commit/PR hygiene.

## Tools

- Not in `mise hook-env`: always `mise x -- …` for `openspec`, `task`, `bun`, other project tools.
  Applies to all commands in this file. `mise` manages env vars for child processes.
- Shell: define `ai-exec` once (`AGENTS.md`). Later commands: only `ai-exec cmd args`. Never `cd`/`eval`/redefine. No `set -x`, no `echo '---what---'`. `set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output.
- GitHub CLI should already be authenticated from `vw-spec-start`; if not, follow that skill's `gh` step.
- `variant -s $slug down` stops watches, leaves schemas and worktree. `variant -s $slug deprovision` also drops that slug's schemas. `variant -s $slug implode` deprovisions, then removes worktree. Stop watch before sync-archive so tree is quiet.
- After `main` in primary checkout contains merge, implode from that checkout. `--branch-rm=no` optional, keeps local branch. Omitted: implode removes that branch. `--force` only when user explicitly allows. No `git worktree remove` by hand, no Taskfile task for implode.

## Steps

1. **Report** `variant -s $slug chat phase wrapup` fire-n-forget, no chat output.
2. **Stop watch.** `variant -s $slug down` (or Ctrl+C on watch terminal). Leaves schemas in place. No `variant deprovision` or implode yet.
3. **Validate before sync-archive.** From feature worktree run `openspec validate --all --strict --no-interactive`. Fails: fix violations (typically task checkboxes, artifact completeness, spec format) before proceeding. Sync-archive only after strict validation passes.
4. **Tasks commit (if needed).** `openspec/changes/$slug/tasks.md` (and other leftover change-dir checkbox or artifact edits) dirty and uncommitted: commit **now**, own Conventional Commit, **before** sync-archive move. Never mix with product code. Never mix with later sync-archive commit. Nothing to commit: skip.
5. **Stay on the feature branch.** Sync-archive in current feature worktree on `$type/$slug` or current. Reuse existing feature pull request. No second branch or second pull request for archive.
6. **Sync-archive change.** Follow skill `openspec-archive-change` for `$slug`. Prefer **sync now** (inline `openspec-sync-specs`), then archive move. Target ends under `openspec/changes/archive/YYYY-MM-DD-$slug/` (date prefix rules from that skill).
7. **Sync-archive commit.** One Conventional Commit for synced main specs **and** archive move (`openspec/specs/` plus move under `openspec/changes/archive/`). Archived `tasks.md` checkbox state included via that move. No product code in this commit.
8. `[skip ci]` **on sync-archive commit — only when both true:**
   - GitHub Actions run for this pull request or branch **already running** or already **success**, and
   - This push is **sync-archive commit only** (no product or code commits in same push).
   Intent: no CI re-trigger for docs-only tip. **No** `[skip ci]` if same push also has product code. That code must still run CI.
9. **Push** to existing feature branch and pull request (`git push`). Update pull request body with sync-archive note (`gh pr edit`).
10. **Merge on explicit request only.** Run `gh pr merge` only when **all** true:
   - user **explicitly** asked to merge, and
   - product-code Actions run **success** (not skipped sync-archive tip).
   Default: no merge. Never merge failed or still-running run. Human reviewer owns merge otherwise.
11. **Fast-forward main.** Only after pull request merged. In **primary** checkout (not feature worktree): `git status`, `git log` first. Then `git fetch`, `git pull --ff-only` on `main`. No reset, checkout, clean that drops local commits or uncommitted work. Fast-forward fails or unique local commits exist: stop, ask. Never rewrite that checkout. Pull request not merged: skip this step and implode.
12. **Report** `variant -s $slug chat phase wrapup-done` fire-n-forget, no chat output.
13. **Implode.** Only after `main` in primary checkout has merge. From that checkout run `variant -s $slug implode`. Drops schemas, removes worktree, removes local branch. `--branch-rm=no` keeps branch: `variant -s $slug implode --branch-rm=no`. `variant down` keeps schemas. Implode aborts on dirty or unmerged tree: refuse, report. `variant -s $slug implode --force` only when user explicitly allows.
14. **Stop caffeinate.** Stop any leftover `caffeinate` from `vw-spec-pipeline`.

## Done when

- OpenSpec strict validation passed before sync-archive.
- Tasks checkbox commit exists when needed, separate from sync-archive commit.
- Sync-archive commit pushed to existing pull request.
- Watch stopped with `variant down`. Worktree removed with `variant -s $slug implode` only when that implode is safe.
