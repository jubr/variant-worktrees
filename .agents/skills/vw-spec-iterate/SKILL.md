---
name: vw-spec-iterate
description: >
  Implement an OpenSpec change with TDD until local lint/build/tests pass.
  Create logical Conventional Commits while implementing. Use during
  feature development, /vw-spec-iterate, or after /vw-spec-start.
---

# vw-spec-iterate

Implement `$slug` in feature worktree until local quality gates pass. No push/PR here. Work only in initially mentioned worktree; ask before working elsewhere.

## Hard gate — read IN FULL before implementation

Before writing tests or editing production code, **Read** each file below **in full** (entire file via Read tool — no skim, no summary-only). Skip nothing. Re-read if session context lost content.

| Doc                     | Relative path                                   | Why read                                                                  |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| Source-of-truth map     | `AGENTS.md`                                     | Where requirements, design, docs live; conflict order                     |
| Contributing workflow   | `CONTRIBUTING.md`                               | Outside-in TDD, verification commands, commits, branch/PR, no agent merge |
| Active change artifacts | `openspec/changes/$slug/`                       | proposal, specs, design, tasks for this slice                             |
| Apply-change skill      | `.agents/skills/openspec-apply-change/SKILL.md` | Task-driven implementation loop — do not restate                          |
| TDD skill               | `.agents/skills/tdd/SKILL.md`                   | Red-green-refactor for every testable behavior change                     |

**Violation**: starting implementation without those Reads complete.

### Size check — run before the Reads, again before `Done`

Hard gate reads `openspec/changes/$slug/` in full: size = token cost every session. Measure first (excludes `archive/`):

```bash
find openspec/changes/$slug -type f -exec wc -c {} + | sort -n | tail -n 6
```

Tokens ≈ bytes / 4. Thresholds on `total` line:

| Total bytes | ≈ Tokens | Action                                                                                                          |
| ----------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| < 60 000    | < 15k    | OK. Silent.                                                                                                     |
| 60 000+     | 15k+     | **WARN** in chat: `⚠ openspec/changes/$slug is ~Nk tokens (X KB). Expensive to read in full.` List 3 biggest files. |
| 120 000+    | 30k+     | **STRONG WARN**: same message, and propose to split change or trim/merge bloated spec files before continuing. |

On warn: still do full Reads (gate not waived), but tell user, suggest cheapest fix (split slice into smaller changes, archive finished tasks, dedupe spec/design prose). Never silently trim artifacts — scope changes go through OpenSpec propose/amend.

**Conflict resolution:** behavioral evidence conflicts: observable runtime/deployed contracts → automated tests → application code → historical prose.

**Scope changes:** Expand scope only via OpenSpec artifacts (propose/amend). Never silently widen change.

## Tools

- Not in `mise hook-env`: always `mise x -- …` for `openspec`, `task`, `bun`, other project tools.
  Applies to all commands in this file. `mise` manages env vars for child processes.
- Shell: define `ai-exec` once (`AGENTS.md`). Later commands: only `ai-exec cmd args`. Never `cd`/`eval`/redefine. No `set -x`, no `echo '---what---'`. `set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output.
- `variant -s $slug watch` may be required for UI or tests. `variant -s $slug down` stops watches, leaves schemas and worktree. `variant -s $slug deprovision` also drops that slug's schemas.

## Phases
- **Orient** (AGENTS.md / change artifacts) →
- **Implement** (skills `tdd` / `openspec-apply-change`) →
- **Verify** (`task check:changed` or focused `task test` / `task lint`) →
- **Finish** (`task check:full`, tasks.md checkboxes)

## Loop

1. Announce `Using change: $slug` (infer from branch/`openspec/changes/` if omitted).
2. Report `variant -s $slug chat phase iterate` fire-n-forget, no chat output.
3. `openspec/changes/$slug` uncommitted: commit now.
4. Follow `openspec-apply-change`:
   - pick next incomplete tasks
   - announce in chat, dense oneliner `Picking up task **1.2 Add the schema and export it**`, list-form if multiple
   - edit `tasks.md`: mark task in progress `[~] 1.2 Add the schema and export it` (working tree only)
   - implement with `tdd`
   - mark tasks done when verified (still working tree only)
   - commit that logical unit as **code/tests only** (see below)
5. Prefer focused `task test` / `task lint` / `task build` while iterating; widen with `task check:changed` (hk scopes to git-changed files). See `Taskfile.yaml`.
6. Before handoff, report, push: from repo root `task check:full`. Fix failures in-tree, re-run until green. While fixing, prefer `task check:changed` or the specific `task` that failed.
7. Before each commit: from repo root `task format:write`.
8. **Commit while implementing.** Create logical Conventional Commits as work lands — do not wait for user to ask, do not leave whole slice uncommitted for `vw-spec-pipeline`.
   - One commit per coherent unit (typically completed `tasks.md` task-group if large enough, or single task, or tightly related group that cannot stand alone).
   - **Never mix OpenSpec artifacts with product code.** Do not stage `openspec/changes/` or `openspec/specs/`. Checkbox edits stay dirty until `vw-spec-wrapup`. Stage explicit paths; never `git add -A` / `git add .`.
   - Format: `type(scope): summary` per `CONTRIBUTING.md`. Focused; no secrets; never `--no-verify`.
9. **Bleed when asked.** User says `bleed`: run `task bleed:all` in this worktree. Do not mention in tasks. See [specs/meta/dev-bleeds](../../../openspec/specs/meta/dev-bleeds/spec.md).

## Done when

- OpenSpec tasks for intended slice checked off in working tree (or user accepts remaining work).
- Feature work committed in logical Conventional Commits on feature branch — **code/tests only**.
- `task format:write` ran and `task check:full` succeeds locally.
- Run `openspec validate --all --strict`, fix anomalies.
- Re-run **Size check**; report final size (and growth since start) in hand-off.
- After all possible tasks complete: commit leftover `openspec/changes/$slug` artifact edits other than checkbox state. No sync-archive here. Checkbox edits stay dirty until `vw-spec-wrapup`.
- Lastly `variant -s $slug chat phase iterate-done` fire-n-forget, no chat output.

## Hand-off

Next: skill `vw-spec-pipeline`. Sync-archive: skill `vw-spec-wrapup`.
