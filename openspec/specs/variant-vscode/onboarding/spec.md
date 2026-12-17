# variant-vscode/onboarding Specification

## Purpose

Onboarding in the editor: a dialog that initializes Variant in the workspace, shown in the Variant Worktrees section of
the Explorer, reachable from a command and offered once by a notification when the workspace looks ready for Variant.

## Requirements

### Requirement: Onboarding command and dialog

The command `variant.onboardingInit` (title `Variant: Initialize in this Repo`) SHALL show the initialization dialog in
the Variant Worktrees section of the Explorer: the section SHALL show the dialog in place of the variants list while
the dialog is open, be revealed, expanded and focused (the Explorer opens when it is hidden), and take the most space
the host allows a section; running the command again SHALL focus that section. The dialog SHALL fit a narrow sidebar
and scroll when it is taller than the section. Its heading SHALL be `Initialize into workspace`. It SHALL show that
heading, an intro of two sentences, and the extension icon at 40×40 CSS pixels at the top right, four checkboxes, in this
order. The first checkbox SHALL be unchecked and labelled `Migrate to workspace layout.`; the word `workspace` in that
label SHALL be a link to `https://jubr.github.io/variant-worktrees/guide/workspace`. Migration SHALL be opt-in: the
checkbox starts unchecked, and its suboptions stay hidden until the person checks it. The next three SHALL be checked,
labelled `Write variants.yaml with autodetected values`, `Add variant-cli to mise.toml`, and `Add _v-* to .gitignore`
(the pattern follows the prefix as it is typed), a collapsed disclosure labelled `Detected values`
immediately under the `Write variants.yaml with autodetected values` checkbox (after the note that explains an existing `variants.yaml`, when that note is
shown), a collapsed disclosure labelled `Advanced` immediately above the buttons, and the buttons `Cancel` and
`Initialize` aligned to the right of that row. Prose in this dialog SHALL name the product `Variant Worktrees` and SHALL NOT call the product `Variant`
or `variants`. The heading `Initialize into workspace` and the filename `variants.yaml` stay as written. The `Detected
values` disclosure SHALL stay collapsed until the person opens it. It SHALL list what detection found for this
workspace. Opening the dialog or that disclosure SHALL write no file. The lines, in this order, SHALL be
`Abbreviation: <abbr>` always, `Prefix: <prefix>` where `<prefix>` is the current Prefix field and updates as it is
typed, `Branch: <branch>` only when a default branch was detected, `Database: <type>` only when a database setting was
detected, and one `Watch: <key>` line per watch that would be written, or `Watch: <key> (<kind>)` when that watch has a
kind, in the order those watches would be written. A database setting was detected exactly when `variant init` would
write a `db` key. The implicit SQLite default, which writes no `db` key, is not a detected database. The list SHALL NOT
show a password or any other secret. When detection fails, the disclosure SHALL show that failure message instead of
the list. The intro's second sentence SHALL be `This sets up this workspace from what it detects.` The first sentence
SHALL be `Variant Worktrees gives every git worktree its own ` followed by the clauses below and a period. The clauses,
in this order, omitting one that does not apply, are: `database` when a database was detected, `watches` when one or
more watches would be written, and always `ports`. The intro SHALL NOT name the database type or any watch key. Two
clauses SHALL be joined with ` and `. Three clauses SHALL be joined with `, ` between the first and the second and
`, and ` before `ports`. When detection fails, the first sentence SHALL use only the ports clause. The
`Advanced` disclosure SHALL contain the text input `Prefix` holding `_v-`. The label `Prefix` and that input SHALL sit
on one row, and the input SHALL fill the rest of the row. The disclosure SHALL stay collapsed until the person opens
it. No button in the dialog SHALL be labelled `Init`. `Cancel` SHALL close the dialog and show the variants list again,
changing nothing. `Initialize` SHALL run the `init` command of `variant-api` in-process with the typed prefix and the
checkbox choices, then close the dialog, show the variants list, open the written `variants.yaml` in the editor and
show a confirmation naming what each step did; the list SHALL then reflect the new configuration. An empty prefix or
one with a path separator SHALL disable `Initialize` and show the reason outside the disclosure, including while
`Advanced` is collapsed. A failure of a step SHALL show its message in the dialog and leave it open; a step the command
reports as unchanged (already present) is not a failure. When the workspace already has a `variants.yaml`, the
`Write variants.yaml with autodetected values` checkbox SHALL be unchecked and disabled with that explanation. The webview SHALL load nothing from outside the
extension's own files and SHALL use a content security policy with a per-load nonce and the editor theme variables.
The migrate checkbox SHALL follow
[Migrate to workspace layout checkbox](#requirement-migrate-to-workspace-layout-checkbox).

#### Scenario: Open

- **WHEN** the command runs in a workspace without `variants.yaml`
- **THEN** the Variant Worktrees section is expanded and focused and shows the heading `Initialize into workspace`, the intro, the extension icon at 40×40 CSS pixels at the top right, the unchecked checkbox `Migrate to workspace layout.`, then the checked checkboxes `Write variants.yaml with autodetected values`, `Add variant-cli to mise.toml`, and `Add _v-* to .gitignore`, a collapsed `Detected values`, a collapsed `Advanced`, and the buttons `Cancel` and `Initialize`
- **AND** the Symlinks, main-dir, and Mise rows are not shown
- **AND** the Prefix input is not shown until `Advanced` is opened
- **AND** the detected-value lines are not shown until `Detected values` is opened

#### Scenario: Advanced holds the prefix

- **WHEN** a person opens `Advanced`
- **THEN** it shows the label `Prefix` and the text input on one row, the input holds `_v-` and fills the rest of that row, and the disclosure sits immediately above the buttons

#### Scenario: Nothing detected

- **WHEN** no database setting is detected and no watch would be written
- **THEN** the intro is `Variant Worktrees gives every git worktree its own ports. This sets up this workspace from what it detects.`

#### Scenario: Database and watches

- **WHEN** a postgres database was detected and the watches that would be written are `fe` then `be`
- **THEN** the intro is `Variant Worktrees gives every git worktree its own database, watches, and ports. This sets up this workspace from what it detects.`

#### Scenario: One watch and no database

- **WHEN** no database setting is detected and the only watch that would be written is `web`
- **THEN** the intro is `Variant Worktrees gives every git worktree its own watches and ports. This sets up this workspace from what it detects.`

#### Scenario: SQLite from the environment

- **WHEN** a sqlite database setting was detected and no watch would be written
- **THEN** the intro is `Variant Worktrees gives every git worktree its own database and ports. This sets up this workspace from what it detects.`

#### Scenario: Detected values

- **WHEN** detection finds abbreviation `w`, branch `main`, database `postgres`, and a vite watch `fe`
- **THEN** opening `Detected values` lists `Abbreviation: w`, `Prefix: _v-`, `Branch: main`, `Database: postgres`, and `Watch: fe (vite)`
- **AND** no file was written by opening the dialog or the disclosure

#### Scenario: No database line

- **WHEN** no database setting is detected and a watch `web` would be written
- **THEN** `Detected values` has no `Database:` line and has `Watch: web`

#### Scenario: Prefix line follows the field

- **WHEN** a person opens `Advanced` and `Detected values` and types `wt-` as the prefix
- **THEN** the list reads `Prefix: wt-`

#### Scenario: Detection fails

- **WHEN** detection fails with a message
- **THEN** the intro is `Variant Worktrees gives every git worktree its own ports. This sets up this workspace from what it detects.`
- **AND** `Detected values` shows that message
- **AND** no file was written

#### Scenario: Explorer hidden

- **WHEN** the sidebar is closed and the command runs
- **THEN** the Explorer opens with the dialog focused

#### Scenario: Run again

- **WHEN** the command runs while the dialog is open
- **THEN** the section is focused and no second dialog appears

#### Scenario: Init

- **WHEN** a person presses `Initialize` with the defaults
- **THEN** `variants.yaml` is written, `.gitignore` gains `_v-*`, the mise configuration lists the CLI, the file opens in the editor, and the section shows the variants list again
- **AND** no entry was moved into a new directory

#### Scenario: Prefix changed

- **WHEN** a person opens `Advanced` and types `wt-` as the prefix
- **THEN** the `.gitignore` checkbox label reads `Add wt-* to .gitignore` and `Initialize` writes `variant.prefix: wt-`

#### Scenario: Unchecked step

- **WHEN** a person unchecks the `.gitignore` checkbox and presses `Initialize`
- **THEN** `.gitignore` is not changed

#### Scenario: Invalid prefix

- **WHEN** the prefix is empty or holds `/`
- **THEN** `Initialize` is disabled and the reason is shown even if `Advanced` is collapsed

#### Scenario: Step fails

- **WHEN** the mise configuration is not valid and a person presses `Initialize`
- **THEN** the dialog stays open with that message, and `variants.yaml` and `.gitignore` have been written

#### Scenario: Cancel

- **WHEN** a person presses `Cancel`
- **THEN** the variants list is shown again and no file changed

#### Scenario: Existing configuration

- **WHEN** the workspace has a `variants.yaml`
- **THEN** the `Write variants.yaml with autodetected values` checkbox is unchecked and disabled and `Initialize` only handles `.gitignore` and the mise configuration
- **AND** `Detected values` still lists what detection finds now

#### Scenario: Restricted content

- **WHEN** the dialog HTML is generated
- **THEN** it has a content security policy that allows scripts only with the nonce

### Requirement: One-time onboarding notification

The extension SHALL show an information notification `Detected <detected>, want to bootstrap Variant Worktrees in this repo?`
with the button `Bootstrap Variant Worktrees` when a commit is made locally while the extension runs and adoption of the
workspace is `detected` ([specs/variant-config/adoption](../../variant-config/adoption/spec.md)). `<detected>` SHALL be
that result's label. The button SHALL run `variant.onboardingInit`. A commit is local when the newest entry of the
`HEAD` reflog is a `commit` entry (including the initial commit and amends); pulls, merges, rebases, checkouts and
clones SHALL NOT count, and commits that exist when the editor starts SHALL NOT trigger it. The notification SHALL show
at most once per workspace: showing it records that, whatever the person answers, and the record SHALL persist across
editor restarts.

#### Scenario: Offered after a commit

- **WHEN** the workspace has no `variants.yaml`, `mise.local.toml` defines `POSTGRES_HOST`, a Vite app exists, and a
  person commits
- **THEN** the notification `Detected postgres+vite, want to bootstrap Variant Worktrees in this repo?` appears with
  `Bootstrap Variant Worktrees`

#### Scenario: Button opens the dialog

- **WHEN** a person presses `Bootstrap Variant Worktrees`
- **THEN** the dialog of `variant.onboardingInit` shows in the Explorer

#### Scenario: SQLite and a watch script

- **WHEN** `SQLITE_DATABASE` is set, only a package with a `watch` script exists and a person commits
- **THEN** the notification names `sqlite+package-script-watch`

#### Scenario: MariaDB

- **WHEN** `MARIADB_HOST` is set, a NestJS app exists and a person commits
- **THEN** the notification names `mariadb+nestjs`

#### Scenario: MySQL

- **WHEN** `MYSQL_HOST` is set, a Vite app exists and a person commits
- **THEN** the notification names `mysql+vite`

#### Scenario: Only once

- **WHEN** the notification was shown, dismissed, and another commit is made, including after a restart
- **THEN** no second notification appears

#### Scenario: Existing configuration

- **WHEN** adoption is `active`
- **THEN** a commit shows no notification

#### Scenario: Nothing detected

- **WHEN** adoption is `none` and reading the environment did not fail
- **THEN** a commit shows no notification and records nothing

#### Scenario: Mise fails

- **WHEN** reading the Mise environment fails, for example because its configuration is untrusted
- **THEN** a commit shows no onboarding notification and records nothing, and the Mise failure is reported as specified in [specs/tools/mise](../../tools/mise/spec.md) (Mise failures in the editor offer Trust), and after a successful `Trust` the check runs again

#### Scenario: Not a local commit

- **WHEN** the newest `HEAD` reflog entry is a pull, merge, rebase, checkout or clone
- **THEN** no notification appears

#### Scenario: Existing commits at startup

- **WHEN** the editor starts in a repository whose newest reflog entry is a commit
- **THEN** no notification appears until a new commit is made

#### Scenario: Command ignores the gates

- **WHEN** a person runs `variant.onboardingInit` after the notification was shown or without a commit
- **THEN** the dialog shows

### Requirement: Detection focuses the Explorer section

When the one-time onboarding notification is shown, the extension SHALL expand the Explorer **Variant Worktrees** section and focus it. It SHALL NOT focus the activity-bar **Variant Worktrees** container. `variant.autoExpand` set to `false` SHALL NOT prevent this focus. A commit that does not show the notification SHALL NOT focus the section because of that commit. Starting `variant.onboardingInit` SHALL focus the initialization dialog in that section, as specified by **Onboarding command and dialog**, including when the person presses `Bootstrap Variant Worktrees`.

#### Scenario: Notification focuses the section

- **WHEN** the one-time onboarding notification is shown
- **THEN** the Explorer **Variant Worktrees** section is expanded and focused
- **AND** the activity-bar container is not focused

#### Scenario: Auto-expand off still focuses

- **WHEN** `variant.autoExpand` is `false` and the notification is shown
- **THEN** the Explorer section is expanded and focused

#### Scenario: No notification does not focus

- **WHEN** a commit does not show the notification
- **THEN** that commit does not focus the Explorer section

#### Scenario: Command still focuses the dialog

- **WHEN** a person runs `variant.onboardingInit`, including by pressing `Bootstrap Variant Worktrees`
- **THEN** the initialization dialog is focused in the Explorer section

### Requirement: Init runs in the main checkout

When the opened workspace folder has no `.git` directory, onboarding SHALL choose a checkout and use it as its directory. A `.git` entry that is a file SHALL NOT count as a `.git` directory. The choice SHALL be:

1. The directory of the real file behind an `AGENTS.md` symlink in the workspace folder, when that directory contains a `.git` entry and no other rule names a different directory. A missing `variants.yaml` SHALL NOT reject this directory.
2. When directories inside the workspace are git worktrees of one repository, the primary worktree of that repository (the first path `git worktree list` reports). A single such directory SHALL be that checkout.
3. When rule 1 and rule 2 name different directories, or more than one directory contains a `.git` entry and neither rule names a single checkout, onboarding SHALL show a dialog listing those directories. The person SHALL pick one. That directory is the checkout. Cancel SHALL write nothing and SHALL leave the workspace folder as the directory.

`init`, the check for an existing `variants.yaml`, adoption, and the one-time commit notification SHALL use the chosen directory. Detection for `init` SHALL run in that directory. When the workspace folder has a `.git` directory, those SHALL use the workspace folder. When no directory containing `.git` is found, `init` SHALL run in the workspace folder.

#### Scenario: Variant root

- **WHEN** the workspace folder is `/work/vw`, that folder has no `.git` entry, `/work/vw/AGENTS.md` is a symlink to `/work/vw/variant-worktrees/AGENTS.md`, `/work/vw/variant-worktrees` contains `.git`, and a person presses `Initialize` with the defaults
- **THEN** `variants.yaml` is written in `/work/vw/variant-worktrees`, `.gitignore` there gains `_v-*`, and the mise configuration of that checkout lists the CLI
- **AND** `/work/vw` gains no `variants.yaml`, `.gitignore` line, or mise entry from this action
- **AND** no directory dialog is shown
- **AND** the checkbox `Migrate to workspace layout.` is unchecked and disabled
- **AND** `/work/vw` is not renamed

#### Scenario: Symlink wins without variants.yaml

- **WHEN** the layout is the variant root above and `/work/vw/variant-worktrees` has no `variants.yaml`
- **THEN** the chosen directory is still `/work/vw/variant-worktrees`

#### Scenario: Sibling worktrees

- **WHEN** the workspace folder is `/work/vw`, it has no `AGENTS.md` symlink and no `.git` entry, `/work/vw/app` and `/work/vw/_v-lib` are worktrees of one repository, and `git worktree list` names `/work/vw/app` first
- **THEN** `Initialize` writes in `/work/vw/app`
- **AND** no directory dialog is shown

#### Scenario: Linked worktree

- **WHEN** the workspace folder is `/work/vw/_v-lib`, its `.git` is a file, and `git worktree list` names `/work/vw/variant-worktrees` first
- **THEN** those files are written in `/work/vw/variant-worktrees`
- **AND** `/work/vw/_v-lib` is unchanged

#### Scenario: Worktree of a single repo

- **WHEN** the workspace folder is `/work/_v-lib`, its `.git` is a file, and `git worktree list` names `/work` first
- **THEN** those files are written in `/work`
- **AND** `/work/_v-lib` is unchanged

#### Scenario: Main checkout

- **WHEN** the workspace folder is `/work/vw/variant-worktrees` and that folder contains a `.git` directory
- **THEN** `Initialize` writes in `/work/vw/variant-worktrees`
- **AND** no directory dialog is shown
- **AND** the checkbox `Migrate to workspace layout.` is unchecked

#### Scenario: No checkout

- **WHEN** the workspace folder has no `.git` directory and neither it nor a directory inside it contains a `.git` entry
- **THEN** `Initialize` writes in the workspace folder
- **AND** no directory dialog is shown

#### Scenario: Doubt lists the directories

- **WHEN** the workspace folder has no `.git` directory, no `AGENTS.md` symlink, and two child directories each contain `.git` but are not worktrees of one repository
- **THEN** a dialog lists both directories and `Initialize` does not write until one is chosen

#### Scenario: Disagreeing answers

- **WHEN** an `AGENTS.md` symlink names `/work/vw/app` and the primary worktree is `/work/vw/other`
- **THEN** the dialog lists both directories

#### Scenario: Chosen directory

- **WHEN** the dialog is shown and a person chooses `/work/vw/app`
- **THEN** detection and `Initialize` run in `/work/vw/app`
- **AND** the other listed directory is unchanged

#### Scenario: Cancel the dialog

- **WHEN** a person cancels the directory dialog
- **THEN** no file is written and the workspace folder stays the directory

#### Scenario: Existing file is the checkout's file

- **WHEN** the workspace folder is `/work/vw` with the symlink layout above and `/work/vw/variant-worktrees/variants.yaml` exists
- **THEN** the `Write variants.yaml with autodetected values` checkbox is unchecked and disabled
- **AND** the checkbox `Migrate to workspace layout.` is unchecked and disabled
- **AND** the absence of `/work/vw/variants.yaml` does not leave the `Write variants.yaml with autodetected values` checkbox enabled

#### Scenario: Notification follows the checkout

- **WHEN** the workspace folder is `/work/vw` with the symlink layout, adoption of the chosen checkout is `detected`, and a person commits in that checkout
- **THEN** the onboarding notification appears
- **AND** no commit in `/work/vw` is required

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
