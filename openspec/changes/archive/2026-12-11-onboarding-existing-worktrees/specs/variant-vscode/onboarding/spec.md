## MODIFIED Requirements

### Requirement: Migrate to workspace layout checkbox

The first checkbox of the initialization dialog SHALL be labelled `Migrate to workspace layout.` The word `workspace`
SHALL be a link to `https://jubr.github.io/variant-worktrees/guide/workspace`. Activating that link SHALL open the URL
outside the webview and SHALL NOT toggle the checkbox, close the dialog, navigate the webview, or write a file. The
checkbox SHALL start unchecked. It SHALL be enabled only when the onboarding directory is a simple root checkout as
specified in
[specs/variant-api/init | Init migrates a root checkout into the workspace layout](../../variant-api/init/spec.md#requirement-init-migrates-a-root-checkout-into-the-workspace-layout).
An existing derived `{main}` SHALL NOT disable the checkbox. Other git worktrees SHALL NOT disable it. When it is disabled, the checkbox SHALL show the same
sentence that command would fail with for not being a checkout, or already being the main
checkout, in that order. Checking it is what opts into migration. While it is unchecked or disabled, the indented
suboptions SHALL be hidden and `Initialize` SHALL omit `bootstrap`, `symlinks`, `mainDir`, and `miseTrust`. While it is
checked, an indented block SHALL appear under the checkbox and above the `variants.yaml` checkbox. The block SHALL hold
a note and three rows. Each row SHALL place its label and its control on one line, and the control SHALL fill the rest
of the line, as the `Prefix` row does. The note SHALL read `Moves this checkout into <main> and leaves this folder in
place.`, and `<main>` SHALL be the current `main-dir` input. When the onboarding directory has at least one linked
worktree, as
[specs/variant-api/init | Init migrates a root checkout into the workspace layout](../../variant-api/init/spec.md#requirement-init-migrates-a-root-checkout-into-the-workspace-layout)
defines one, the note SHALL continue with ` Existing git worktrees move next to <main> and keep their names.` The set of
linked worktrees is the one found when the dialog was built. `<main>` in both sentences SHALL follow the `main-dir`
input as it is typed. The rows, in order, SHALL be:

1. Label `Symlinks` and a text input holding a comma-separated list. Its initial value SHALL be the names from the
   default list `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md` that exist in the checkout, in that order, joined
   by `,`. Absent names SHALL be omitted. The person MAY edit the list.
2. Label `main-dir` and a text input. Its initial value SHALL be the `{main}` derived for the directory. The person MAY
   edit it. An empty value, `.`, `..`, or a path separator SHALL disable `Initialize` and show the reason. A value whose
   directory already exists SHALL disable `Initialize` and show `Cannot migrate: <path> already exists.`
3. Label `Mise` and two radio buttons, `trust` and `don't trust`. When the block appears, `don't trust` SHALL be selected.
   Exactly one SHALL be selected.

`Initialize` with the checkbox checked SHALL pass `bootstrap` `yes`, `symlinks` as the current Symlinks field, `mainDir`
as the current main-dir field, and `miseTrust` `yes` when `trust` is selected and `no` when `don't trust` is selected,
together with the other checkbox choices and the typed prefix. It SHALL NOT pass a worktree list or another flag for the
move. That call SHALL be the migration: pressing `Initialize` SHALL leave the linked worktrees as
[specs/variant-api/init | Init migrates a root checkout into the workspace layout](../../variant-api/init/spec.md#requirement-init-migrates-a-root-checkout-into-the-workspace-layout)
specifies for `variant init --bootstrap=yes` in the onboarding directory. This SHALL hold whether the dialog was opened
by `variant.onboardingInit` or by the `Bootstrap Variant Worktrees` button. The extension SHALL NOT move worktrees by a
separate path. On
success the confirmation SHALL name the folder that stayed and `{main}`, and SHALL include each `Moving worktree <from> to <to>` and `Keeping worktree <path>` line the command's text output contains for that run. The opened `variants.yaml` SHALL be the one in
`{main}`, and the opened folder SHALL be the same directory as before. Checking the box and pressing `Cancel` SHALL
move nothing. A failure SHALL leave the dialog open with the command's message and SHALL NOT move entries back.

#### Scenario: Link

- **WHEN** a person activates the word `workspace` in the migrate checkbox
- **THEN** `https://jubr.github.io/variant-worktrees/guide/workspace` opens outside the webview
- **AND** the checkbox stays unchecked and no file is written

#### Scenario: Enabled for a root checkout

- **WHEN** the onboarding directory is `/work/var-work`, a simple root checkout whose `origin` ends in `shop-api.git`, and `/work/var-work/shop-api` does not exist
- **THEN** the migrate checkbox is enabled and unchecked
- **AND** the Symlinks, main-dir, and Mise rows are not shown

#### Scenario: Checking shows the suboptions

- **WHEN** the onboarding directory is `/work/var-work`, a simple root checkout whose `origin` ends in `shop-api.git`, `git worktree list` names only that directory, it has `AGENTS.md` and `CONTRIBUTING.md` and no `.agents`, `.vscode`, or `CLAUDE.md`, and a person checks the box
- **THEN** the three rows are indented under the checkbox, each label and control on one line
- **AND** `Symlinks` holds `AGENTS.md,CONTRIBUTING.md`
- **AND** `main-dir` holds `shop-api`
- **AND** `don't trust` is selected and `trust` is not
- **AND** the note reads `Moves this checkout into shop-api and leaves this folder in place.`
- **AND** no file was written

#### Scenario: Edited suboptions

- **WHEN** the onboarding directory is `/work/var-work`, a simple root checkout whose `origin` ends in `shop-api.git`, `git worktree list` names only that directory, and the person checks the box, sets `Symlinks` to `AGENTS.md`, sets `main-dir` to `api`, selects `trust`, and presses `Initialize`
- **THEN** `init` receives `symlinks` `AGENTS.md`, `mainDir` `api`, and `miseTrust` `yes`
- **AND** the checkout is in `api`
- **AND** the note reads `Moves this checkout into api and leaves this folder in place.`

#### Scenario: Disabled when the folder is not a root checkout

- **WHEN** the onboarding directory is not a git toplevel, or its `.git` is a file
- **THEN** the migrate checkbox is unchecked and disabled
- **AND** the reason is `Migrate to workspace layout needs a git checkout at this folder.`

#### Scenario: Disabled when other worktrees exist

- **WHEN** the onboarding directory is a git toplevel whose `.git` is a directory and `git worktree list` names another worktree whose directory exists
- **THEN** the migrate checkbox is enabled and unchecked
- **AND** the dialog does not contain `no other worktrees`

#### Scenario: Enabled when other worktrees exist

- **WHEN** the onboarding directory is a git toplevel whose `.git` is a directory and `git worktree list` names another worktree whose directory exists
- **THEN** the migrate checkbox is enabled and unchecked
- **AND** the dialog does not contain `no other worktrees`

#### Scenario: Note names the worktrees

- **WHEN** the onboarding directory has a linked worktree, the derived `main-dir` is `shop-api`, and a person checks the box
- **THEN** the note reads `Moves this checkout into shop-api and leaves this folder in place. Existing git worktrees move next to shop-api and keep their names.`
- **AND** typing `api` as `main-dir` makes the note name `api` in both sentences
- **AND** no file was written

#### Scenario: Disabled when the folder is already the main checkout

- **WHEN** the parent of the onboarding directory has a symlink named `AGENTS.md` whose target resolves inside that directory
- **THEN** the migrate checkbox is unchecked and disabled
- **AND** the reason is `This folder is already the main checkout of a workspace.`

#### Scenario: Checkout directory already exists

- **WHEN** the onboarding directory is a simple root checkout and the derived `{main}` already exists, and a person checks the box
- **THEN** the checkbox stays enabled
- **AND** `Initialize` is disabled
- **AND** the reason is `Cannot migrate: <path> already exists.` naming that path
- **AND** typing a `main-dir` whose directory does not exist enables `Initialize`

#### Scenario: Initialize migrates

- **WHEN** a person checks `Migrate to workspace layout.` and presses `Initialize` with the other defaults, and the directory has no other worktree
- **THEN** the opened folder is the same directory as before, its entries other than `mise.local.toml`, `.specstory`, `_ref`, `_reference`, and names that start with `_v-` are in `{main}`, the links match the `Symlinks` field, `mise trust --all` has not run, `mise.local.toml` is at that folder, and `variants.yaml` in `{main}` opens in the editor
- **AND** the confirmation names the folder that stayed and `{main}`
- **AND** the confirmation does not contain `Moving worktree`
- **AND** `init` was run with `bootstrap` `yes`, `mainDir` `shop-api`, `miseTrust` `no`, and `symlinks` equal to the detected names

#### Scenario: Initialize in the editor moves linked worktrees

- **WHEN** the dialog is open for `/work/var-work`, from `variant.onboardingInit` or from `Bootstrap Variant Worktrees`, that directory is a simple root checkout whose `origin` ends in `shop-api.git`, `git worktree list` also names `/work/other` on branch `feature` with an uncommitted `notes.txt`, and a person checks `Migrate to workspace layout.` and presses `Initialize` with the other defaults
- **THEN** `/work/other` does not exist and `/work/var-work/other` holds `notes.txt`
- **AND** the branch checked out in `/work/var-work/other` is `feature`
- **AND** `git status` succeeds in `/work/var-work/other` and in `/work/var-work/shop-api`
- **AND** the opened folder is still `/work/var-work` and `variants.yaml` in `/work/var-work/shop-api` opens in the editor
- **AND** the extension did not move `/work/other` except by that `init` call

#### Scenario: Confirmation names a moved worktree

- **WHEN** a person checks the box and `Initialize` succeeds after moving `/work/other` to `/work/var-work/other`, and another linked worktree stayed at `/work/var-work/_v-feature`
- **THEN** the confirmation contains `Keeping /work/var-work and moving the checkout into shop-api`
- **AND** it contains `Moving worktree /work/other to /work/var-work/other`
- **AND** it contains `Keeping worktree /work/var-work/_v-feature`
- **AND** the opened folder is still `/work/var-work`

#### Scenario: Cancel after checking

- **WHEN** a person checks `Migrate to workspace layout.` and presses `Cancel`
- **THEN** no entry was moved and the folder is unchanged

#### Scenario: Migrate fails

- **WHEN** `Initialize` runs with the migrate checkbox checked and `init` fails after moving an entry
- **THEN** the dialog stays open with that message
- **AND** the entries already moved stay in `{main}`
