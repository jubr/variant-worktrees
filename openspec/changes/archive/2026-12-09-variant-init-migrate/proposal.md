## Why

A git checkout that is already the editor workspace sits at that folder's root. Variant Worktrees wants the folder to stay put, because that path is the open workspace, and wants the checkout one level down, with the shared symlinks and `mise.local.toml` beside it. `variant bootstrap` builds that layout only by cloning a URL into a new root folder. Nothing moves a checkout that is already open.

## What Changes

- `variant init` gains `--bootstrap=yes|no` (default `no`). With `yes`, the directory it acts on (`-C`, otherwise the working directory) becomes the workspace root and is not renamed or removed. The command creates `{main}` inside it and moves every other entry into `{main}`, including every name that starts with `.`: `.git`, `.gitignore`, and the rest. A move that skips dotfiles does not count. It leaves `mise.local.toml`, `.specstory`, `_ref`, `_reference`, and every name that starts with `_v-` at that folder. `{main}` is the last path segment of the `origin` URL, by the same rule as `variant bootstrap`, or the directory's basename when there is no `origin`.
- That step then creates the symlinks of `--symlinks` and writes `mise.local.toml`, both as `variant bootstrap` does, and honors `--mise-trust` (`yes|no`, default `no`) and `--main-dir` the same way. The existing init steps then run in `{main}`.
- The onboarding dialog keeps migration opt-in: an unchecked checkbox above the `variants.yaml` checkbox, labelled `Migrate to workspace layout.`, with the word `workspace` linking to `https://jubr.github.io/variant-worktrees/guide/workspace`. Checking it shows an indented block of rows in the same shape as the Prefix row: a `Symlinks` csv prefilled with the default symlink names that exist in the checkout, a `main-dir` input prefilled with the derived name, and `Mise` radios with `don't trust` selected and `trust` unselected. The checkbox order under that is `variants.yaml`, then `Add variant-cli to mise.toml`, then `.gitignore`.
- The Commands page, the Workspace page, the READMEs, and the changelog describe the flag.

Not in this change:

- Changing `variant bootstrap`. It still clones a URL into a new root folder.
- Renaming or deleting the directory the editor has open.
- Installing Mise tools. `mise trust` runs only when `trust` is chosen. The CLI and the onboarding radios both default to not trusting.
- Moving a linked worktree, or a checkout that already has other worktrees.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-api/init`: `--bootstrap=yes` moves a root git checkout into `{main}` inside the same directory, including every dotfile (`.git`, `.gitignore`, and the rest), then links, writes `mise.local.toml`, optionally trusts Mise, and runs the existing init steps in `{main}`. `--symlinks`, `--main-dir`, and `--mise-trust` match `variant bootstrap`.
- `variant-vscode/onboarding`: migration is an unchecked first checkbox. Checking it shows indented `Symlinks`, `main-dir`, and `Mise` trust radios. `Add variant-cli to mise.toml` sits above the `.gitignore` checkbox.
- `docs/site`: the `variant init` section explains `--bootstrap` and links to the Workspace page.

## Impact

- `packages/variant-api`: the init operation, its command arguments, the CLI and MCP surfaces, and their tests. The editor socket still does not run `init`.
- `packages/variant-cli`: text output names each bootstrap step.
- `packages/variant-vscode`: the onboarding dialog and its tests. The extension calls `init` in-process.
- `docs/guide/commands.md`, `docs/guide/workspace.md`, the repository README, the extension README, `CHANGELOG.md`, and `scripts/docs-site.spec.ts`.
