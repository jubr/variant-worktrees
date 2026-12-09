## MODIFIED Requirements

### Requirement: Init command

The system SHALL provide the command `init` in `variant-api`, reachable as `variant init` and as the MCP tool
`variant_init`, which runs in-process and not through the editor socket. It SHALL take an optional string `prefix`
(default `_v-`), three booleans that default to true and turn one step off each when false (`file`: write
`variants.yaml`; `gitignore`: add the worktree pattern to `.gitignore`; `mise`: augment the mise configuration with the CLI), a
boolean `force`, the choice `bootstrap` with the tokens `yes` and `no` (the CLI flag is `--bootstrap`; omitted it is `no`),
the optional strings `symlinks` and `mainDir` (the CLI flag is `--main-dir`), and the choice `miseTrust` with the tokens `yes` and `no` (the CLI flag is `--mise-trust`;
omitted it is `no`). `--bootstrap` and `--mise-trust` SHALL follow
[specs/variant-api/commands | Choice flags use yes and no](../commands/spec.md#requirement-choice-flags-use-yes-and-no)
and SHALL have no short flag. `--symlinks` and `--main-dir` SHALL have no short flag. The MCP tool `variant_init` SHALL accept
`bootstrap`, `symlinks`, `mainDir`, and `miseTrust`, and SHALL NOT require them. When `bootstrap` is `no`, `init` SHALL act on the
current directory. When `bootstrap` is `yes`, the layout steps of
[Init migrates a root checkout into the workspace layout](#requirement-init-migrates-a-root-checkout-into-the-workspace-layout)
SHALL use that directory as the workspace root, and the file, gitignore, mise, and bun-check steps SHALL run in `{main}`
rather than in the root. When the editor runs it, that directory SHALL be the onboarding
directory in [specs/variant-vscode/onboarding | Init runs in the main checkout](../../variant-vscode/onboarding/spec.md#requirement-init-runs-in-the-main-checkout).
The CLI and the MCP tool SHALL keep using the process working directory. It SHALL return what each
step did: the path of the written file or `null`, whether `.gitignore` and the mise configuration changed, and the detected
values. A `prefix` that is empty or contains a path separator SHALL be refused before anything is written. `symlinks`, `mainDir`, or
`miseTrust` passed while `bootstrap` is `no` SHALL be refused before anything is written, and the error SHALL name
`--bootstrap=yes`.

#### Scenario: Defaults

- **WHEN** a person runs `variant init` in a directory without `variants.yaml`
- **THEN** `variants.yaml` is written with `variant.prefix: _v-`, `.gitignore` gains `_v-*` and the mise
  configuration lists the CLI

#### Scenario: Custom prefix

- **WHEN** a person runs `variant init --prefix wt-`
- **THEN** the file has `variant.prefix: wt-` and `.gitignore` gains `wt-*`

#### Scenario: Invalid prefix

- **WHEN** a person runs `variant init --prefix a/b`
- **THEN** the command fails naming the prefix and writes nothing

#### Scenario: Skipping a step

- **WHEN** a person runs `variant init --gitignore=false --mise=false`
- **THEN** only `variants.yaml` is written, and each other step can be skipped the same way

#### Scenario: Editor initializes the main checkout

- **WHEN** the editor runs `init` and the onboarding directory is a checkout other than the opened folder
- **THEN** `variants.yaml` is written in that checkout
- **AND** the opened folder is unchanged

#### Scenario: Bootstrap omitted

- **WHEN** a person runs `variant init` without `--bootstrap`
- **THEN** no entry is moved into a new directory
- **AND** the result omits `layout`

#### Scenario: Layout flags need bootstrap

- **WHEN** a person runs `variant init --symlinks AGENTS.md`, `variant init --main-dir api`, or `variant init --mise-trust=yes`
- **THEN** the command fails naming `--bootstrap=yes` and writes nothing

#### Scenario: Invalid bootstrap token

- **WHEN** a person runs `variant init --bootstrap=true` or `variant init --bootstrap=yes --mise-trust=true`
- **THEN** the command fails naming the flag and the tokens `yes` and `no`, and writes nothing

#### Scenario: Help and tool

- **WHEN** `variant init --help` and the MCP tool list are read
- **THEN** the help lists `--bootstrap`, `--symlinks`, `--main-dir`, and `--mise-trust`, and `--bootstrap` and `--mise-trust` name `yes` and `no`
- **AND** none of those four flags has a short flag
- **AND** `variant_init` offers `bootstrap`, `symlinks`, `mainDir`, and `miseTrust`, none required

### Requirement: Existing configuration

`variant init` SHALL refuse to write when a `variants.yaml` or `variants.yml` is found for the directory (the same
lookup as `loadConfig`), name that file, and change nothing, unless `force` is set or the file step is skipped. With
`force` it SHALL overwrite only the `variants.yaml` of the directory. The `.gitignore` and mise steps SHALL
still run when the file step is skipped. When `bootstrap` is `yes`, an existing `variants.yaml` SHALL NOT refuse the
command and SHALL NOT by itself undo a move. The file step then follows
[Init migrates a root checkout into the workspace layout](#requirement-init-migrates-a-root-checkout-into-the-workspace-layout).

#### Scenario: File exists

- **WHEN** `variants.yaml` exists and a person runs `variant init`
- **THEN** the command fails naming that file, the exit code is 1 and no file changed

#### Scenario: Forced

- **WHEN** `variants.yaml` exists and a person runs `variant init --force`
- **THEN** the file is replaced by the autodetected one

#### Scenario: Other steps only

- **WHEN** `variants.yaml` exists and a person runs `variant init --file=false`
- **THEN** `.gitignore` and the mise configuration are handled and `variants.yaml` is untouched

#### Scenario: Text output

- **WHEN** init succeeds
- **THEN** the text output names each step with what it did, and `--json` and `--yaml` render the returned result

## ADDED Requirements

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
`.git` in it is a directory, that repository has no other worktree, and the parent directory has no symbolic link named
`.agents`, `.vscode`, `AGENTS.md`, `CONTRIBUTING.md`, or `CLAUDE.md` whose target resolves inside this directory.
Otherwise `init` SHALL refuse before creating or moving anything. The refusal SHALL be the first sentence that applies,
in this order: `Migrate to workspace layout needs a git checkout at this folder.` when it is not a toplevel or `.git` is
not a directory; `Migrate to workspace layout needs a checkout with no other worktrees.` when another worktree is
registered; `This folder is already the main checkout of a workspace.` when a parent link points into it. When `{main}`
already exists, `init` SHALL refuse before moving anything with `Cannot migrate: <path> already exists.` naming that
path. An unsafe `symlinks` entry SHALL be refused before anything is created, by the rule of
[specs/variant-api/bootstrap | Symlinks into the checkout](../bootstrap/spec.md#requirement-symlinks-into-the-checkout).

On success `init` SHALL create `{root}/{main}` and move every other directory entry into it, except the entries that
stay. Every name that starts with `.` SHALL move with the rest, including `.git` and `.gitignore`. A move that skips
`.git` SHALL NOT satisfy this requirement. These entries SHALL stay at `{root}` unchanged: an existing
`mise.local.toml`, `.specstory`, `_ref`, `_reference`, and every name that starts with `_v-`. A name that only starts
with `_ref`, or that is `_v` without the hyphen, SHALL move. It SHALL then create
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
each symlink, `miseLocal`, and `miseTrust`. A failure after the first moved entry SHALL stop, name that entry, and
SHALL NOT move the entries back and SHALL NOT remove `{root}`. The text output SHALL contain the line
`Keeping <root> and moving the checkout into <main>`, with `<root>` the full path and `<main>` the directory name, then
the same symlink, Mise-file, and trust lines as `variant bootstrap`, then the init step lines. `--json` and `--yaml`
SHALL render `layout`.

#### Scenario: The open folder stays

- **WHEN** `/work/var-work` is a simple root checkout whose `origin` is `git@github.com:acme/shop-api.git` and it holds `.git` and `README.md`, and a person runs `variant -C /work/var-work init --bootstrap=yes`
- **THEN** `/work/var-work` is the same directory as before the command and was not renamed or removed
- **AND** `/work/var-work/shop-api` holds `.git` and `README.md`
- **AND** `/work/var-work` itself holds neither `.git` nor `README.md`
- **AND** the process's starting directory is unchanged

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

- **WHEN** `git worktree list` names this directory and another
- **THEN** the command fails with `Migrate to workspace layout needs a checkout with no other worktrees.` and moves nothing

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

- **WHEN** `variant init --bootstrap=yes` succeeds for `/work/var-work` with `{main}` `shop-api` and the default trust
- **THEN** the text output contains `Keeping /work/var-work and moving the checkout into shop-api`
- **AND** it contains `Not trusting the Mise configuration of shop-api (--mise-trust=no)`
- **AND** `--json` includes `layout.root`, `layout.main`, `layout.symlinks`, `layout.miseLocal`, and `layout.miseTrust`
- **AND** `directory` is `/work/var-work/shop-api`

#### Scenario: A move that fails keeps what it moved

- **WHEN** one entry cannot be moved
- **THEN** the command fails naming that entry
- **AND** entries already moved stay in `{main}`
- **AND** `{root}` is not removed
