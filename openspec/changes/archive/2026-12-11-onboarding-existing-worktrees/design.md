## Context

`variant init --bootstrap=yes` moves a root checkout into `{root}/{main}` in `packages/variant-api/src/operations/init.ts`. `assertCanMigrate` throws when `git worktree list` shows more than the main worktree. `migrateRefusal` is that same predicate, and the onboarding dialog disables the migrate checkbox with its message. `Initialize` already calls `client.init` in-process with `bootstrap: "yes"`. The CLI prints layout lines from the result in `packages/variant-cli/src/text.ts`. The confirmation copies the keeping line in `onboarding-view.ts`.

See proposal.md for why those worktrees should move, from the command and from the editor.

## Goals / Non-Goals

**Goals:**

- One mover, in `init`. The CLI, the MCP tool, and the onboarding dialog all get the move by calling it.
- Git updates its own worktree registration. The dialog does not learn a second move.
- The checkbox, the note, and the confirmation follow the predicate and the result. Dropping the refusal is what enables the checkbox.

**Non-Goals:**

- A worktree move implemented in `variant-vscode`.
- Hand-edited `gitdir` files.
- Retargeting an editor window whose folder was a worktree that moved.
- Importing worktrees during `variant bootstrap`'s clone.

## Decisions

### Drop the extra-worktree refusal, keep the other gates

`assertCanMigrate` no longer counts worktrees. Not a toplevel, `.git` is a file, and a parent link into the directory still refuse, in that order, before any move. `{main}` already existing and an unsafe symlink stay as they are. `migrateRefusal` is still the only signal the dialog uses, so the checkbox enables itself once that sentence is gone. Alternative considered: a dialog-only override that calls `init` even when the library would refuse. That leaves the CLI refusing and makes the editor a second policy.

### Move with git, then repair after `.git` moves

Linked worktrees are the paths `git worktree list --porcelain` reports other than `{root}`, whose directory exists. A missing directory is skipped. Compare paths with `realpath`, so a `/tmp` vs `/private/tmp` spelling is not a move onto itself.

Destination is `{root}` plus the last path segment. A worktree already at that path stays, including a direct child whose name is not in the stay list (`feature` as well as `_v-feature`). Anything else is `git worktree move` to that destination while `{root}` is still the main worktree, before checkout entries are renamed. A nested worktree therefore leaves its parent directory, and that parent then follows the normal entry move.

Before any move, walk that list in porcelain order and refuse at the first problem: locked and not already at the destination, then a destination that is `{root}/{main}`, that exists and is not this worktree, or that an earlier worktree already claimed. A lock on a worktree that stays is ignored.

After `.git` is inside `{main}`, run `git worktree repair` there, then the existing symlink, Mise, trust, and init steps. Repair sits before those steps so a later init failure still leaves `git status` working. The rename loop skips a directory that is a linked worktree's destination; the stay list alone would drag `feature` into `{main}`.

Alternative considered: rename the directories and rewrite `gitdir` strings. `git worktree move` and `git worktree repair` already cover absolute and relative gitdirs, locks, and the admin files under `.git/worktrees`. A hand rewrite would miss one of those and still need a repair when the main git dir changes path.

### The result carries the moves; both UIs print it

`layout.worktrees` is `{ from, to }[]` in list order, empty when there were none. One function in `variant-api` turns that array into the `Moving worktree` and `Keeping worktree` lines. The CLI inserts those lines after the keeping line. The confirmation appends the same lines. Alternative considered: copy the templates into the extension, as the keeping line is copied today. A list of paths will drift. The extension already depends on `variant-api`, not on `variant-cli`.

The dialog note does not list paths. `migrateDialog` asks the same discovery function whether any linked worktree exists and passes a flag into the webview. The script keeps today's first sentence and, when the flag is set, adds the second. Typing `main-dir` rewrites both sentences. The flag is fixed when the dialog is built; `Initialize` reads git again, so a worktree added while the dialog is open still moves.

### The editor test uses the real client

Edge cases (lock, shared basename, nested path, missing directory, repair after a `_v-` worktree stays) live in `init.spec.ts` and the CLI spec. The dialog tests cover the enabled checkbox, the note, and confirmation text from a result. One onboarding flow test builds a real checkout and a linked worktree and presses `Initialize` through the real `client.init`, and asserts the worktree directory moved. `variant.onboardingInit` and `Bootstrap Variant Worktrees` already open that same handler, so the flow test is not repeated for the notification. A stub that only checks `bootstrap: "yes"` does not show that the editor path moves files.

## Risks / Trade-offs

- [A folder the editor had open at the old worktree path is stale after the move] → Out of scope to retarget. The confirmation names the new path. The onboarding directory itself is not renamed.
- [`git worktree move` cannot cross devices, or repair is unavailable] → The command stops with the worktree failure sentence and does not move checkout entries. Worktrees already moved stay. No automatic undo, same as a failed entry rename today.
- [Repair runs only after `.git` has moved] → A crash between the rename and repair leaves linked worktrees unable to find the git dir. The next successful repair fixes them; this change does not add a resume command.
- [The note is a snapshot] → `Initialize` does not trust the note. It discovers worktrees again.
- [Two path spellings for one directory] → `realpath` before deciding to move or to refuse.

## Migration Plan

Nothing stored is rewritten on upgrade. The move runs only when someone passes `--bootstrap=yes` or checks the box and presses `Initialize`. Rollback is reverting the change. A run that already finished stays on disk; a run that stopped midway is left as the failure rules describe, and is not rolled back by the revert.
