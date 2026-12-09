# variant-api bootstrap Specification

## Purpose

`variant bootstrap` sets up the workspace layout for a new project from a git URL: it creates the root folder, clones
the project into it, links the shared files, writes the database placeholders and runs `variant init` in the clone,
so a person starts from the layout the Workspace guide describes without repeating its steps by hand.

## Requirements

### Requirement: Bootstrap command

The system SHALL provide the command `bootstrap` in `variant-api`, reachable as `variant bootstrap --url <git-url>`, as the
library call `bootstrap` and as the MCP tool `variant_bootstrap`, which runs in-process and not through the editor
socket. It SHALL take a required string `url` (the git URL; the CLI flag is `--url`, which is mandatory, and
the command SHALL take no positional argument), the optional strings `branch` (the CLI flag is `--branch`), `root`, `mainDir` (the CLI flag is `--main-dir`), `abbr` and `symlinks`, and the choice
`miseTrust` with the tokens `yes` and `no` (the CLI flag is `--mise-trust`; omitted it is `no`). The CLI flags of `url`
and `miseTrust` SHALL have no short flag, and `--mise-trust` SHALL follow
[specs/variant-api/commands | Choice flags use yes and no](../commands/spec.md#requirement-choice-flags-use-yes-and-no).
It SHALL also take the options of `init` (`prefix`, and the choices `variantsYaml`,
`gitignore`, `miseVariant` and the boolean `force`) with their meaning there, including the deprecated CLI flags
`--file` and `--mise`. The directory it acts in (`{dir}`) is the working directory,
which `-C {dir}` sets for the CLI. It SHALL be a section `basic` command. It SHALL return what each step did: the
`root`, the `main` checkout, the `abbr`, the clone, each symlink, the root Mise file, whether the clone's Mise
configuration was trusted, and the `InitResult` of the init steps. It SHALL change nothing when it refuses.

#### Scenario: Defaults

- **WHEN** a person runs `variant bootstrap --url https://github.com/acme/shop-api.git` in an empty directory
- **THEN** the directory `sa` holds the clone `shop-api`, the symlinks, `mise.local.toml` and nothing else
- **AND** `sa/shop-api` has `variants.yaml` with `variant.abbr: sa` and `.gitignore` with `_v-*`

#### Scenario: Directory option

- **WHEN** a person runs `variant -C /work bootstrap --url git@example.test:acme/shop-api.git`
- **THEN** `/work/sa/shop-api` is the clone
- **AND** nothing is created in the starting directory

#### Scenario: Missing URL

- **WHEN** a person runs `variant bootstrap` without `--url`, or with `--url` and no value
- **THEN** the command fails naming `--url` and creates nothing

#### Scenario: No positional URL

- **WHEN** a person runs `variant bootstrap https://example.test/acme/shop.git`
- **THEN** the CLI fails with `Unexpected argument` and creates nothing

#### Scenario: Registered everywhere

- **WHEN** the command registry, the CLI help and the MCP tool list are read
- **THEN** each names `bootstrap` before `init`
- **AND** the MCP tool `variant_bootstrap` requires `url`
- **AND** `variant bootstrap --help` lists `--url`, `--variants-yaml`, `--gitignore`, `--mise-variant` and `--mise-trust` and names `yes` and `no`
- **AND** that help does not list `--file` or `--mise`

#### Scenario: Invalid trust token

- **WHEN** a person runs `variant bootstrap --url <url> --mise-trust=true`
- **THEN** the CLI accepts the flag as `yes`
- **AND** a token other than `yes`, `no`, `true`, `false`, `1` or `0` is rejected, the error names `--mise-trust`, `yes` and `no`, and nothing is created

#### Scenario: Not routed to the editor

- **WHEN** `bootstrap` runs from the CLI or the MCP server
- **THEN** `variant-api` performs it and the extension socket receives no request

### Requirement: Names of the layout

`{main}` SHALL be `mainDir` when given and else the last path segment of the URL without trailing `/` and without a
`.git` suffix; the latter SHALL be the same for `https://`, `ssh://`, `file://`, `user@host:path` and plain path URLs.
A `mainDir` SHALL be a plain directory name (not empty, not `.` or `..`, no path separator) or be refused. `{abbr}` SHALL be `abbr` when given and
else the abbreviation of `{main}` by the rule of
[specs/variant-config/cfg-settings | Project abbreviation](../../variant-config/cfg-settings/spec.md#requirement-project-abbreviation). An `abbr` that
`variant.abbr` would reject SHALL be refused. `{root}` SHALL be `root` when given and else `{abbr}`; it SHALL be
resolved against `{dir}`. A URL without a last segment SHALL be refused.

#### Scenario: Name from URL

- **WHEN** the URL is `https://github.com/jubr/variant-worktrees.git`, `git@github.com:jubr/variant-worktrees.git` or `/srv/git/variant-worktrees/`
- **THEN** `{main}` is `variant-worktrees` and `{abbr}` is `vw`

#### Scenario: Explicit checkout directory

- **WHEN** a person runs `variant -C ~/jb/priv bootstrap --url https://github.com/oven-sh/bun --abbr bs --main-dir bun-slim --mise-trust yes`
- **THEN** the clone is in `~/jb/priv/bs/bun-slim`, `{main}` is `bun-slim`, and the links point into `bun-slim`
- **AND** nothing is created at `~/jb/priv/bs/bun`

#### Scenario: Abbreviation follows the checkout directory

- **WHEN** a person runs `variant bootstrap --url https://example.test/acme/shop-api.git --main-dir bun-slim`
- **THEN** `{abbr}` and `{root}` are `bs`

#### Scenario: Invalid checkout directory

- **WHEN** a person runs `variant bootstrap --url <url> --main-dir a/b`, `--main-dir ..` or `--main-dir ""`
- **THEN** the command fails naming `mainDir` and creates nothing

#### Scenario: Explicit abbreviation

- **WHEN** a person runs `variant bootstrap --url <url> --abbr shop`
- **THEN** `{root}` is `shop`
- **AND** `variants.yaml` in `{main}` has `variant.abbr: shop`

#### Scenario: Explicit root

- **WHEN** a person runs `variant bootstrap --url <url> --root work/area`
- **THEN** the clone is in `work/area/{main}` and `variants.yaml` still has the abbreviation of `{main}`

#### Scenario: Invalid abbreviation

- **WHEN** a person runs `variant bootstrap --url <url> --abbr Shop`
- **THEN** the command fails naming `abbr` and creates nothing

### Requirement: Clone into the root

`bootstrap` SHALL create `{root}` (with missing parents) and clone the URL into `{root}/{main}` with `git clone`. It
SHALL refuse before creating anything when `{root}/{main}` exists. An existing `{root}` SHALL be kept and used. When
the clone fails, `bootstrap` SHALL remove a `{root}` it created, SHALL leave an existing one as it was and SHALL
fail with the message of git. When `branch` is given, it SHALL clone with `git clone --branch` so that branch or tag is
checked out, and otherwise the default branch of the remote. A `branch` that is empty or starts with `-` SHALL be
refused before anything is created.

#### Scenario: Existing root

- **WHEN** `{root}` exists and holds other files and `{root}/{main}` does not exist
- **THEN** the clone is added and the other files are untouched

#### Scenario: Branch

- **WHEN** a person runs `variant bootstrap --url <url> --branch master`
- **THEN** the clone has `master` checked out
- **AND** without `--branch` it has the default branch of the remote

#### Scenario: Unknown or invalid branch

- **WHEN** the remote has no `--branch` of that name
- **THEN** the command fails with the message of git and removes a root it created
- **AND** a `--branch` that is empty or starts with `-` fails naming `branch` and creates nothing

#### Scenario: Existing checkout

- **WHEN** `{root}/{main}` exists
- **THEN** the command fails naming that path and changes nothing

#### Scenario: Clone fails

- **WHEN** the URL cannot be cloned and `{root}` did not exist
- **THEN** the command fails with the git message
- **AND** `{root}` does not exist afterwards

### Requirement: Symlinks into the checkout

`bootstrap` SHALL link each name of `symlinks` from `{root}/<name>` to `{main}/<name>` as a relative symbolic link.
`symlinks` is a comma-separated list of names and defaults to `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md`;
whitespace around a name is ignored, an empty list creates no link. A name that is empty, `.`, `..` or has a path
separator SHALL be refused before anything is created. A name that does not exist in the clone SHALL be reported as
`missing` and linked to nothing, and the event that says so SHALL be at level `debug` when the name is from the default list and at level `warn` when `symlinks` was given (also when it equals the default). A name whose `{root}/<name>` already exists (also as a dangling link) SHALL be reported
as `exists` and left as it is.

#### Scenario: Default links

- **WHEN** the clone has `.agents`, `AGENTS.md` and `CONTRIBUTING.md` and no other default name
- **THEN** `{root}/.agents` links to `{main}/.agents`, and `AGENTS.md` and `CONTRIBUTING.md` likewise
- **AND** `.vscode` and `CLAUDE.md` are reported `missing` and not created
- **AND** a `debug` event names each of them and no `warn` event is emitted

#### Scenario: Custom list

- **WHEN** a person runs `variant bootstrap --url <url> --symlinks AGENTS.md,docs`
- **THEN** only those names are linked

#### Scenario: Explicit name that is missing

- **WHEN** a person runs `variant bootstrap --url <url> --symlinks AGENTS.md,docs` and the clone has no `docs`
- **THEN** `docs` is reported `missing` and not created
- **AND** a `warn` event names `docs` and `{main}`

#### Scenario: No links

- **WHEN** a person runs `variant bootstrap --url <url> --symlinks ""`
- **THEN** no link is created

#### Scenario: Existing destination

- **WHEN** `{root}/AGENTS.md` exists
- **THEN** it is not changed and the result reports `AGENTS.md` as `exists`

#### Scenario: Main is found through the link

- **WHEN** `{main}` has an `AGENTS.md` and `bootstrap` ran
- **THEN** the configuration loaded in `{main}` resolves `variant.root` to `{root}`

#### Scenario: Unsafe name

- **WHEN** a person runs `variant bootstrap --url <url> --symlinks ../x`
- **THEN** the command fails naming the entry and creates nothing

### Requirement: Mise file of the root

`bootstrap` SHALL write `{root}/mise.local.toml` with an `[env]` table that sets `POSTGRES_HOST`, `POSTGRES_PORT`,
`POSTGRES_DB` (to `{abbr}`), `POSTGRES_USER` and `POSTGRES_PASSWORD` to placeholders the person replaces, and a comment
that says so and that the file is not for git. The password placeholder SHALL be no real secret. An existing
`{root}/mise.local.toml` SHALL be left as it is and reported `exists`. `bootstrap` SHALL mark that file as trusted
for Mise when it wrote it. Trusting the configuration of the clone is the separate decision `miseTrust`. The file SHALL be written before the init
steps, so that `variants.yaml` references its variables.

#### Scenario: Placeholders written

- **WHEN** `bootstrap` ran
- **THEN** `{root}/mise.local.toml` defines the five `POSTGRES_*` variables
- **AND** `variants.yaml` in `{main}` has `host: ${POSTGRES_HOST}`, `password: ${POSTGRES_PASSWORD} # from ../mise.local.toml` and the other references

#### Scenario: Existing file kept

- **WHEN** `{root}/mise.local.toml` already exists
- **THEN** it is not changed and the result reports it as `exists`

### Requirement: Warning about temporary directories

`mise trust` does not work in a temporary directory. When `{root}` is a known temporary directory or below one
(`/tmp`, `/private/tmp`, `/var/tmp`, `/var/folders`, the system temporary directory, also through a symlink),
`bootstrap` SHALL log one `warn` event that names `{root}`, says that `mise trust` does not work there and that the Mise
files stay untrusted, and says to bootstrap outside a temporary directory or trust them by hand. It SHALL log that
event once, whatever `miseTrust` is, and SHALL NOT refuse or change any other step. It SHALL log nothing of the kind
for another directory.

#### Scenario: Temporary directory

- **WHEN** `bootstrap` runs with `{root}` below `/tmp`
- **THEN** one `warn` event names `{root}` and `mise trust`
- **AND** the clone, links, Mise file and init steps are made as usual

#### Scenario: Other directory

- **WHEN** `bootstrap` runs with `{root}` below the home directory
- **THEN** no such event is logged

### Requirement: Init steps in the checkout

After the clone, the links and the Mise file, `bootstrap` SHALL run the steps of
[specs/variant-api/init](../init/spec.md) in `{main}` with `prefix`, `file`, `gitignore`, `mise` and `force`, with
`variant.abbr` written as `{abbr}`, and SHALL return the result of `init` as `init`. When the clone already has a
`variants.yaml` or `variants.yml` and `force` is not set, the file step SHALL be skipped instead of refusing and the
result SHALL say so. With `miseTrust` `yes`, `bootstrap` SHALL run `mise trust --all` in `{main}` after the clone and
before the init steps, and SHALL report the configuration as trusted; it SHALL NOT install any tool. With `miseTrust`
`no`, which is the default, it SHALL trust nothing of the clone and report that. When Mise then refuses the
configuration of the clone as untrusted and so stops the init steps, `bootstrap` SHALL fail, name the directory, the
flag `--mise-trust=yes`, `mise trust` and the command `variant -C {main} init` to run afterwards, and keep what it
created. A failing `mise trust` SHALL fail `bootstrap` with Mise's message and keep what it created.

#### Scenario: Inherited options

- **WHEN** a person runs `variant bootstrap --url <url> --prefix wt- --mise-variant=no`
- **THEN** the file has `variant.prefix: wt-`, `.gitignore` gains `wt-*` and the Mise step is skipped

#### Scenario: Repository with a configuration

- **WHEN** the clone contains `variants.yaml` and a person runs `variant bootstrap --url <url>`
- **THEN** that file is unchanged, the other steps run and the result reports the file step as skipped

#### Scenario: Forced

- **WHEN** the clone contains `variants.yaml` and a person runs `variant bootstrap --url <url> --force`
- **THEN** the file is replaced by the autodetected one

#### Scenario: Untrusted Mise configuration

- **WHEN** the clone has a `mise.toml` that Mise does not trust and a person runs `variant bootstrap --url <url>`
- **THEN** the command fails naming `{main}`, `--mise-trust=yes`, `mise trust` and `variant -C {main} init`
- **AND** the clone, the links and `mise.local.toml` stay

#### Scenario: Trust requested

- **WHEN** the clone has a `mise.toml` and a person runs `variant bootstrap --url <url> --mise-trust=yes`
- **THEN** `mise trust --all` runs in `{main}` before the init steps and the init steps succeed
- **AND** the result reports the Mise configuration of the clone as trusted
- **AND** no tool is installed

#### Scenario: Trust declined

- **WHEN** a person runs `variant bootstrap --url <url> --mise-trust=no` and the clone has no Mise configuration
- **THEN** the result reports the clone configuration as not trusted and the init steps run
### Requirement: Text and structured output

The text output SHALL be printed while the steps run, each line when its step starts and in the present tense, and
SHALL NOT repeat a summary at the end. It SHALL start with `Bootstrap {root}` and the aligned lines `abbr:`,
`git source:` (the URL, with the user info of an HTTP URL, or a password of another one, replaced by `***`) and
`git checkout:` (`{main} at {branch}`; without `--branch` the branch is the default branch of the remote, asked for with
`git ls-remote --symref`, and `the default branch` when the remote does not say). From the `git checkout:` line on,
every path SHALL be relative to `{dir}` (so it starts with `{root}/` for the default layout, such as `bs/bun-slim`),
except that the `Initializing` line names the full path of `{main}`; a path outside `{dir}` stays absolute. Then, in order, `Cloning {url} into {main}`;
one line per symlink (`Linking {path} to {target}`, `Skipping {name}: not in the checkout`, or
`Skipping {name}: {path} exists`); `Writing {file} with placeholders to replace` or `Keeping {file}: it exists`;
`Trusting {file}` when it trusts the Mise file it wrote; `Trusting the Mise configuration of {main}` or
`Not trusting the Mise configuration of {main} (--mise-trust=no)`; `Initializing {main}` (the full path) and then the lines of the init
steps as `init` prints them, relative again and without its own heading. Nothing is printed when `bootstrap` refuses before it starts, and
a failing step leaves the lines printed so far. The library SHALL report the same steps, before they run, to an optional
`onProgress` callback. `--json` and `--yaml` SHALL print only the returned result, once, at the end.

#### Scenario: Text output

- **WHEN** `bootstrap` succeeds
- **THEN** the lines appear in the order above, each before its step runs
- **AND** `git checkout:` shows the default branch of the remote, such as `bs/bun-slim at master`, and no path below the heading but the `Initializing` line is absolute
- **AND** the output has no `Bootstrapped` or `Initialized` summary

#### Scenario: Credentials hidden

- **WHEN** the URL is `https://user:secret@example.test/o/a.git`
- **THEN** the lines show `https://***@example.test/o/a.git` and never `secret`

#### Scenario: JSON output

- **WHEN** a person runs `variant bootstrap --url <url> --json`
- **THEN** the output is the result with `root`, `main`, `abbr`, `symlinks`, `miseLocal`, `miseTrust` and `init`
- **AND** no progress line is printed
