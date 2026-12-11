## Why

Onboarding can turn the open folder into the workspace root with `variant init --bootstrap=yes`, but that command refuses as soon as the checkout has another git worktree. A repo that already has worktrees cannot take the layout, and those worktrees are left outside it. The same gap is in the editor: the onboarding dialog disables migration whenever another worktree exists, so **Variant: Initialize in this Repo** and **Bootstrap Variant Worktrees** cannot move those worktrees with the folder.

## What Changes

- `variant init --bootstrap=yes` no longer refuses because other git worktrees exist. Each linked worktree whose directory exists ends as a direct child of the folder that stays, beside `{main}`, keeping its own directory name. A worktree that is already that child stays put. After the checkout moves, `git` in `{main}` and in each of those worktrees still agrees on the worktree list.
- A destination that is `{main}`, that already exists, or that two worktrees would share, and a locked worktree that would have to change path, refuses before anything is created or moved. The refusals for "not a git checkout" and "already the main checkout" stay.
- The VS Code onboarding dialog performs that same migration. `Initialize` with the migrate checkbox checked runs `init` in-process with `bootstrap` `yes`, whether the dialog was opened by **Variant: Initialize in this Repo** or by the notification button **Bootstrap Variant Worktrees**. The linked worktrees land beside `{main}`. The checkbox stays enabled when other worktrees exist. The note and the confirmation name the move. The dialog does not grow a separate worktree option, and the extension does not move worktrees by its own path.
- The Commands page, the Workspace page, the MCP server page, both READMEs, and the changelog describe the move.

Not in this change:

- `variant bootstrap`. It still clones a URL into a new root and does not import worktrees from anywhere else.
- Renaming a worktree so its name starts with the variant prefix.
- Updating an editor workspace file, or reopening a folder the editor had open at a path that moved.
- Unlocking a locked worktree, pruning a worktree whose directory is gone, or moving a worktree onto a different filesystem when `git worktree move` cannot.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-api/init`: `--bootstrap=yes` relocates existing linked git worktrees to direct children of the workspace root and keeps them usable after `.git` moves into `{main}`. The "no other worktrees" refusal is removed.
- `variant-vscode/onboarding`: `Initialize` in the editor migrates existing linked worktrees with the workspace layout, from the command and from the notification. The checkbox stays enabled, the note describes the move, and the confirmation names each worktree.
- `docs/site`: the Commands, Workspace, and MCP server pages say that linked worktrees move next to `{main}` and keep their names.

## Impact

- `packages/variant-api`: the init migration, `layout.worktrees` on the result, and the init tests. The editor socket still does not run `init`.
- `packages/variant-cli`: text and JSON output list each worktree.
- `packages/variant-vscode`: the onboarding dialog, its confirmation, and their tests, including `Initialize` moving a linked worktree. The extension still calls `init` in-process.
- `docs/guide/commands.md`, `docs/guide/workspace.md`, `docs/vscode/mcp.md`, `README.md`, `packages/variant-vscode/README.md`, `CHANGELOG.md`, and the docs-site test that reads those pages.
