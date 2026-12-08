## MODIFIED Requirements

### Requirement: Onboarding command and dialog

The command `variant.onboardingInit` (title `Variant: Initialize in this Repo`) SHALL show the initialization dialog in
the Variant Worktrees section of the Explorer: the section SHALL show the dialog in place of the variants list while
the dialog is open, be revealed, expanded and focused (the Explorer opens when it is hidden), and take the most space
the host allows a section; running the command again SHALL focus that section. The dialog SHALL fit a narrow sidebar
and scroll when it is taller than the section. Its heading SHALL be `Initialize into workspace`. It SHALL show that
heading, an intro of two sentences, and the extension icon at 40×40 CSS pixels at the top right, three checkboxes, all
checked, labelled `Write variants.yaml with autodetected values`, `Add _v-* to .gitignore` (the pattern follows the
prefix as it is typed) and `Augment mise.toml with variant-cli`, a collapsed disclosure labelled `Detected values`
immediately under the first checkbox (after the note that explains an existing `variants.yaml`, when that note is
shown), a collapsed disclosure labelled `Advanced` immediately above the buttons, and the buttons `Cancel` and
`Initialize`. Prose in this dialog SHALL name the product `Variant Worktrees` and SHALL NOT call the product `Variant`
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
in this order, omitting one that does not apply, are: `<type> database` when a database was detected, with `<type>` one
of `postgres`, `mysql`, or `sqlite`; when one watch would be written, `watch <key>`, and when more than one would be
written, `watches ` plus those keys in write order, separated by `, `, with ` and ` before the last key; and always
`ports`. Two clauses SHALL be joined with ` and `. Three clauses SHALL be joined with `, ` between the first and the
second and `, and ` before `ports`. When detection fails, the first sentence SHALL use only the ports clause. The
`Advanced` disclosure SHALL contain the text input `Prefix` holding `_v-`. The label `Prefix` and that input SHALL sit
on one row, and the input SHALL fill the rest of the row. The disclosure SHALL stay collapsed until the person opens
it. No button in the dialog SHALL be labelled `Init`. `Cancel` SHALL close the dialog and show the variants list again,
changing nothing. `Initialize` SHALL run the `init` command of `variant-api` in-process with the typed prefix and the
checkbox choices, then close the dialog, show the variants list, open the written `variants.yaml` in the editor and
show a confirmation naming what each step did; the list SHALL then reflect the new configuration. An empty prefix or
one with a path separator SHALL disable `Initialize` and show the reason outside the disclosure, including while
`Advanced` is collapsed. A failure of a step SHALL show its message in the dialog and leave it open; a step the command
reports as unchanged (already present) is not a failure. When the workspace already has a `variants.yaml`, the first
checkbox SHALL be unchecked and disabled with that explanation. The webview SHALL load nothing from outside the
extension's own files and SHALL use a content security policy with a per-load nonce and the editor theme variables.

#### Scenario: Open

- **WHEN** the command runs in a workspace without `variants.yaml`
- **THEN** the Variant Worktrees section is expanded and focused and shows the heading `Initialize into workspace`, the intro, the extension icon at 40×40 CSS pixels at the top right, three checked checkboxes, a collapsed `Detected values`, a collapsed `Advanced`, and the buttons `Cancel` and `Initialize`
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
- **THEN** the intro is `Variant Worktrees gives every git worktree its own postgres database, watches fe and be, and ports. This sets up this workspace from what it detects.`

#### Scenario: One watch and no database

- **WHEN** no database setting is detected and the only watch that would be written is `web`
- **THEN** the intro is `Variant Worktrees gives every git worktree its own watch web and ports. This sets up this workspace from what it detects.`

#### Scenario: SQLite from the environment

- **WHEN** a sqlite database setting was detected and no watch would be written
- **THEN** the intro is `Variant Worktrees gives every git worktree its own sqlite database and ports. This sets up this workspace from what it detects.`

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

#### Scenario: Prefix changed

- **WHEN** a person opens `Advanced` and types `wt-` as the prefix
- **THEN** the second label reads `Add wt-* to .gitignore` and `Initialize` writes `variant.prefix: wt-`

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
- **THEN** the first checkbox is unchecked and disabled and `Initialize` only handles `.gitignore` and the mise configuration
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
