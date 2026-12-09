# variant-api/init Specification

## Purpose

`variant init` bootstraps a project for Variant: it writes a `variants.yaml` from what autodetection finds, keeps the
worktree directories out of git and augments the mise configuration with the CLI, so a person starts from a working file instead of a
blank one.

## Requirements

### Requirement: Init command

The system SHALL provide the command `init` in `variant-api`, reachable as `variant init` and as the MCP tool
`variant_init`, which runs in-process and not through the editor socket. It SHALL take an optional string `prefix`
(default `_v-`) and a boolean `force`. The library options that turn a step off SHALL stay the booleans `file`
(write `variants.yaml`), `gitignore` (add the worktree pattern to `.gitignore`) and `mise` (augment the mise
configuration with the CLI), each defaulting to true. The CLI and the MCP tool SHALL take those steps as the choices
`variantsYaml` (`--variants-yaml`), `gitignore` (`--gitignore`) and `miseVariant` (`--mise-variant`), each `yes` or
`no`. Omitted, the step stays on. `yes` SHALL map to the library boolean true and `no` to false. The CLI SHALL also
accept `true` and `1` as `yes`, and `false` and `0` as `no`, without a warning. Help, docs, completions and the MCP
schema SHALL list `yes` and `no` only. It SHALL act on the current directory. When the editor runs it, that directory
SHALL be the onboarding directory in
[specs/variant-vscode/onboarding | Init runs in the main checkout](../../variant-vscode/onboarding/spec.md#requirement-init-runs-in-the-main-checkout).
The CLI and the MCP tool SHALL keep using the process working directory. It SHALL return what each
step did: the path of the written file or `null`, whether `.gitignore` and the mise configuration changed, and the detected
values. A `prefix` that is empty or contains a path separator SHALL be refused before anything is written.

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
still run when the file step is skipped.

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
