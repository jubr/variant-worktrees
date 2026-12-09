## Context

`variant bootstrap` already builds the workspace layout from a git URL: a new `{root}` (default the abbreviation), a clone at `{root}/{main}`, the default symlinks, `{root}/mise.local.toml`, optional `mise trust --all`, then `init` inside the clone. The helpers live in `packages/variant-api/src/operations/bootstrap.ts` (`checkoutName`, `linkNames`, `writeMiseLocal`, `trustClone`). `variant init` only writes `variants.yaml`, the gitignore line, and the Mise CLI entry in the directory it is given. The onboarding dialog is `packages/variant-vscode/src/onboarding-html.ts` and runs `init` in-process.

See proposal.md for why an already-open checkout needs a different root.

## Goals / Non-Goals

**Goals:**

- Add `--bootstrap=yes|no` to `init` so the directory the editor has open becomes `{root}` and the checkout moves to `{root}/{main}`.
- Reuse the bootstrap symlink, `mise.local.toml`, trust, and temporary-directory behavior instead of a second copy of those rules.
- Surface the same choice as the first onboarding checkbox, with `workspace` opening the published Workspace guide.

**Non-Goals:**

- A new root folder named by the abbreviation. That remains `variant bootstrap`.
- Dialog fields for `--symlinks` or `--mise-trust`.
- Rolling a partial move back.
- Teaching the editor to retarget tabs that pointed at files in the old root.

## Decisions

### The open directory is `{root}`

`--bootstrap=yes` uses the directory `init` already acts on (`-C`, the working directory, or the onboarding directory). It creates `{main}` inside it and renames every other entry into that child. It does not `rename` the directory itself, so the editor's workspace path stays. Alternative considered: call `bootstrap`'s "create `{abbr}/` then clone" path and delete the old checkout. That changes the path VS Code and Cursor have open, which is the constraint this change exists to keep.

### `{main}` comes from `origin`, then the basename

`git remote get-url origin` with no fetch, then `checkoutName`. No `origin`, or a URL `checkoutName` cannot name, falls back to `basename` of the directory. No `--main-dir` on `init`: the checkbox has no room for it, and a wrong name is fixed by renaming the child after a refused run (the command refuses when that child already exists). Alternative considered: also accept `--main-dir`. Left off so the CLI and the checkbox stay the same operation.

### Reuse the bootstrap steps after the move

After the renames, call the existing link, Mise-file, trust, and warn helpers with this directory as `{root}` and the child as `{main}`. `POSTGRES_DB` and `init`'s `abbr` both use `abbreviate` of `{main}` so the written `variants.yaml` matches the file. Pass `file: false` when `{main}` already has `variants.yaml` and `force` is not set, the same branch `bootstrap` uses so `init` does not refuse a repository that was already initialized in place.

`mise.local.toml` is the one entry that does not move. The next step writes that path at `{root}`; moving it first would hide a real credential file inside the checkout and replace it with placeholders. An existing file stays and is reported `exists`.

`--symlinks` and `--mise-trust` are the bootstrap arguments, copied onto the `init` command definition. They are refused unless `--bootstrap=yes`, so a plain `variant init --mise-trust=yes` does not start trusting a checkout that was not migrated. Both stay `yes|no` choices. The init step flags stay booleans.

### One predicate for the CLI and the checkbox

A directory is a simple root checkout when it is the git toplevel, `.git` is a directory, `git worktree list` has no other worktree, and the parent has none of the default symlink names pointing into it. `init` and the dialog use that predicate and the same four sentences (not a checkout, other worktrees, already the main checkout, `{main}` exists), first match wins. The dialog computes this when it opens and does not write. The checkbox is disabled when the predicate fails or `{main}` exists; `Initialize` then omits `bootstrap`. Checked, it sends `bootstrap: "yes"` and omits `symlinks` and `miseTrust`.

The link is an anchor whose href is `https://jubr.github.io/variant-worktrees/guide/workspace`. The click posts that URL to the extension host, which opens it with the editor's external opener. The webview does not navigate, so the content security policy gains no new origin.

### Result and text

`InitResult.directory` becomes `{main}` when the steps ran there. `layout` is present only for `--bootstrap=yes` and holds `root`, `main`, `symlinks`, `miseLocal`, and `miseTrust` in the shapes `bootstrap` already returns. Text rendering prints `Keeping <root> and moving the checkout into <main>` and then the existing bootstrap progress lines for links, the Mise file, and trust, then the current init lines with paths relative to `{root}`. The editor confirmation includes the same keeping line.

A failed `rename` stops, names the entry, and leaves earlier renames in place. There is no undo: putting files back after a partial failure can fail the same way and hide which entry broke.

## Risks / Trade-offs

- [Partial move leaves the checkout split between `{root}` and `{main}`] → Preconditions run before the first `rename`. The error names the entry that failed. The spec does not restore the previous tree.
- [Running `--bootstrap=yes` again inside `{main}` nests the checkout when no default symlink was created] → A parent symlink among the default names refuses. A repository that had none of those names has no such guard. The command still refuses when `{main}` already exists, which stops a second run only when the derived name collides.
- [A tracked `mise.local.toml` left at `{root}` shows as deleted inside `{main}`] → The file belongs at the root and holds credentials. The deletion is visible in `git status`.
- [Editor tabs and search still point at the old paths] → The workspace folder path is unchanged; files inside it moved. Retargeting tabs is out of scope.
- [An index lock or a busy file makes `rename` fail mid-loop] → Same as the partial-move risk. Documented by the failure scenario, not papered over.

## Migration Plan

The flag defaults to `no`. Existing `variant init` and the unchecked checkbox behave as they do now. No stored state changes until someone opts in. Rollback of a finished migration is manual: move the entries back out of `{main}` and remove the symlinks and, if it was created by this command, `mise.local.toml`. A failed command is not automatically rolled back. Docs, both READMEs, and `CHANGELOG.md` ship in the same change as the flag.
