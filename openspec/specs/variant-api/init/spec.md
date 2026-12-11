# variant-api/init Specification

## Purpose

`variant init` bootstraps a project for Variant: it writes a `variants.yaml` from what autodetection finds, keeps the
worktree directories out of git and augments the mise configuration with the CLI, so a person starts from a working file instead of a
blank one.

## Requirements

### Requirement: Init command

The system SHALL provide the command `init` in `variant-api`, reachable as `variant init` and as the MCP tool
`variant_init`, which runs in-process and not through the editor socket. It SHALL take an optional string `prefix`
(default `_v-`), the choices `variantsYaml` (`--variants-yaml`), `gitignore` (`--gitignore`) and `miseVariant`
(`--mise-variant`), each `yes` or `no`, a boolean `force`, the choice `bootstrap` with the tokens `yes` and `no` (the
CLI flag is `--bootstrap`; omitted it is `no`), the optional strings `symlinks` and `mainDir` (the CLI flag is
`--main-dir`), and the choice `miseTrust` with the tokens `yes` and `no` (the CLI flag is `--mise-trust`; omitted it
is `no`). The library options that turn a step off SHALL stay the booleans `file` (write `variants.yaml`),
`gitignore` (add the worktree pattern to `.gitignore`) and `mise` (augment the mise configuration with the CLI), each
defaulting to true. Omitted, a step stays on. `yes` SHALL map to the library boolean true and `no` to false. The CLI
SHALL also accept `true` and `1` as `yes`, and `false` and `0` as `no`, without a warning. Help, docs, completions and
the MCP schema SHALL list `yes` and `no` only. `--bootstrap` and `--mise-trust` SHALL follow
[specs/variant-api/commands | Choice flags use yes and no](../commands/spec.md#requirement-choice-flags-use-yes-and-no)
and SHALL have no short flag. `--symlinks` and `--main-dir` SHALL have no short flag. The MCP tool `variant_init`
SHALL accept `bootstrap`, `symlinks`, `mainDir`, and `miseTrust`, and SHALL NOT require them. When `bootstrap` is
`no` or omitted, `init` SHALL act on the current directory. When `bootstrap` is `yes`, the layout steps of
[Init migrates a root checkout into the workspace layout](#requirement-init-migrates-a-root-checkout-into-the-workspace-layout)
SHALL use that directory as the workspace root, and the file, gitignore, mise, and bun-check steps SHALL run in
`{main}` rather than in the root. When the editor runs it, that directory SHALL be the onboarding directory in
[specs/variant-vscode/onboarding | Init runs in the main checkout](../../variant-vscode/onboarding/spec.md#requirement-init-runs-in-the-main-checkout).
The CLI and the MCP tool SHALL keep using the process working directory. It SHALL return what each
step did: the path of the written file or `null`, whether `.gitignore` and the mise configuration changed, and the detected
values. A `prefix` that is empty or contains a path separator SHALL be refused before anything is written. `symlinks`, `mainDir`, or
`miseTrust` passed while `bootstrap` is `no` SHALL be refused before anything is written, and the error SHALL name
`--bootstrap=yes`.

On the CLI, `--file` and `--mise` (including `--no-file`, `--no-mise`, and a value `yes`, `no`, `true`, `false`, `1` or `0`) SHALL still select the same steps as `--variants-yaml` and `--mise-variant`. The command SHALL print `warning: --file is deprecated; use --variants-yaml` or `warning: --mise is deprecated; use --mise-variant` on standard error. Those old flags SHALL NOT appear in help, docs, completions or the MCP schema. When the old flag and the new flag are both set to different values, the command SHALL fail before it writes anything.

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

- **WHEN** a person runs `variant init --gitignore=no --mise-variant=no`
- **THEN** only `variants.yaml` is written, and each other step can be skipped the same way
- **AND** standard error does not warn about a deprecated flag

#### Scenario: A boolean token skips a step

- **WHEN** a person runs `variant init --gitignore=false`
- **THEN** `.gitignore` is not written
- **AND** standard error does not warn about a deprecated flag

#### Scenario: Deprecated mise flag

- **WHEN** a person runs `variant init --mise=false`
- **THEN** the mise step is skipped
- **AND** standard error contains `warning: --mise is deprecated; use --mise-variant`
- **AND** `variant init --help` does not list `--mise` or `--file`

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

- **WHEN** a person runs `variant init --bootstrap=maybe` or `variant init --bootstrap=yes --mise-trust=maybe`
- **THEN** the command fails naming the flag and the tokens `yes` and `no`, and writes nothing

#### Scenario: Help and tool

- **WHEN** `variant init --help` and the MCP tool list are read
- **THEN** the help lists `--bootstrap`, `--symlinks`, `--main-dir`, and `--mise-trust`, and `--bootstrap` and `--mise-trust` name `yes` and `no`
- **AND** none of those four flags has a short flag
- **AND** `variant_init` offers `bootstrap`, `symlinks`, `mainDir`, and `miseTrust`, none required

### Requirement: Init writes autodetected values

`variant init` SHALL write into `variants.yaml` every value that autodetection resolves for the directory: the `db`
settings found in the Mise or process environment ([specs/tools/mise](../../tools/mise/spec.md)) (Postgres, MySQL and MariaDB, which are written as type
`mysql`, and SQLite), `variant.abbr`, `variant.prefix`, and one entry of `variant.watches` per detected application
with its `kind`, `watch` and, for Vite, `url` (in the `${...}` syntax); the host, port, user, password and database of a server type that the environment gives under the variable names of that type (`POSTGRES_*`, `MYSQL_*`, `MARIADB_*`) are written as references to those variables, and a MySQL database as `${NAME}__${schema}`; `dir` is written only when it differs from the key of the entry. When no
database setting is detected it SHALL write no `db` key at all, so the file leaves the choice to autodetection. Machine-specific paths (`variant.main`,
`variant.root`, the default SQLite file) SHALL NOT be written. The file SHALL begin with the schema header of
[specs/variant-config/core | Schema header](../../variant-config/core/spec.md#requirement-schema-header) followed by a blank line, so a
`variant` command or the extension that loads it afterwards finds nothing to migrate and writes no `variants.yaml~`.
The written file SHALL pass the same validation as any
`variants.yaml`, and loading it SHALL resolve to the same database and watches as the autodetected ones.

#### Scenario: Postgres from mise

- **WHEN** `mise.local.toml` defines `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD` and
  `POSTGRES_DB` as `appdb`
- **THEN** the file has `db.type: postgres`, `host: ${POSTGRES_HOST}`, `port: ${POSTGRES_PORT}`, `user: ${POSTGRES_USER}`, `password: ${POSTGRES_PASSWORD}` and `database: ${POSTGRES_DB}`
- **AND** the file has neither `variant.main` nor `variant.root`
- **AND** the file does not contain the password value

#### Scenario: MariaDB

- **WHEN** the environment defines `MARIADB_HOST` and `MARIADB_DATABASE`
- **THEN** the file has `db.type: mysql`, `host: ${MARIADB_HOST}` and `database: ${MARIADB_DATABASE}__${schema}`

#### Scenario: MySQL database per variant

- **WHEN** the environment defines `MYSQL_HOST`, `MYSQL_USER` and `MYSQL_DATABASE` as `shop`
- **THEN** the file has `db.type: mysql`, `host: ${MYSQL_HOST}`, `user: ${MYSQL_USER}` and `database: ${MYSQL_DATABASE}__${schema}`, so each variant gets its own database named from `shop`

#### Scenario: Nothing detected

- **WHEN** no database setting is detected
- **THEN** the file has no `db` key
- **AND** loading it resolves to the same SQLite database as autodetection without a file

#### Scenario: Schema header first

- **WHEN** init writes `variants.yaml`
- **THEN** its first line is the `yaml-language-server` modeline of the main schema and its second line is blank
- **AND** the "Written by `variant init`" comment follows

#### Scenario: Nothing to migrate afterwards

- **WHEN** init has written `variants.yaml` and a person runs `variant list` in that directory
- **THEN** the command prints no migration message and `variants.yaml~` does not exist

#### Scenario: Watches

- **WHEN** a Vite app in `fe` and a NestJS app in `be` exist
- **THEN** the file has watches `be` and `fe` with their `kind` and autodetected `watch`, `fe` has `url`, and neither
  has `dir`

#### Scenario: Directory differs from the key

- **WHEN** apps exist in `a/web` and `b/web`
- **THEN** the watches are `web` and `web-2` and each has its `dir`

#### Scenario: Round trip

- **WHEN** the written file is loaded
- **THEN** validation passes and the resolved database equals the autodetected one

#### Scenario: Main and root stay resolved

- **WHEN** the written file omits `variant.main` and `variant.root` and a person runs `variant config` in that directory
- **THEN** the printed configuration includes the resolved `variant.main` and `variant.root`

### Requirement: Secrets stay in the environment

`variant init` SHALL NOT write a secret into `variants.yaml`. A `db.password` that autodetection read from an
environment variable (`POSTGRES_PASSWORD`, `MYSQL_PASSWORD`, `MARIADB_PASSWORD`) and a `db.url` read from
`DATABASE_URL` that carries a password SHALL be written as a reference `${NAME}` to that variable. For Postgres, `db.host`, `db.port` and `db.user` that autodetection read from `POSTGRES_HOST`, `POSTGRES_PORT` and `POSTGRES_USER` SHALL also be written as `${NAME}` references, and `db.password` SHALL be written that way whenever `POSTGRES_PASSWORD` is set. `db.database` SHALL be written as the detected name, not as a reference. Each reference
SHALL carry a comment on its line that names where the variable comes from: the path of the mise file that defines it
(its source as specified in [specs/tools/mise](../../tools/mise/spec.md), Variable sources), relative to the `variants.yaml`, such as `# from ../mise.local.toml`, or `# from the
environment` when no file is listed for it. MySQL and MariaDB host, port and user SHALL be written as the detected values. Values that are not secrets and not those Postgres references SHALL be
written as they are.

#### Scenario: Password from mise

- **WHEN** `mise.local.toml` in the parent directory defines `POSTGRES_PASSWORD`
- **THEN** the file has the line `password: ${POSTGRES_PASSWORD} # from ../mise.local.toml` and no value of the
  password

#### Scenario: Postgres connection references

- **WHEN** `mise.local.toml` defines `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER` and `POSTGRES_PASSWORD`
- **THEN** the file has `host: ${POSTGRES_HOST}`, `port: ${POSTGRES_PORT}`, `user: ${POSTGRES_USER}` and `password: ${POSTGRES_PASSWORD}`, each with a `# from` comment naming that file

#### Scenario: URL with credentials

- **WHEN** the environment has `DATABASE_URL=postgres://app:secret@localhost/app`
- **THEN** the file has `url: ${DATABASE_URL} # from the environment` and no part of `secret`

#### Scenario: URL without credentials

- **WHEN** `DATABASE_URL` is `postgres://localhost/app`
- **THEN** the file has that URL as it is

### Requirement: Script watches

`variant init` SHALL write a watch for each directory below the project (and the project directory itself) that has a
`package.json` with a watch-like script and that is not already a Vite or NestJS watch. The watch SHALL have no `kind`
and SHALL have `watch` set to the run command of the package manager followed by the first watch-like script of the
`package.json`, in file order: a script whose name is, or has as a segment separated by `:`, `-`, `_` or `.`, the word
`watch`. A script whose name matches `test` and then later `watch` (`test:watch`, `test-watch`, `test.watch`) SHALL NOT
count. The package manager SHALL be `bun` with a `bun.lock` or `bun.lockb`, `pnpm` with a `pnpm-lock.yaml`, `yarn`
with a `yarn.lock` (in the directory or the project directory), else `npm`. The key SHALL follow the key rule of the
autodetected watches, with `app` for the project directory, which then also gets `dir: .`.

#### Scenario: Plain npm script

- **WHEN** `api/package.json` has the scripts `build` and `watch` and no lockfile exists
- **THEN** the file has the watch `api` with `watch: npm run watch` and no `kind`

#### Scenario: First watch-like script

- **WHEN** the scripts are `build`, `build:watch` and `watch`
- **THEN** the watch runs `npm run build:watch`

#### Scenario: Test watch script

- **WHEN** the scripts are `test:watch` and then `watch`
- **THEN** the watch runs `npm run watch`

#### Scenario: Only a test watch script

- **WHEN** the only watch-like script is `test:watch`
- **THEN** no script watch is written for that package

#### Scenario: Package manager from lockfile

- **WHEN** the directory has a `bun.lock` and a `watch` script
- **THEN** the watch is `bun run watch`

#### Scenario: Already a Vite watch

- **WHEN** a directory is detected as a Vite app and its `package.json` also has a `watch` script
- **THEN** the file has one watch for it, the Vite one

#### Scenario: Project directory

- **WHEN** the project directory's own `package.json` has a `watch` script and nothing else is detected
- **THEN** the file has the watch `app` with `dir: .` and `watch: npm run watch`

### Requirement: Alternatives in same-line comments

Every written setting whose accepted values are a closed set or whose form is constrained SHALL carry, in a comment
on the same line, the other accepted values or the rule: `type` lists the other database types (`sqlite | mysql` after
`postgres`), `kind` lists the other kinds, `ssl` the other boolean, `abbr` and `prefix` state their constraint. The
current value SHALL NOT be repeated in the comment. A comment SHALL NOT change the YAML value.

#### Scenario: Type alternatives

- **WHEN** the file is written for a Postgres database
- **THEN** the line reads `type: postgres # sqlite | mysql`

#### Scenario: Kind alternatives

- **WHEN** a watch of kind `vite` is written
- **THEN** its line reads `kind: vite # nestjs`

#### Scenario: Comments are inert

- **WHEN** the written file is parsed
- **THEN** each commented value equals the value before its `#`

### Requirement: Worktree pattern in .gitignore

`variant init` SHALL append the line `<prefix>*` to the `.gitignore` of the directory, creating the file when absent.
It SHALL NOT add the line when `.gitignore` already has that exact line, and SHALL keep every existing line.

#### Scenario: Created

- **WHEN** no `.gitignore` exists
- **THEN** `.gitignore` is created holding `_v-*`

#### Scenario: Appended

- **WHEN** `.gitignore` holds `node_modules` without a trailing newline
- **THEN** it holds `node_modules` then `_v-*`, each on its own line

#### Scenario: Idempotent

- **WHEN** `.gitignore` already holds `_v-*`
- **THEN** it is not changed and the result says so

### Requirement: Mise step

The `mise` step of `variant init` SHALL augment the Mise configuration of the directory with the CLI as specified in
[specs/tools/mise](../../tools/mise/spec.md) (Augmenting the Mise configuration), report which file it changed or why it changed none, and SHALL NOT
stop the other steps when it fails or when Mise is not found.

#### Scenario: Step reported

- **WHEN** init runs with the defaults and `mise.toml` exists without the CLI
- **THEN** the result names `mise.toml` as changed

#### Scenario: Failure does not stop the others

- **WHEN** the chosen Mise file is not valid TOML
- **THEN** `variants.yaml` and `.gitignore` are still handled and the result names the Mise problem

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

- **WHEN** `variants.yaml` exists and a person runs `variant init --variants-yaml=no`
- **THEN** `.gitignore` and the mise configuration are handled and `variants.yaml` is untouched

#### Scenario: Deprecated file flag

- **WHEN** `variants.yaml` exists and a person runs `variant init --file=false`
- **THEN** `variants.yaml` is untouched
- **AND** standard error contains `warning: --file is deprecated; use --variants-yaml`

#### Scenario: Text output

- **WHEN** init succeeds
- **THEN** the text output names each step with what it did, and `--json` and `--yaml` render the returned result
### Requirement: Bun check

`init` SHALL run the check of [specs/tools/mise | Bun on PATH matches the Bun Mise pins](../../tools/mise/spec.md#requirement-bun-on-path-matches-the-bun-mise-pins) for the directory it acts on, with the process environment, whatever steps are on, and report it in its result as `bun`: a `status` of `matches`, `differs` or `unchecked` (no Mise executable, no Bun pinned, no `bun` on `PATH`, or a failed probe), a one-line `message`, and `hint`, a list of lines that is empty unless the status is `differs`. A `differs` result SHALL carry the same versions, paths and hint lines as the warning. The check SHALL NOT fail `init`, SHALL NOT stop another step and SHALL NOT change any file. The text output of the CLI SHALL show the message and the hint lines, and the editor confirmation SHALL name a difference.

#### Scenario: Differing Bun

- **WHEN** `init` runs in a directory whose Mise pins `bun` 1.4.2 and the first `bun` on `PATH` is 1.3.0
- **THEN** the result has `bun.status` `differs`, a message that names both versions and a non-empty `hint`, and the other steps are done as usual

#### Scenario: Matching Bun

- **WHEN** the first `bun` on `PATH` is the pinned version
- **THEN** `bun.status` is `matches` and `bun.hint` is empty

#### Scenario: Not checkable

- **WHEN** no Mise executable is found
- **THEN** `bun.status` is `unchecked` and `init` succeeds

### Requirement: Init writes the default branch

`variant init` SHALL write `variant.baseBranch` into `variants.yaml` as the default branch it detects for the directory it acts on, by the rules of [specs/variant-config/cfg-settings | Branch naming settings](../../variant-config/cfg-settings/spec.md#requirement-branch-naming-settings): local git state only, no fetch, and the plain branch name. It SHALL write the value also when it is `main`. The line SHALL carry a comment on the same line that names the signal that found it: `from origin/HEAD`, `from init.defaultBranch`, `local branch`, or `checked out`. When no branch is detected (the directory is not in a git repository, or `HEAD` is detached and no candidate exists) `init` SHALL write no `variant.baseBranch`, so the default of the configuration applies. The result SHALL name the written branch as `detected.baseBranch`, `null` when none was written, and the text output SHALL show it. The written file SHALL still pass the validation of any `variants.yaml`.

#### Scenario: Remote default branch

- **WHEN** `refs/remotes/origin/HEAD` points at `origin/develop`, a local `main` also exists, and a person runs `variant init`
- **THEN** the file has `baseBranch: develop # from origin/HEAD`
- **AND** `detected.baseBranch` is `develop`

#### Scenario: Repository with master

- **WHEN** the repository has the local branch `master`, no `main`, no remote and no `init.defaultBranch`
- **THEN** the file has `baseBranch: master # local branch`

#### Scenario: Configured default branch

- **WHEN** `init.defaultBranch` is `trunk`, the local branch `trunk` exists, there is no `origin/HEAD`
- **THEN** the file has `baseBranch: trunk # from init.defaultBranch`

#### Scenario: Repository without commits

- **WHEN** `git init -b trunk` was run and nothing was committed
- **THEN** the file has `baseBranch: trunk # checked out`

#### Scenario: Default branch is main

- **WHEN** the repository's default branch is `main`
- **THEN** the file has `baseBranch: main`

#### Scenario: No git repository

- **WHEN** the directory is not inside a git repository
- **THEN** the file has no `baseBranch` and `detected.baseBranch` is `null`
- **AND** `init` succeeds

#### Scenario: Text output

- **WHEN** init writes `variants.yaml` with a detected branch
- **THEN** the detected line of the text output shows `branch <name>`

#### Scenario: Create works afterwards

- **WHEN** `init` ran in a repository whose only branch is `master` and a person then runs `variant create -s demo`
- **THEN** the worktree is created from `master`

### Requirement: Init writes the detected SQLite file

When the detected database is SQLite, `variant init` SHALL write `db.type: sqlite` and the detected file as `db.database`, exactly as detection resolved it, and SHALL NOT write `db.filename`. A SQLite file that autodetection only defaults, `.cache/variants/${slug}.sqlite`, SHALL NOT be written. The written file SHALL load to the same `db.database` as autodetection without it.

#### Scenario: File from the environment

- **WHEN** `SQLITE_DATABASE` is `./data/app.sqlite`
- **THEN** the file has `db.type: sqlite` and `database: ./data/app.sqlite`
- **AND** the file has no `filename` key
- **AND** loading it resolves `db.database` to the same value as detection without the file

#### Scenario: File from a URL

- **WHEN** `DATABASE_URL` is `sqlite:///var/data/app.sqlite`
- **THEN** the file has `db.type: sqlite` and `database: /var/data/app.sqlite`

#### Scenario: Default file not pinned

- **WHEN** no database setting is detected
- **THEN** the file has no `db` key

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
