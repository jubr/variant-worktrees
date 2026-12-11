## MODIFIED Requirements

### Requirement: Init migrates a root checkout into the workspace layout

When `bootstrap` is `yes`, `init` SHALL turn the directory it acts on into the workspace root of
[specs/variant-api/bootstrap](../bootstrap/spec.md) without renaming or removing that directory. The directory's device
and inode SHALL stay unchanged. `{root}` SHALL be that directory. `{main}` SHALL be `mainDir` when given. A `mainDir` SHALL be a plain
directory name, not empty, not `.` or `..`, and without a path separator, or be refused before anything is created, by the rule of
[specs/variant-api/bootstrap | Names of the layout](../bootstrap/spec.md#requirement-names-of-the-layout). When `mainDir` is
omitted, `{main}` SHALL be the last path segment of the URL of
the remote `origin`, by that same rule, when
`git remote get-url origin` succeeds and that segment is a plain directory name. Otherwise `{main}` SHALL be the
basename of the directory. No fetch SHALL be performed. A `{main}` that is empty, `.`, `..`, or contains a path
separator SHALL be refused before anything is created.

The directory is a simple root checkout only when all of these hold: git reports it as the toplevel of a repository,
`.git` in it is a directory, and the parent directory has no symbolic link named
`.agents`, `.vscode`, `AGENTS.md`, `CONTRIBUTING.md`, or `CLAUDE.md` whose target resolves inside this directory.
Otherwise `init` SHALL refuse before creating or moving anything. The refusal SHALL be the first sentence that applies,
in this order: `Migrate to workspace layout needs a git checkout at this folder.` when it is not a toplevel or `.git` is
not a directory; `This folder is already the main checkout of a workspace.` when a parent link points into it. When `{main}`
already exists, `init` SHALL refuse before moving anything with `Cannot migrate: <path> already exists.` naming that
path. An unsafe `symlinks` entry SHALL be refused before anything is created, by the rule of
[specs/variant-api/bootstrap | Symlinks into the checkout](../bootstrap/spec.md#requirement-symlinks-into-the-checkout).
Another registered worktree SHALL NOT by itself be a reason to refuse.

A linked worktree is a path `git worktree list` reports for this repository, other than this directory, whose directory
exists. A listed path whose directory does not exist SHALL be ignored: it SHALL NOT be created, SHALL NOT appear in
`layout.worktrees`, and SHALL NOT block the command. The destination of a linked worktree is `{root}/<name>`, where
`<name>` is the last path segment of its path. When the worktree is already at that path, the destination is that same
directory. Before creating or moving anything, `init` SHALL walk the linked worktrees in `git worktree list` order and
refuse at the first problem, lock before landing: a locked worktree whose path is not already its destination fails with
`Cannot migrate: worktree <path> is locked.` naming that path; a destination that is `{root}/{main}`, that exists and is
not that worktree, or that is also the destination of an earlier linked worktree, fails with
`Cannot migrate: worktree <path> would land on <dest>.` naming that path and the destination. A locked worktree that is
already at its destination SHALL NOT be a reason to refuse.

On success `init` SHALL move each linked worktree that is not already at its destination onto that destination before it
moves the checkout entries, keeping that worktree's files, including uncommitted ones, and the branch it has checked out.
It SHALL then create `{root}/{main}` and move every other directory entry into it, except the entries that
stay. Every name that starts with `.` SHALL move with the rest, including `.git` and `.gitignore`. A move that skips
`.git` SHALL NOT satisfy this requirement. These entries SHALL stay at `{root}` unchanged: an existing
`mise.local.toml`, `.specstory`, `_ref`, `_reference`, every name that starts with `_v-`, and every linked worktree whose
destination is that directory. A direct child that is a linked worktree SHALL stay even when its name would otherwise
move. A name that only starts
with `_ref`, or that is `_v` without the hyphen, SHALL move, unless that name is a linked worktree that stays. A directory
`git worktree list` does not name SHALL move when the stay list does not name it. After `.git` is inside `{main}`,
`git status` SHALL succeed in `{main}` and in every linked worktree's destination, `git worktree list` run in `{main}`
SHALL name `{main}` and each of those destinations, and SHALL NOT name a path a worktree moved away from. It SHALL then create
the symlinks of `symlinks` (default `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md`) and write
`{root}/mise.local.toml` as
[specs/variant-api/bootstrap | Symlinks into the checkout](../bootstrap/spec.md#requirement-symlinks-into-the-checkout)
and [specs/variant-api/bootstrap | Mise file of the root](../bootstrap/spec.md#requirement-mise-file-of-the-root)
specify, with `{root}` this directory and `POSTGRES_DB` the abbreviation of `{main}`. It SHALL warn about a temporary
directory as
[specs/variant-api/bootstrap | Warning about temporary directories](../bootstrap/spec.md#requirement-warning-about-temporary-directories)
specifies. It SHALL honor `miseTrust` as
[specs/variant-api/bootstrap | Init steps in the checkout](../bootstrap/spec.md#requirement-init-steps-in-the-checkout)
specifies, running `mise trust --all` in `{main}` only when `miseTrust` is `yes`, installing no tool. It SHALL then run
the file, gitignore, mise, and bun-check steps in `{main}` with `prefix`, `file`, `gitignore`, `mise`, and `force`.
When `{main}` already contains `variants.yaml` or `variants.yml` and `force` is not set, the file step SHALL be skipped
instead of refusing. The result's `directory` SHALL be `{main}`. The result SHALL include `layout` with `root`, `main`,
each symlink, `miseLocal`, `miseTrust`, and `worktrees`. `worktrees` SHALL list each linked worktree in `git worktree list`
order as `from` (the path before the command) and `to` (the destination), and SHALL be empty when there is none. A failure
while moving a linked worktree SHALL stop with `Cannot migrate: failed to move worktree <path>.` naming that path and the
reason, SHALL NOT move that worktree back, SHALL NOT move the checkout entries, and SHALL leave a linked worktree already
at its destination there. A failure after the first moved checkout entry SHALL stop, name that entry, and
SHALL NOT move the entries back, SHALL NOT move a relocated worktree back, and SHALL NOT remove `{root}`. The text output SHALL contain the line
`Keeping <root> and moving the checkout into <main>`, with `<root>` the full path and `<main>` the directory name, then
one line per linked worktree in `git worktree list` order (`Moving worktree <from> to <to>` when the paths differ,
`Keeping worktree <path>` when they are the same, both with full paths), then
the same symlink, Mise-file, and trust lines as `variant bootstrap`, then the init step lines. `--json` and `--yaml`
SHALL render `layout`, including `worktrees`.

#### Scenario: The open folder stays

- **WHEN** `/work/var-work` is a simple root checkout whose `origin` is `git@github.com:acme/shop-api.git`, `git worktree list` names only that directory, and it holds `.git` and `README.md`, and a person runs `variant -C /work/var-work init --bootstrap=yes`
- **THEN** `/work/var-work` is the same directory as before the command and was not renamed or removed
- **AND** `/work/var-work/shop-api` holds `.git` and `README.md`
- **AND** `/work/var-work` itself holds neither `.git` nor `README.md`
- **AND** the process's starting directory is unchanged
- **AND** `layout.worktrees` is empty

#### Scenario: Name from origin

- **WHEN** `origin` is `https://github.com/acme/shop-api.git` or `git@github.com:acme/shop-api.git`
- **THEN** `{main}` is `shop-api`

#### Scenario: Basename fallback

- **WHEN** the checkout has no remote `origin` and the directory is `/work/var-work`
- **THEN** `{main}` is `var-work`
- **AND** the entries are in `/work/var-work/var-work`

#### Scenario: Explicit checkout directory

- **WHEN** `origin` ends in `shop-api.git` and a person runs `variant init --bootstrap=yes --main-dir api`
- **THEN** `{main}` is `api`
- **AND** the abbreviation written for the checkout is the abbreviation of `api`

#### Scenario: Invalid checkout directory

- **WHEN** a person runs `variant init --bootstrap=yes --main-dir a/b`, `--main-dir ..`, or `--main-dir ""`
- **THEN** the command fails naming `mainDir` and moves nothing

#### Scenario: Dotfiles move

- **WHEN** the checkout holds `.git`, `.gitignore`, `.github`, and `src`
- **THEN** all four are in `{main}`
- **AND** none of them remains at `{root}`

#### Scenario: Workspace entries stay at the root

- **WHEN** the checkout holds `README.md`, `.specstory`, `_ref`, `_reference`, `_v-feature`, `_refresh`, and `_v`
- **THEN** `.specstory`, `_ref`, `_reference`, and `_v-feature` are still at `{root}`
- **AND** `README.md`, `_refresh`, and `_v` are in `{main}`
- **AND** none of the stayed names is inside `{main}`

#### Scenario: Existing mise file stays at the root

- **WHEN** the checkout holds `mise.local.toml` and `README.md`
- **THEN** `mise.local.toml` is still at `{root}` and unchanged
- **AND** `README.md` is in `{main}`
- **AND** the result reports the Mise file as `exists`

#### Scenario: Placeholders and references

- **WHEN** `{root}` has no `mise.local.toml` and `init` runs with `--bootstrap=yes`
- **THEN** `{root}/mise.local.toml` defines `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD`
- **AND** `POSTGRES_DB` is the abbreviation of `{main}`
- **AND** `variants.yaml` in `{main}` has `password: ${POSTGRES_PASSWORD} # from ../mise.local.toml`

#### Scenario: Default links

- **WHEN** the checkout's `origin` ends in `shop-api.git`, it has `AGENTS.md` and `CONTRIBUTING.md` and no `.vscode` or `CLAUDE.md`, and a person runs `variant init --bootstrap=yes`
- **THEN** `{root}/AGENTS.md` is a relative symlink to `shop-api/AGENTS.md`, and `CONTRIBUTING.md` likewise
- **AND** the files that were at `{root}` are the targets in `{main}`
- **AND** `.vscode` and `CLAUDE.md` are reported `missing` and not created

#### Scenario: Custom links

- **WHEN** a person runs `variant init --bootstrap=yes --symlinks AGENTS.md`
- **THEN** only that name is linked

#### Scenario: No links

- **WHEN** a person runs `variant init --bootstrap=yes --symlinks ""`
- **THEN** the move still happens and no link is created

#### Scenario: Unsafe link name

- **WHEN** a person runs `variant init --bootstrap=yes --symlinks ../x`
- **THEN** the command fails naming the entry and moves nothing

#### Scenario: Not a root checkout

- **WHEN** the directory is not a git toplevel, or `.git` is a file
- **THEN** the command fails with `Migrate to workspace layout needs a git checkout at this folder.` and moves nothing

#### Scenario: Other worktrees

- **WHEN** `/work/var-work` is a simple root checkout whose `origin` ends in `shop-api.git`, it holds `README.md`, `git worktree list` also names `/work/other` on branch `feature` with an uncommitted `notes.txt`, and a person runs `variant -C /work/var-work init --bootstrap=yes`
- **THEN** `/work/other` does not exist and `/work/var-work/other` holds `notes.txt`
- **AND** the branch checked out in `/work/var-work/other` is `feature`
- **AND** `git status` succeeds in `/work/var-work/other` and in `/work/var-work/shop-api`
- **AND** `git worktree list` in `/work/var-work/shop-api` names `/work/var-work/shop-api` and `/work/var-work/other`, and does not name `/work/other`
- **AND** `/work/var-work/shop-api` holds `README.md` and `.git`
- **AND** `layout.worktrees` is `from` `/work/other` and `to` `/work/var-work/other`
- **AND** the text output contains `Moving worktree /work/other to /work/var-work/other` after `Keeping /work/var-work and moving the checkout into shop-api` and before any symlink line

#### Scenario: Linked worktree already at the root

- **WHEN** the linked worktree is `/work/var-work/_v-feature` and holds `keep.txt`, and the checkout holds `README.md`
- **THEN** `/work/var-work/_v-feature` still holds `keep.txt` and is not inside `shop-api`
- **AND** `git status` succeeds in `/work/var-work/_v-feature`
- **AND** `git worktree list` in `/work/var-work/shop-api` names `/work/var-work/_v-feature`
- **AND** `README.md` is in `/work/var-work/shop-api`
- **AND** the text contains `Keeping worktree /work/var-work/_v-feature`
- **AND** `layout.worktrees` has `from` and `to` both `/work/var-work/_v-feature`

#### Scenario: Direct child worktree keeps its name

- **WHEN** the linked worktree is `/work/var-work/feature` and the checkout also holds a directory `notes` that `git worktree list` does not name, plus `README.md`
- **THEN** `/work/var-work/feature` stays at `{root}` and is not inside `{main}`
- **AND** `notes` and `README.md` are in `{main}`
- **AND** `git status` succeeds in `/work/var-work/feature`

#### Scenario: Nested linked worktree

- **WHEN** the linked worktree is `/work/var-work/trees/feature` and `/work/var-work/trees` also holds `leftover.txt`
- **THEN** the worktree directory is `/work/var-work/feature` and `git status` succeeds there
- **AND** `leftover.txt` is at `/work/var-work/shop-api/trees/leftover.txt`
- **AND** `/work/var-work/trees` is not at `{root}`
- **AND** `git worktree list` in `{main}` names `/work/var-work/feature` and does not name `/work/var-work/trees/feature`

#### Scenario: Missing worktree directory

- **WHEN** `git worktree list` names a path whose directory does not exist, and the checkout otherwise can migrate
- **THEN** the command succeeds
- **AND** that path is not in `layout.worktrees` and the directory is not created

#### Scenario: Locked worktree that must move

- **WHEN** a linked worktree at `/work/other` is locked
- **THEN** the command fails with `Cannot migrate: worktree /work/other is locked.` and moves nothing
- **AND** `/work/other` stays, and `/work/var-work` still holds `.git`

#### Scenario: Locked worktree that already sits at the root

- **WHEN** the linked worktree `/work/var-work/feature` is locked
- **THEN** the command succeeds, `/work/var-work/feature` stays, and `git status` succeeds there

#### Scenario: Worktree would land on the checkout directory

- **WHEN** `{main}` is `shop-api`, `/work/var-work/shop-api` does not exist, and a linked worktree is `/work/shop-api`
- **THEN** the command fails with `Cannot migrate: worktree /work/shop-api would land on /work/var-work/shop-api.` and moves nothing

#### Scenario: Two worktrees share a directory name

- **WHEN** `git worktree list` names `/work/a/feature` and then `/work/b/feature`
- **THEN** the command fails with `Cannot migrate: worktree /work/b/feature would land on /work/var-work/feature.` and moves nothing

#### Scenario: Worktree destination exists

- **WHEN** `/work/var-work/other` exists and a linked worktree is `/work/elsewhere/other`
- **THEN** the command fails with `Cannot migrate: worktree /work/elsewhere/other would land on /work/var-work/other.` and moves nothing

#### Scenario: Already the main checkout

- **WHEN** the parent directory has `AGENTS.md` as a symlink whose target resolves inside this directory
- **THEN** the command fails with `This folder is already the main checkout of a workspace.` and moves nothing

#### Scenario: Checkout directory exists

- **WHEN** `{root}/{main}` already exists
- **THEN** the command fails with `Cannot migrate: <path> already exists.` naming that path, and moves nothing

#### Scenario: Init steps run in the checkout

- **WHEN** a person runs `variant init --bootstrap=yes --prefix wt-`
- **THEN** `{main}/variants.yaml` has `variant.prefix: wt-` and `{main}/.gitignore` gains `wt-*`
- **AND** `{root}` has no `variants.yaml`

#### Scenario: Repository that already has a configuration

- **WHEN** the checkout contains `variants.yaml` and a person runs `variant init --bootstrap=yes`
- **THEN** that file is in `{main}` and unchanged, the other init steps run, and the result reports the file step as skipped
- **AND** the move, the links, and `mise.local.toml` are done

#### Scenario: Forced after the move

- **WHEN** the checkout contains `variants.yaml` and a person runs `variant init --bootstrap=yes --force`
- **THEN** the file in `{main}` is replaced by the autodetected one

#### Scenario: Trust requested

- **WHEN** the checkout has a `mise.toml` and a person runs `variant init --bootstrap=yes --mise-trust=yes`
- **THEN** `mise trust --all` runs in `{main}` before the init steps and no tool is installed
- **AND** the result reports the Mise configuration of the checkout as trusted

#### Scenario: Trust declined

- **WHEN** a person runs `variant init --bootstrap=yes` and the checkout has no Mise configuration
- **THEN** the result reports the checkout configuration as not trusted and the init steps run

#### Scenario: Untrusted Mise configuration

- **WHEN** the checkout has a `mise.toml` that Mise does not trust and a person runs `variant init --bootstrap=yes`
- **THEN** the command fails naming `{main}`, `--mise-trust=yes`, `mise trust`, and `variant -C {main} init`
- **AND** the moved checkout, the links, and `mise.local.toml` stay

#### Scenario: Temporary directory

- **WHEN** `init` runs with `--bootstrap=yes` and `{root}` below `/tmp`
- **THEN** one warn event names `{root}` and `mise trust`
- **AND** the move, the links, the Mise file, and the init steps are made as usual

#### Scenario: Text and structured output

- **WHEN** `variant init --bootstrap=yes` succeeds for `/work/var-work` with `{main}` `shop-api`, the default trust, and no other worktree
- **THEN** the text output contains `Keeping /work/var-work and moving the checkout into shop-api`
- **AND** it contains `Not trusting the Mise configuration of shop-api (--mise-trust=no)`
- **AND** it does not contain `Moving worktree` or `Keeping worktree`
- **AND** `--json` includes `layout.root`, `layout.main`, `layout.symlinks`, `layout.miseLocal`, `layout.miseTrust`, and `layout.worktrees`
- **AND** `layout.worktrees` is empty
- **AND** `directory` is `/work/var-work/shop-api`

#### Scenario: A move that fails keeps what it moved

- **WHEN** one checkout entry cannot be moved
- **THEN** the command fails naming that entry
- **AND** entries already moved stay in `{main}`
- **AND** a linked worktree already moved stays at its destination
- **AND** `{root}` is not removed

#### Scenario: A worktree move that fails keeps the earlier worktree

- **WHEN** moving a later linked worktree fails after an earlier one was moved
- **THEN** the command fails with `Cannot migrate: failed to move worktree <path>.` naming the worktree that failed
- **AND** the earlier worktree stays at its destination
- **AND** the checkout entries, including `.git`, are still at `{root}`
