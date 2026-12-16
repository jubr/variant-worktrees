# variant-config/core Specification

## Purpose

The configuration package validates workspace settings, discovers database
connections, and resolves runtime and worktree locations for variant commands.

## Requirements

### Requirement: variants.yaml schema

The system SHALL validate `variants.yaml` against a JSON schema at parse time. A key that the schema does not define (an extra property) SHALL NOT fail validation: it SHALL be ignored and reported as a warning that names the file and the path of the key. Every other violation (a wrong type, a value out of range, a missing required key, a failed cross-field rule) SHALL fail validation, and its errors SHALL be reported together with the warnings. The warnings SHALL be part of the resolved configuration. `db.port` SHALL be a positive integer or a string. A string of digits, and a string that is a single `${NAME}` template, SHALL pass validation. When the environment variable named by that template is a positive integer, the resolved `db.port` SHALL be that integer. A string that is neither digits nor a single `${NAME}` template, and a template whose variable is set to a value that is not a positive integer, SHALL fail validation with the expected type. The published JSON schema for `variants.yaml` SHALL accept both an integer and a string for `db.port`.

#### Scenario: Valid config file
- **WHEN** a workspace has `variants.yaml` with `db.host`, `db.port`, `db.user`, `db.password`, and `db.database` keys
- **THEN** the parser returns a typed config object

#### Scenario: Missing required field
- **WHEN** `variants.yaml` omits `db.host` from an explicit non-SQLite database config
- **THEN** validation throws an error with the field name and location

#### Scenario: Invalid type
- **WHEN** `db.port` is the string `"not-a-number"`
- **THEN** validation throws an error with the expected type

#### Scenario: Port from a variable

- **WHEN** `variants.yaml` sets `db.port: ${POSTGRES_PORT}` and `POSTGRES_PORT` is `5432`
- **THEN** loading succeeds and the resolved `db.port` is `5432`

#### Scenario: Published schema allows a string port

- **WHEN** the published JSON schema for `variants.yaml` is read
- **THEN** `db.port` accepts an integer and a string

#### Scenario: Extra property warns
- **WHEN** `variants.yaml` sets `db.colour: red` next to valid settings
- **THEN** loading succeeds, the resolved configuration has no `colour` and carries one warning that names `db.colour`

#### Scenario: Extra property next to an error
- **WHEN** `variants.yaml` sets `db.colour: red` and `db.port: "abc"`
- **THEN** loading fails with the error for `db.port`, and the warning for `db.colour` is reported with it

#### Scenario: Warnings reach the user
- **WHEN** a user runs a `variant` command and `variants.yaml` has an extra property
- **THEN** stderr shows a line starting `warning:` that names the file and the key, and the command runs as usual

### Requirement: Connection config autodetection

The system SHALL detect connection config from mise environment values, then process environment values, with explicit config taking precedence.

#### Scenario: Mise env detected
- **WHEN** `mise.local.toml` defines `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`
- **THEN** the config builder loads those values into `db.*` fields

#### Scenario: Environment fallback
- **WHEN** `mise.local.toml` is absent and `process.env.POSTGRES_HOST` exists
- **THEN** the config builder uses environment values

#### Scenario: Explicit override
- **WHEN** `variants.yaml` has `db.host = "custom.host"` and mise env has `POSTGRES_HOST = "auto.host"`
- **THEN** resulting `config.db.host` is `"custom.host"`

### Requirement: Config CLI command

The system SHALL provide a `variant config` command that prints the resolved configuration. The default text SHALL be a YAML document of that configuration, including values the loaded file did not set: built-in defaults, autodetection, and environment variables. The printed document SHALL include `db` and `variant`, and SHALL include the resolved `variant.main` and `variant.root` when those paths are known, including when `variants.yaml` omits both keys. `--json` SHALL print that same document as JSON and `--yaml` SHALL print it as YAML, both without origin comments and without color. A password SHALL be `***` in text, JSON, and YAML.

An origin comment SHALL be one of:

- `# from <path>` when a file sets the value. `<path>` SHALL be that file relative to the process cwd, using `/` separators. A file inside the cwd SHALL start with `./`. A file outside it SHALL start with `..`.
- `# from env <NAME>` when environment variable `<NAME>` supplies the printed value, including a `${NAME}` in the loaded file whose variable is set
- `# autodetect <reason>` when the value is discovered and the loaded file does not set it. `<reason>` SHALL be one word: `watch`, `config`, or `connection`
- `# autodetect from <source>` when a discovered value has a source the key does not already name. `variant.abbr` SHALL use the main directory's base name in quotes. `variant.main` SHALL use `AGENTS.md` when a parent `AGENTS.md` symlink decides it, and `` `git rev-parse --git-common-dir` `` when the git common directory decides it. `variant.root` SHALL use `AGENTS.md` when that symlink puts it somewhere other than `variant.main`
- `# default` when a built-in default supplies a key the loaded file omits

A comment that only repeats its key SHALL be omitted. That includes `runtime`, and `variant.main` or `variant.root` when the path is only the directory of the loaded file. An array item written in the loaded file SHALL use that file's origin, the same as the key that holds the array. The printed document SHALL omit `source`. The loaded object SHALL still expose `source` to library callers.

A `${NAME:-fallback}` whose variable is unset SHALL be commented as the loaded file, because the fallback text is in that file. The worktree file SHALL NOT be merged with the main file: keys come from the one file that was loaded.

A mapping or sequence SHALL carry the comment for the origin of that key. A descendant whose origin equals that comment SHALL NOT be commented. A descendant whose origin differs SHALL be commented on its own line. A key whose every descendant shares one origin SHALL carry that comment on the key line only. Stripping the comments and any color SHALL leave YAML that parses to the same value as `--json`.

When stdout is a terminal and `NO_COLOR` is unset, the text SHALL be colored in yq's YAML roles and SHALL otherwise be the same characters. A mapping key SHALL be cyan (`ESC[36m`). A string SHALL be green (`ESC[32m`). A number or a boolean SHALL be bright magenta (`ESC[95m`). A comment SHALL be bright black (`ESC[90m`). Null, `[]`, `{}`, colons, and sequence dashes SHALL NOT be colored. `ESC` is the byte `0x1B`, and `ESC[0m` SHALL restore the default after each colored span. When stdout is not a terminal, or `NO_COLOR` is set, the text SHALL contain no ANSI sequence. `--json` and `--yaml` SHALL contain no ANSI sequence.

#### Scenario: Print detected config

- **WHEN** a user runs `variant config` with cwd at the directory of `variants.yaml`, that file omits `variant.prefix` and sets no `db`, and `POSTGRES_HOST` is `db.example`
- **THEN** stdout is the resolved configuration as YAML, including `db` and `variant`
- **AND** `prefix` is `_v-` and `# default` is the comment on that line or on an ancestor that covers it
- **AND** the `host` line is `db.example` commented `# from env POSTGRES_HOST`

#### Scenario: Main file

- **WHEN** cwd is the directory of the main `variants.yaml`, that file sets `variant.prefix: _work-`, and the process is not using a worktree file
- **THEN** the `variant` line is commented `# from ./variants.yaml`
- **AND** the `prefix` line is `_work-` and has no origin comment

#### Scenario: Worktree file

- **WHEN** cwd is a variant worktree whose own `variants.yaml` sets `variant.prefix: _wt-` and the main file sets `variant.prefix: _main-`
- **THEN** the `variant` line is commented `# from ./variants.yaml` and `prefix` is `_wt-` with no origin comment
- **AND** the text does not contain `_main-`

#### Scenario: Main file from a worktree cwd

- **WHEN** cwd is a variant worktree that has no `variants.yaml`, and the loaded file is `variants.yaml` in the parent directory
- **THEN** a value set in that file is covered by the comment `# from ../variants.yaml`

#### Scenario: Same origin on the parent

- **WHEN** cwd is the directory of `variants.yaml` and that file sets `chatRenamer.trigger` and `chatRenamer.renameExistingDays` and no other `chatRenamer` key
- **THEN** the `chatRenamer` line is commented `# from ./variants.yaml`
- **AND** the `trigger` and `renameExistingDays` lines have no origin comment

#### Scenario: Override on the child

- **WHEN** cwd is the directory of `variants.yaml`, that file sets `variant.prefix` to a literal and `variant.baseBranch` to `${VARIANT_BASE}`, and `VARIANT_BASE` is `develop`
- **THEN** the `variant` line is commented `# from ./variants.yaml`
- **AND** the `prefix` line has no origin comment
- **AND** the `baseBranch` line is commented `# from env VARIANT_BASE`

#### Scenario: Autodetected watch

- **WHEN** `variant.watches` is absent and a searched subdirectory contains Vite configuration
- **THEN** that watch's key line is commented `# autodetect watch`
- **AND** the lines under that key have no origin comment

#### Scenario: Resolved main and root

- **WHEN** `variants.yaml` sets neither `variant.main` nor `variant.root`, the directory is a git checkout, and a user runs `variant config`
- **THEN** the `main` line includes `# autodetect from` and `git rev-parse --git-common-dir`
- **AND** the `root` line has no origin comment when `root` is that same path
- **AND** `variant config --json` includes both paths and omits `source`

#### Scenario: Variable written in the file

- **WHEN** `variants.yaml` sets `db.host: ${POSTGRES_HOST}` and `POSTGRES_HOST` is `db.example`
- **THEN** the `host` line is `db.example` commented `# from env POSTGRES_HOST`

#### Scenario: Fallback written in the file

- **WHEN** cwd is the directory of `variants.yaml`, that file sets `db.host: ${DB_HOST:-127.0.0.1}`, and `DB_HOST` is unset
- **THEN** `host` is `127.0.0.1`
- **AND** `# from ./variants.yaml` is the comment on the `host` line or on the `db` line that covers it
- **AND** the `host` line contains no `# from env`

#### Scenario: Terminal colors

- **WHEN** stdout is a terminal, `NO_COLOR` is unset, and the text prints a string value and a number
- **THEN** the key is wrapped in `ESC[36m` and `ESC[0m`, the string in `ESC[32m` and `ESC[0m`, the number in `ESC[95m` and `ESC[0m`, and the origin comment in `ESC[90m` and `ESC[0m`

#### Scenario: Pipe has comments and no color

- **WHEN** stdout is not a terminal
- **THEN** the text contains the origin comments and no ANSI sequence
- **AND** parsing that YAML yields the same value as `variant config --json`

#### Scenario: NO_COLOR

- **WHEN** stdout is a terminal and `NO_COLOR` is set
- **THEN** the text contains the origin comments and no ANSI sequence

#### Scenario: Machine formats stay plain

- **WHEN** a user runs `variant config --json` or `variant config --yaml`
- **THEN** stdout has no ANSI sequence and no origin comment

#### Scenario: Redacted password keeps its origin

- **WHEN** the password is `hunter2`, supplied by the loaded file or by `POSTGRES_PASSWORD`
- **THEN** text, JSON, and YAML show `***` and do not contain `hunter2`
- **AND** the text includes `# from ./variants.yaml` or `# from env POSTGRES_PASSWORD` for that source, on the password line or on an ancestor that covers it

#### Scenario: Validation error reporting
- **WHEN** a user runs `variant config` and `variants.yaml` is invalid
- **THEN** stderr shows the validation error and the exit code is 1

### Requirement: Runtime watch discovery

The system SHALL use explicitly configured runtime watches when present and otherwise discover Vite or NestJS watches by searching subdirectories from the directory containing `variants.yaml`.

#### Scenario: Explicit watches take precedence
- **WHEN** `variants.yaml` defines `variant.watches`
- **THEN** runtime commands use those watches without filesystem autodetection

#### Scenario: Vite watch autodetected
- **WHEN** `variant.watches` is absent and a searched subdirectory contains Vite configuration
- **THEN** the config includes that subdirectory as a Vite watch

#### Scenario: NestJS watch autodetected
- **WHEN** `variant.watches` is absent and a searched subdirectory contains NestJS configuration
- **THEN** the config includes that subdirectory as a NestJS watch

### Requirement: Worktree configuration file

When the process working directory is inside a variant worktree, and that worktree directory contains `variants.yaml` or `variants.yml`, that file SHALL be the loaded configuration. A variant worktree is a git worktree that is not the primary checkout, or a directory under the variant root whose name starts with the resolved prefix. The search SHALL NOT leave that worktree to use an ancestor file or the file reached through an `AGENTS.md` symlink. When that file defines `variant.watches`, those watches SHALL be the resolved watches and watch autodetection SHALL NOT run. When the worktree directory contains neither file, discovery SHALL keep its existing ancestor walk and `AGENTS.md` fallback.

#### Scenario: Worktree file wins

- **WHEN** `/work/_v-demo/variants.yaml` defines `variant.watches.api` and `variant.watches.spa`, `/work/app/variants.yaml` defines no watches, and the process working directory is `/work/_v-demo`
- **THEN** the loaded file is `/work/_v-demo/variants.yaml`
- **AND** the resolved watches are `api` and `spa` from that file

#### Scenario: Parent symlink does not redirect

- **WHEN** the process working directory is `/work/_v-demo`, `/work/_v-demo/variants.yaml` exists, and `/work/AGENTS.md` is a symlink into `/work/app`
- **THEN** the loaded file is `/work/_v-demo/variants.yaml` and not `/work/app/variants.yaml`

#### Scenario: Subdirectory of the worktree

- **WHEN** the process working directory is `/work/_v-demo/server` and `/work/_v-demo/variants.yaml` exists
- **THEN** the loaded file is `/work/_v-demo/variants.yaml`

#### Scenario: No file in the worktree

- **WHEN** `/work/_v-demo` has no `variants.yaml` and `/work/app/variants.yaml` is the file an `AGENTS.md` symlink in `/work` names
- **THEN** discovery uses that existing fallback and loads `/work/app/variants.yaml`

#### Scenario: Explicit watches are not autodetected

- **WHEN** the loaded worktree file defines `variant.watches` and the primary checkout's file does not
- **THEN** the resolved watches are the worktree file's watches and are not `bun run dev` or `bun run start:dev` taken from the primary checkout

### Requirement: Variant worktree root resolution

The system SHALL resolve two directories for the `<prefix><slug>` worktrees (default prefix `_v-`): the main tree `variant.main`, the main git checkout the worktrees are made from, and the root `variant.root`, the directory that holds them. `variant.main` SHALL be the configured path, resolved relative to `variants.yaml`; else the directory of the real file that a parent `AGENTS.md` symlink targets; else the git common (carrying) directory containing the real `AGENTS.md`, or the git common root without one; else the directory of `variants.yaml`. `variant.root` SHALL be the configured path, resolved relative to `variants.yaml`; else the directory that holds a parent `AGENTS.md` symlink whose real target lies in the main tree (`<parent>/_v-foo`); else the main tree (`./_v-foo`). Both SHALL be carried, resolved, in the loaded configuration.

#### Scenario: Explicit variant root
- **WHEN** `variants.yaml` defines `variant.root`
- **THEN** the configured path, resolved relative to `variants.yaml`, is used as the worktree base

#### Scenario: Explicit variant main
- **WHEN** `variants.yaml` defines `variant.main: ../app`
- **THEN** the resolved `variant.main` is that path resolved relative to `variants.yaml`
- **AND** an absent `variant.root` is then the main tree, unless a parent `AGENTS.md` symlink targets it

#### Scenario: Parent AGENTS symlink
- **WHEN** the parent directory `/work` of `variants.yaml` contains an `AGENTS.md` symlink targeting `/work/app/AGENTS.md`, and `variant.main` and `variant.root` are absent
- **THEN** `variant.main` is `/work/app`, `variant.root` is `/work`, and the worktree of slug `foo` is `/work/_v-foo`

#### Scenario: Symlink read from a linked worktree
- **WHEN** `variants.yaml` is read from the linked worktree `/work/_v-bar` and `/work/AGENTS.md` is a symlink into the main tree `/work/app`
- **THEN** `variant.main` is `/work/app` and `variant.root` is `/work`

#### Scenario: Git carrying directory fallback
- **WHEN** `variant.main` and `variant.root` are absent and no parent `AGENTS.md` symlink exists
- **THEN** `variant.main` is the git common or carrying directory, and `variant.root` is the same directory, so the worktree of slug `foo` is `<main>/_v-foo`

#### Scenario: Symlink into another tree
- **WHEN** `variant.main` is `/work/app` and a parent `AGENTS.md` symlink targets a file outside `/work/app`
- **THEN** the symlink is ignored and `variant.root` is `/work/app`

#### Scenario: Not a git checkout
- **WHEN** `variants.yaml` is not in a git checkout and has no parent `AGENTS.md` symlink
- **THEN** `variant.main` and `variant.root` are the directory of `variants.yaml`

### Requirement: Watch URL

The system SHALL accept an optional `url` string on any entry of `variant.watches`: a URL template that may contain the placeholders `${slug}`, `${abbr}` (the resolved `variant.abbr`) and `${port}`, for example `http://${slug}.${abbr}.localhost:${port}`. `url` SHALL NOT be an empty string. The key `open` on a watch SHALL fail validation. A Vite watch found by autodetection SHALL carry the default template `http://${slug}.${abbr}.localhost:${port}`; a detected NestJS watch and an explicit watch carry only what they set. The system SHALL offer a function that returns the template of a watch with all placeholders replaced, or nothing when the watch has no template. This change does not launch the URL.

#### Scenario: Open template accepted

- **WHEN** a watch of kind `vite` or `nestjs` sets `url: http://${slug}.vw.localhost:${port}`
- **THEN** loading succeeds and the resolved watch carries that exact string

#### Scenario: Empty open template

- **WHEN** a watch sets `url: ""`
- **THEN** loading the configuration fails validation

#### Scenario: Former key refused

- **WHEN** a watch sets `open: http://${slug}.vw.localhost:${port}`
- **THEN** loading succeeds, the key is ignored and one warning names it

#### Scenario: Autodetected Vite watch

- **WHEN** `variant.watches` is absent and a searched subdirectory contains Vite configuration
- **THEN** the detected watch carries the default `url` template, and a detected NestJS watch carries none

#### Scenario: Placeholders replaced

- **WHEN** the URL of a watch with the default template is requested for slug `add-auth`, the abbreviation is `vw` and the watch's port is 62060
- **THEN** the result is `http://add-auth.vw.localhost:62060`

#### Scenario: Abbreviation placeholder in an explicit template

- **WHEN** a watch sets `url: http://${abbr}-${slug}.localhost:${port}`, the abbreviation is `otc`, the slug is `demo` and the port is 62060
- **THEN** the result is `http://otc-demo.localhost:62060`

### Requirement: Watch env

The system SHALL accept an optional `env` object on any entry of `variant.watches` with two optional settings: `sourceFile`, the path of an environment file relative to the watch's `dir` that is copied for a variant to `<worktree>/<dir>/<sourceFile>` and amended with that variant's values, and `overrides`, a map of templated values for the watch's commands and for that copy when it is created. A `sourceFile` that is absolute or climbs out of the watch directory SHALL fail validation. Unknown keys of `env`, a map of values directly under `env`, and the former watch keys `dotenv`, `dotenvSource` and `envAlways` SHALL be ignored with a warning. The system SHALL offer a function that returns the amended text for a watch: the source file's lines with each given variable replaced in place and each missing one appended, other lines and comments kept, and values holding whitespace or `#` quoted. When the source file is missing, `<sourceFile>.example` SHALL be the source; when that is missing too, the source SHALL count as empty. The function SHALL return nothing for a watch without `env.sourceFile`. This change does not write the copy.

#### Scenario: Dotenv accepted

- **WHEN** a watch sets `env: { sourceFile: .env, overrides: { PORT: "${port}" } }`
- **THEN** loading succeeds and the resolved watch carries both

#### Scenario: Former keys refused

- **WHEN** a watch sets `dotenv: .env`, `dotenvSource: ~/fe.env` or `envAlways: { A: b }`, or sets `env: { PORT: "${port}" }` without `sourceFile` and `overrides`
- **THEN** loading succeeds, none of those keys takes effect and one warning names each

#### Scenario: Source file outside the watch

- **WHEN** a watch sets `env.sourceFile` to `../.env` or `/etc/app.env`
- **THEN** loading the configuration fails validation

#### Scenario: Existing variable replaced

- **WHEN** the source holds `PORT=3000` and `# keep`, and the variant values are `PORT=62061` and `POSTGRES_SCHEMA=v_demo`
- **THEN** the amended text is `PORT=62061`, `# keep` and `POSTGRES_SCHEMA=v_demo`, in that order

#### Scenario: Example file as source

- **WHEN** `.env` does not exist and `.env.example` holds `PORT=3000`, and the variant values are `PORT=62061`
- **THEN** the amended text is `PORT=62061`

#### Scenario: Missing source

- **WHEN** neither the source file nor its `.example` exists
- **THEN** the amended text holds only the variant values

#### Scenario: No dotenv

- **WHEN** the watch has no `env.sourceFile`
- **THEN** nothing is returned

### Requirement: Local runtime state

The system SHALL keep a variant's operational state in `<variant>/.cache/variant/state.yaml` and a dump of the resolved runtime detection in `<variant>/.cache/variant/runtime.yaml`. `<variant>` is the worktree directory, or the main checkout when the slug is `main`. The system SHALL NOT write `variants.local.yaml` or `.cache/variants/<slug>.yaml`.

`state.yaml` SHALL hold only `slug`, `createdAt`, `dir`, `type`, `target`, and, when known, `mode` (`up` or `watch`), `log`, and `watches`. `createdAt` and each watch `startedAt`, when present, SHALL match `YYYY-MM-DD_HH:MM:SS`: a zero-padded local date, an underscore, and a zero-padded 24-hour time, with no timezone suffix. `watches` SHALL be a record keyed by watch key; each entry holds optional `port`, `pid`, `url` and `startedAt`. `state.yaml` SHALL NOT hold a database password or a watch command. `runtime.yaml` SHALL hold the resolved detection written whenever operational state is written: the resolved database settings, the resolved watches (directory, command, port, pid and url), and the configuration path. A database password MAY be present in `runtime.yaml`.

Both files SHALL be written only when their serialized content would change. An unchanged write SHALL leave the file and its modification time alone. A missing `state.yaml` SHALL mean no operational state for that directory, except the legacy read below. The repository SHALL git-ignore `.cache/`.

A recoverable problem while reading `state.yaml`, `runtime.yaml`, a legacy `variants.local.yaml`, or a legacy `.cache/variants/<slug>.yaml` SHALL NOT fail the read and SHALL NOT fail the command that triggered it. An unknown key SHALL be ignored and SHALL produce one warning `<file>: unknown key <path>`, the same text as an unknown key in `variants.yaml`. A value that fails validation SHALL be dropped, the smallest failing value only, and its siblings SHALL be kept; that drop SHALL produce one warning that names the file and the path. A file that cannot be read or is not YAML SHALL contribute no operational state and SHALL produce one warning that names the file. A `state.yaml` that exists but cannot be used SHALL NOT fall through to a legacy file. Each warning SHALL be part of the resolved configuration. The `variant` command SHALL print it on standard error as one line starting `warning:` and SHALL still run. Standard output SHALL NOT contain that warning.

When `state.yaml` is absent, the system SHALL still read a `variants.local.yaml` in that directory, and a `.cache/variants/<slug>.yaml` whose slug is that variant, and SHALL NOT write either legacy file. A `runtime.instances` record in a legacy file SHALL be read as `watches`. Every `${NAME}` in a string of a legacy file SHALL be replaced by the environment variable `NAME` when the file is read; an unset variable leaves the template unchanged, and a `db.port` that is then not numeric SHALL be left out of the resolved state and SHALL produce a warning that names the file and the path.

#### Scenario: State read

- **WHEN** `.cache/variant/state.yaml` sets `slug: demo` and `watches.fe.port: 62060`
- **THEN** the resolved operational state carries slug `demo` and an `fe` port of 62060

#### Scenario: Runtime read

- **WHEN** `.cache/variant/state.yaml` sets `slug: demo` and `watches.fe.port: 62060`
- **THEN** the resolved operational state carries slug `demo` and an `fe` port of 62060

#### Scenario: Created time read

- **WHEN** `state.yaml` sets `createdAt: 2026-11-04_12:22:05`
- **THEN** the resolved operational state carries that `createdAt`

#### Scenario: Start time read

- **WHEN** `state.yaml` sets `watches.fe.startedAt: 2026-11-04_12:30:00`, `pid: 123` and a `url`
- **THEN** the resolved `fe` watch carries that `startedAt`, `pid` and `url`

#### Scenario: Detection dump

- **WHEN** a watch is recorded for slug `demo`
- **THEN** `runtime.yaml` in that variant directory holds the resolved database settings, the watch command, and the configuration path

#### Scenario: Write on change

- **WHEN** the operational state is written twice with the same content
- **THEN** the second write leaves the modification time of `state.yaml` unchanged

#### Scenario: Log path read

- **WHEN** `state.yaml` sets `log: /work/_v-demo/variants.watch.log`
- **THEN** the resolved operational state carries that `log`

#### Scenario: No state file

- **WHEN** a variant directory has no `.cache/variant/state.yaml` and no legacy file
- **THEN** that directory contributes no operational state

#### Scenario: No local file

- **WHEN** no `state.yaml` and no legacy file exist
- **THEN** the resolved configuration has no runtime state

#### Scenario: Database port from the environment

- **WHEN** a legacy `runtime.db.port` is `'${POSTGRES_PORT}'` and `POSTGRES_PORT` is `5433`
- **THEN** the resolved port is 5433

#### Scenario: Unset environment variable

- **WHEN** a legacy `runtime.db.port` is `'${POSTGRES_PORT}'` and `POSTGRES_PORT` is unset
- **THEN** the resolved state has no port for that database

#### Scenario: Reused database schema

- **WHEN** `state.yaml` sets `type: postgres` and `target: v_demo`
- **THEN** they validate
- **AND** a `port` of `-1` in a legacy `runtime.db` is omitted, the rest of that database block is kept, and one warning names the file and `runtime.db.port`

#### Scenario: Invalid local file

- **WHEN** `state.yaml` sets `slug: demo`, `watches.fe.pid` is `0`, and `watches.fe.startedAt` is not `YYYY-MM-DD_HH:MM:SS`
- **THEN** loading succeeds, slug `demo` is kept, that `pid` and `startedAt` are omitted, and one warning names each path

#### Scenario: Writing the runtime section

- **WHEN** operational state is written for a variant
- **THEN** `state.yaml` holds that state and `variants.local.yaml` is not created

#### Scenario: Legacy file still read

- **WHEN** a variant directory has no `state.yaml` and has `variants.local.yaml` with `runtime.slug: demo` and `runtime.watches.fe.port: 62060`
- **THEN** the resolved operational state carries slug `demo` and an `fe` port of 62060
- **AND** the read does not create `variants.local.yaml` or change it

#### Scenario: Legacy instances record

- **WHEN** a legacy `variants.local.yaml` sets `runtime.instances.fe.port: 62060` and no `runtime.watches`, and `state.yaml` is absent
- **THEN** the resolved operational state carries a `watches` record with an `fe` port of 62060

#### Scenario: Invalid state file

- **WHEN** `state.yaml` sets `slug: demo`, `watches.fe.port: 62060`, and an unknown key `colour`
- **THEN** loading succeeds, the resolved state has slug `demo` and port 62060 and no `colour`, and one warning is `<file>: unknown key colour`

#### Scenario: Old paths are not written

- **WHEN** create or watch records state for slug `demo`
- **THEN** `.cache/variant/state.yaml` exists in the variant directory and `variants.local.yaml` is not created

#### Scenario: Unknown key in the detection dump

- **WHEN** `state.yaml` is valid and `runtime.yaml` holds an unknown key
- **THEN** the operational state from `state.yaml` is kept and one warning names that key in `runtime.yaml`

#### Scenario: Unreadable operational file

- **WHEN** `state.yaml` exists and is not YAML, and a legacy `variants.local.yaml` in the same directory has a runtime slug
- **THEN** that directory contributes no operational state, one warning names `state.yaml`, and the legacy file is not read

#### Scenario: Operational warning reaches the user

- **WHEN** a user runs a `variant` command and `state.yaml` has an unknown key beside valid settings
- **THEN** stderr shows a line starting `warning:` that names the file and the key, standard output does not contain `warning:`, and the command runs as usual

### Requirement: Variant name prefix

The system SHALL accept an optional `variant.prefix` in `variants.yaml`, a non-empty string without path separators, that starts every name derived from a variant slug (`<prefix><slug>`): worktree directories today, and other per-variant names such as database schemas later. The prefix SHALL carry its own leading character and connector, for example `_v-`, so no consumer inserts a separator. When absent it SHALL default to `_v-`. The default SHALL be defined in `variant-config`. The resolved configuration SHALL always carry the prefix. The system SHALL also offer a lightweight reader that returns only the prefix for a directory, without resolving database settings, and returns `_v-` when no configuration file exists or the file cannot be read or is invalid.

#### Scenario: Default prefix

- **WHEN** `variants.yaml` does not define `variant.prefix`
- **THEN** the resolved prefix is `_v-`

#### Scenario: Custom prefix

- **WHEN** `variants.yaml` defines `variant.prefix: _work-`
- **THEN** the resolved prefix is `_work-`

#### Scenario: Invalid prefix

- **WHEN** `variant.prefix` is empty or contains `/`
- **THEN** loading the configuration fails validation

#### Scenario: Reading only the prefix

- **WHEN** the lightweight reader is called for a directory below a `variants.yaml` that defines `_work-`
- **THEN** it returns `_work-` without requiring any database settings

#### Scenario: No configuration

- **WHEN** the lightweight reader is called and no `variants.yaml` exists above the directory
- **THEN** it returns `_v-`

### Requirement: Chat renamer section

The system SHALL accept an optional top-level `chatRenamer` section in `variants.yaml` that carries the full set of options of `chat-renamer-config`: `trigger`, `hookScope`, `activationPatterns`, `worktreePrefixes`, `renameExistingDays` and `titleEventPromptLines`, each optional and validated by the schema owned by `chat-renamer-config`. Unknown keys inside the section SHALL be ignored with a warning. The system SHALL offer a lightweight reader that returns only this section for a directory, and an empty section when no configuration file exists or the file cannot be read or is invalid.

#### Scenario: Section with every option

- **WHEN** `variants.yaml` sets all six `chatRenamer` options to valid values
- **THEN** loading succeeds and the section is available unchanged

#### Scenario: Invalid option

- **WHEN** `chatRenamer.renameExistingDays` is `-1`
- **THEN** loading the configuration fails validation

#### Scenario: Invalid prompt line limit

- **WHEN** `chatRenamer.titleEventPromptLines` is `0`
- **THEN** loading the configuration fails validation

#### Scenario: Unknown option

- **WHEN** `chatRenamer` contains a key that is not one of the options
- **THEN** loading succeeds, the key is ignored and one warning names it

#### Scenario: Reading only the section

- **WHEN** the lightweight reader is called for a directory below a `variants.yaml` that sets `chatRenamer.renameExistingDays: 30`
- **THEN** it returns `{ renameExistingDays: 30 }` without requiring any database settings

#### Scenario: No configuration

- **WHEN** the lightweight reader is called and no `variants.yaml` exists above the directory
- **THEN** it returns an empty section

### Requirement: Example configuration

The package SHALL ship `variants.example.yaml` next to `variants.yaml.schema.json`, specifying every option of the schema with an illustrative default and listing alternatives in end-of-line comments. The example SHALL validate against the schema, and a test SHALL fail when the schema holds an option the example omits. The package is not required to ship `variants.local.example.yaml`.

#### Scenario: Example validates

- **WHEN** `variants.example.yaml` is parsed and validated
- **THEN** validation succeeds

#### Scenario: Example covers the schema

- **WHEN** an option is added to the schema and not to the example
- **THEN** the coverage test fails and names the missing option

### Requirement: Example project

The repository SHALL ship a runnable example project in `example/`, outside the workspace packages: a Vite app `fe`, a NestJS app `be` that uses SQLite and ships `be/.env.example`, a seed script, a `variants.yaml` that lists both as watches (`url` on `fe`, `env.sourceFile` on `be`) with a seed command and SQLite settings, a `be/Dockerfile`, a multi-stage `fe/Dockerfile` that builds the app and serves it from `nginx:alpine` with `/api/` proxied to the `be` container, and a `mise.toml` that declares the tools needed (`bun`) and names the `variant` CLI as `packslip:jubr/variant-worktrees`, either as an active tool or in a commented-out line, because inside this repository the CLI comes from the workspace. That `mise.toml` SHALL carry a `min_version` that has the `packslip:` backend, and SHALL pin `bun` to exactly the version that the `mise.toml` of the repository root pins. Each watch of its `variants.yaml` SHALL have an `install` command that runs `bun install`, so provisioning installs dependencies in the directory of every watch. Its dev servers SHALL keep the console across rebuilds, so the output of several watches stays readable in one terminal: the Vite configuration sets `clearScreen: false`, the `be` watch command passes `--no-clear-screen` to `bun --watch`, and the `be` `tsconfig.json` sets `preserveWatchOutput`. The README of the example SHALL say that `example/` is not a git checkout of its own when it lies inside a larger checkout, so `variant` run there makes worktrees of the whole parent checkout, and that a standalone try-out needs the example moved into a clean git repository or `git init .` in it. The test suites SHALL use this project as their fixture: the configuration of `variant-config` SHALL be loaded from it, its autodetected watches SHALL equal its explicit ones, and its seed script SHALL run against a variant database created by `variant-api`.

#### Scenario: Example configuration loads

- **WHEN** the configuration is loaded from `example/`
- **THEN** it validates and lists watches `fe` (Vite, `url`) and `be` (NestJS, `env.sourceFile`)

#### Scenario: Container files present

- **WHEN** the configuration of `example/` is loaded
- **THEN** every `container.dockerfile` of its watches names an existing file, and the `fe` Dockerfile has a `FROM nginx:alpine` stage

#### Scenario: Autodetection agrees

- **WHEN** watches are autodetected in `example/`
- **THEN** their kinds and directories equal those of the explicit watches

#### Scenario: Seed runs on a variant database

- **WHEN** `variant-api` creates variant `demo` from a copy of the example and the seed script runs with the variant's database in `SQLITE_DATABASE`
- **THEN** the database holds the seeded rows

#### Scenario: Dev servers keep the console

- **WHEN** the example's Vite configuration, `be` watch script and `be` `tsconfig.json` are read
- **THEN** `clearScreen` is `false`, the script passes `--no-clear-screen` and `preserveWatchOutput` is `true`

#### Scenario: Tools in mise.toml

- **WHEN** `example/mise.toml` is read
- **THEN** its other active tools are exactly `bun`, and `packslip:jubr/variant-worktrees` appears as an active tool or in a commented-out line
- **AND** its `min_version` is at least the first Mise release with the `packslip:` backend

#### Scenario: Bun pin follows the repository

- **WHEN** `example/mise.toml` and the `mise.toml` of the repository root are read
- **THEN** both pin `bun` to the same exact version

#### Scenario: Each watch installs

- **WHEN** the configuration is loaded from `example/`
- **THEN** the `install` of the `be` watch and of the `fe` watch each runs `bun install`
- **AND** a provision of a worktree without `node_modules` in a watch directory runs that watch's `install` in that directory

#### Scenario: README names the git checkout limit

- **WHEN** `example/README.md` is read
- **THEN** it says that `example/` is not a git checkout of its own inside this repository, that worktrees are made of the parent checkout, and that a standalone try-out needs a clean git repository or `git init .`

### Requirement: Main .vscode directory

`resolveMainVscodeDir` SHALL return the absolute path of the main checkout `.vscode` directory for a start directory. It SHALL NOT create that directory and SHALL NOT append a socket file name. A `.vscode` directory inside a `_v-*` worktree SHALL NOT be the result. A nested package `.vscode` that has no `settings.json` SHALL NOT be the result when the main checkout `.vscode` contains `settings.json`.

#### Scenario: Path for the main checkout

- **WHEN** resolution starts at `/work/vw/variant-worktrees`
- **THEN** the result is `/work/vw/variant-worktrees/.vscode`

#### Scenario: Package .vscode is skipped

- **WHEN** `/work/vw/variant-worktrees/packages/variant-vscode/.vscode/launch.json` exists and that `.vscode` directory has no `settings.json`
- **AND** `/work/vw/variant-worktrees/.vscode/settings.json` exists
- **AND** resolution starts at `/work/vw/variant-worktrees/packages/variant-vscode`
- **THEN** the result is `/work/vw/variant-worktrees/.vscode`

### Requirement: Linked checkout container

When a start directory sits under a container whose `AGENTS.md` is a symlink to the main checkout, resolution SHALL use that symlink target's `.vscode` directory. A `.vscode` directory on the container that symlinks at the main checkout's `.vscode` SHALL be the same directory. A `.vscode` directory inside a `_v-*` worktree SHALL NOT be the result, including when that worktree directory contains `settings.json`.

#### Scenario: Worktree under a symlink container

- **WHEN** `/work/vw/.vscode` symlinks to `/work/vw/variant-worktrees/.vscode`
- **AND** `/work/vw/AGENTS.md` symlinks to `/work/vw/variant-worktrees/AGENTS.md`
- **AND** `/work/vw/_v-lib-ipc` contains `variants.yaml` and its own `.vscode/settings.json`
- **AND** resolution starts at `/work/vw/_v-lib-ipc`
- **THEN** the result is `/work/vw/variant-worktrees/.vscode`

#### Scenario: Nested directory in the worktree

- **WHEN** the layout is the symlink container above and resolution starts at `/work/vw/_v-lib-ipc/packages/variant-api`
- **THEN** the result is `/work/vw/variant-worktrees/.vscode`

#### Scenario: Start at the container

- **WHEN** the layout is the symlink container above and resolution starts at `/work/vw`
- **THEN** the result is `/work/vw/variant-worktrees/.vscode`

#### Scenario: Start inside the main checkout

- **WHEN** the layout is the symlink container above and resolution starts at `/work/vw/variant-worktrees`
- **THEN** the result is `/work/vw/variant-worktrees/.vscode`

### Requirement: Single repo holding worktrees

When the directory that contains the `_v-*` worktrees also contains the real `AGENTS.md`, resolution SHALL return that directory's `.vscode`. A `.vscode` directory inside a worktree SHALL NOT be the result, including when it contains `settings.json`.

#### Scenario: Worktree under a single repo

- **WHEN** `/work/AGENTS.md` is a regular file
- **AND** `/work/_v-lib-ipc` contains `variants.yaml` and its own `.vscode/settings.json`
- **AND** resolution starts at `/work/_v-lib-ipc`
- **THEN** the result is `/work/.vscode`

#### Scenario: Nested directory in a single-repo worktree

- **WHEN** the layout is the single repo above and resolution starts at `/work/_v-lib-ipc/packages/variant-api`
- **THEN** the result is `/work/.vscode`

#### Scenario: Start at the single repo root

- **WHEN** the layout is the single repo above and resolution starts at `/work`
- **THEN** the result is `/work/.vscode`

### Requirement: Legacy configuration is read under the current names

When `variants.yaml` or `variants.local.yaml` uses a name of an earlier version, loading SHALL read it under the current name in memory and SHALL NOT write anything. The renames are `variant.instances` to `variant.watches` and `runtime.instances` to `runtime.watches`; the setting `variant.reservedPorts` is dropped. When the old and the new key are both present the new one SHALL win and the old one SHALL be dropped. Each such change SHALL produce a migration notice (the file, the old and the new name) that is part of the resolved configuration, and SHALL NOT produce an unknown-key warning. The system SHALL offer a function that returns the text of a file with those changes applied, keeping comments, key order and layout, and returns nothing when the file needs no change. The offered function SHALL NOT touch the file system.

#### Scenario: Legacy watches record

- **WHEN** `variants.yaml` sets `variant.instances: { fe: { kind: vite } }`
- **THEN** loading succeeds, the resolved configuration has the watch `fe`, carries one migration notice and has no warning for `instances`

#### Scenario: Both names present

- **WHEN** `variants.yaml` sets both `variant.instances` and `variant.watches`
- **THEN** the watches of `variant.watches` are used and the notice says that `variant.instances` was ignored

#### Scenario: Former reserved ports dropped

- **WHEN** `variants.yaml` sets `variant.reservedPorts: [3000]`
- **THEN** loading succeeds, the resolved configuration carries a notice that the setting was dropped, and it has no warning for it

#### Scenario: Text rewritten with comments kept

- **WHEN** the rewrite function gets a file whose `variant.instances` line carries a trailing comment
- **THEN** the returned text names `watches` instead, with that comment and every other line unchanged

#### Scenario: Current file needs no change

- **WHEN** the rewrite function gets a file that uses only current names
- **THEN** it returns nothing

### Requirement: Schema header

A `variants.yaml` SHALL begin with a `yaml-language-server` modeline that names the JSON schema of the file, so editors offer completion and validation: `# yaml-language-server: $schema=https://github.com/jubr/variant-worktrees/raw/refs/heads/main/packages/variant-config/variants.yaml.schema.json`, followed by a blank line. `.cache/variant/state.yaml` and `.cache/variant/runtime.yaml` SHALL NOT carry that modeline. The system SHALL NOT create `variants.local.yaml`. A `variants.yaml` without any `$schema` modeline SHALL count as needing a migration: the function that returns the migrated text (see `Legacy configuration is read under the current names`) is joined by a function that adds the header, and the file migration of the `variant` command and the extension SHALL add it under the same rules as a rename. Loading SHALL NOT write the header and SHALL NOT report it as a migration notice of the resolved configuration. An empty file, a file of comments only and a file that is not a YAML mapping SHALL NOT get a header.

#### Scenario: Cache files have no modeline

- **WHEN** the system writes `.cache/variant/state.yaml` where none exists
- **THEN** the file does not begin with a `yaml-language-server` modeline

#### Scenario: New local state file

- **WHEN** the system writes `.cache/variant/state.yaml` where none exists
- **THEN** the file does not begin with a `yaml-language-server` modeline

#### Scenario: Existing schema line kept

- **WHEN** a `variants.yaml` begins with `# yaml-language-server: $schema=./mine.json`
- **THEN** that line is still the first line afterwards and no second schema line is added

#### Scenario: Header added to a file without one

- **WHEN** the migration processes a `variants.yaml` that has no `$schema` modeline
- **THEN** the modeline of the main schema and a blank line are placed above the first line

#### Scenario: Own schema line left alone

- **WHEN** a `variants.yaml` begins with `# yaml-language-server: $schema=./packages/variant-config/variants.yaml.schema.json`
- **THEN** the migration changes nothing

#### Scenario: Nothing to annotate

- **WHEN** the file is empty, holds only comments or is invalid YAML
- **THEN** no header is added

### Requirement: Interpolation in every setting

The system SHALL accept `${NAME}` and `${NAME:-default}` (the environment) and, in settings that belong to a variant,
the placeholders `${slug}`, `${abbr}`, `${schema}`, `${storage}`, `${worktree}`, `${url}`, `${port}` and
`${<key>.port}` in every string value of `variants.yaml`, except values that are regular expressions
(`variant.steps[].filterLinesRegex` and `chatRenamer.activationPatterns`). The values SHALL be expanded where they are
used, including `db` (environment references only), commands (`watch`, `up`, `install`, `seed`, steps), `env`, `url`,
`dir` and `preRm`. `NAME` SHALL be read as specified in [specs/tools/mise](../../tools/mise/spec.md) (Environment read through Mise). Placeholder names win over environment
names of the same spelling. A default MAY hold a placeholder: `${SECRET:-local-${slug}}`. A reference to a variable that
is set nowhere and has no default SHALL fail with an error that names the setting and the variable; so SHALL a variant
placeholder in a setting that has no variant (such as `db`). `$${` SHALL stand for a literal `${`, for text that a
shell must see. The syntax `{{...}}` is the former one (see the legacy requirement below).

#### Scenario: Password from mise

- **WHEN** `variants.yaml` has `db.password: ${POSTGRES_PASSWORD}` and mise defines `POSTGRES_PASSWORD = "s3"`
- **THEN** the resolved `db.password` is `s3`

#### Scenario: Process environment

- **WHEN** Mise does not define `DATABASE_URL` and the process environment does
- **THEN** `db.url: ${DATABASE_URL}` resolves to that value

#### Scenario: Default

- **WHEN** `db.host` is `${DB_HOST:-127.0.0.1}` and `DB_HOST` is set nowhere
- **THEN** the resolved host is `127.0.0.1`

#### Scenario: Unset variable

- **WHEN** `db.password` is `${MISSING}` and `MISSING` is set nowhere
- **THEN** using the database fails naming `db.password` and `MISSING`

#### Scenario: Placeholder in a command

- **WHEN** a watch sets `watch: bun run dev --port ${port}` with port 62061
- **THEN** the command that runs is `bun run dev --port 62061`

#### Scenario: Default with a placeholder

- **WHEN** a step env value is `${JWT_SECRET:-local-${slug}}` for `demo` and `JWT_SECRET` is unset
- **THEN** the value is `local-demo`

#### Scenario: Placeholder without a variant

- **WHEN** `db.schema` is `${slug}`
- **THEN** using the database fails naming `db.schema` and `slug`

#### Scenario: Literal for the shell

- **WHEN** a command is `echo $${HOME}`
- **THEN** the command that runs is `echo ${HOME}`

#### Scenario: Regular expressions untouched

- **WHEN** `filterLinesRegex` is `^price: ${PRICE}$` and `PRICE` is set nowhere
- **THEN** the regular expression is used as written and no error occurs

### Requirement: Legacy template syntax

The system SHALL read `{{...}}` placeholders and environment templates of `variants.yaml` and `variants.local.yaml` as
their `${...}` forms (`{{slug}}` as `${slug}`, `{{NAME:-x}}` as `${NAME:-x}`, a nested `{{A:-{{slug}}}}` as
`${A:-${slug}}`) and SHALL treat each file that contains them as migrated: it produces a migration notice, and the
function that returns the migrated text of a file, with its comments and layout kept, SHALL also rewrite them. This is
the mechanism of "Legacy configuration is read under the current names"; the file is written only by the callers
named there. Text of a value that does not have a placeholder shape SHALL stay as it is.

#### Scenario: Former placeholder

- **WHEN** a watch sets `url: http://{{slug}}.{{abbr}}.localhost:{{port}}`
- **THEN** loading succeeds, the URL renders as with `${slug}`, `${abbr}` and `${port}`, and one migration notice names the file

#### Scenario: Former nested default

- **WHEN** a value is `{{SECRET:-local-{{slug}}}}`
- **THEN** the migrated text is `${SECRET:-local-${slug}}`

#### Scenario: Rewrite

- **WHEN** the migrated text of a file with `PORT: '{{port}}'` is requested
- **THEN** it holds `PORT: '${port}'` and every other character is unchanged

#### Scenario: Local runtime state

- **WHEN** `variants.local.yaml` has `runtime.db.port: '{{POSTGRES_PORT}}'`
- **THEN** it resolves as `${POSTGRES_PORT}` and the file is a migration candidate

### Requirement: MariaDB detection

The system SHALL autodetect MariaDB as the `mysql` type: a `DATABASE_URL` that starts with `mariadb`, and the
variables `MARIADB_HOST`, `MARIADB_PORT`, `MARIADB_USER`, `MARIADB_PASSWORD` and `MARIADB_DATABASE`, read like their
`MYSQL_` counterparts. When both a `MYSQL_` and a `MARIADB_` variable of one setting exist, the `MYSQL_` one SHALL win.
Postgres still SHALL be detected before MySQL and MariaDB, and those before SQLite.

#### Scenario: MariaDB URL

- **WHEN** `DATABASE_URL` is `mariadb://app@localhost/app`
- **THEN** the detected type is `mysql` and the URL is kept

#### Scenario: MariaDB variables

- **WHEN** mise defines `MARIADB_HOST`, `MARIADB_USER` and `MARIADB_DATABASE`
- **THEN** the detected `db` is `mysql` with that host and user, and `database` is the value of `MARIADB_DATABASE` followed by `__${schema}`

#### Scenario: MySQL wins

- **WHEN** `MYSQL_HOST=a` and `MARIADB_HOST=b` are both set
- **THEN** the detected host is `a`

### Requirement: The variant root is a workspace

When the starting directory is not a git checkout and it holds an `AGENTS.md` symlink whose target is a real file inside a git checkout that contains `variants.yaml`, that directory SHALL be the variant root and that checkout SHALL be `variant.main`. The loaded configuration SHALL be the real `variants.yaml` in that checkout. The start SHALL NOT need a `variants.yaml` in the variant root. `variant.root` SHALL be that directory when it is not set in the file.

#### Scenario: Root with no variants.yaml

- **WHEN** `/work` is not a git checkout, `/work` has no `variants.yaml`, `/work/AGENTS.md` is a symlink to `/work/app/AGENTS.md`, and `/work/app/variants.yaml` is a real file that does not set `variant.main` or `variant.root`
- **THEN** the configuration loaded from `/work` is `/work/app/variants.yaml`
- **AND** `variant.main` is `/work/app` and `variant.root` is `/work`

#### Scenario: Main checkout is unchanged

- **WHEN** configuration is loaded from `/work/app` in that layout
- **THEN** the loaded file is `/work/app/variants.yaml` and `variant.main` is `/work/app`

### Requirement: A variants.yaml symlink in the variant root is an anti-pattern

A `variants.yaml` or `variants.yml` that is a symbolic link in the variant root SHALL NOT be the loaded configuration. The loaded file SHALL be the real `variants.yaml` in the main checkout, as in the requirement above. The resolved configuration SHALL carry a warning that names the symlink's path and says that a `variants.yaml` symlink in the variant root is an anti-pattern. A real `variants.yaml` file in the variant root SHALL still be the configuration, with no such warning.

#### Scenario: Symlink is skipped and warned

- **WHEN** `/work/variants.yaml` is a symlink to `/work/app/variants.yaml` and `/work/AGENTS.md` is a symlink into `/work/app`
- **THEN** the loaded file is the real `/work/app/variants.yaml`
- **AND** the warnings name `/work/variants.yaml` and say it is an anti-pattern

#### Scenario: Real file is not a warning

- **WHEN** `/work/variants.yaml` is a real file and not a symlink
- **THEN** that file is the configuration and the warnings do not call it an anti-pattern

### Requirement: Example be records events

The example `be` app SHALL record what happens to it in the SQLite database named by `SQLITE_DATABASE`. It SHALL create the table `events` when the table is absent, with an integer primary key `id`, a text timestamp `at`, a text `kind` and a text `detail`, so that no seed or migration is needed before it starts. It SHALL insert one row of kind `startup` when it begins listening, and one row of kind `request` for every HTTP request it answers, whatever the path, whose `detail` holds the method, the URL and the response status. When `SQLITE_DATABASE` is unset it SHALL use `./example.sqlite`. It SHALL print one line to stdout when it opens the database, `sqlite: opened <path>` with the path it opened, so the log of a watch shows which file the variant uses. Rows already in the table, and the `notes` table of the seed, SHALL be left as they are.

#### Scenario: Table created on first start

- **WHEN** `be` starts with `SQLITE_DATABASE` naming a file that does not exist
- **THEN** the file holds a table `events` and one `startup` row

#### Scenario: Opened database in the log

- **WHEN** `be` starts with `SQLITE_DATABASE` set to `/work/.cache/variant/demo.sqlite`
- **THEN** its stdout holds the line `sqlite: opened /work/.cache/variant/demo.sqlite`

#### Scenario: Existing database

- **WHEN** `be` starts with `SQLITE_DATABASE` naming a seeded database whose `events` table already has rows
- **THEN** the old rows are still there, a new `startup` row follows them, and `notes` is unchanged

#### Scenario: Request recorded

- **WHEN** a client requests `GET /api` and `GET /missing`
- **THEN** `events` gains a `request` row with detail `GET /api 200` and one with detail `GET /missing 404`

### Requirement: Repository variants.yaml runs the example

The `variants.yaml` at the repository root SHALL be committed and SHALL list the `be` and `fe` apps of the example
project as the watches `example-be` and `example-fe`. Each watch SHALL receive its own variant port in `PORT` through `env.overrides` with the value `${port}`, and `example-fe`
SHALL receive the port of `example-be` of the same variant in `VARIANT_API_PORT` with the value `${example-be.port}`. The
example `fe` app SHALL define the script `app:watch` and the example `be` app the script `server:watch`; each starts the
app serving on `PORT` and rebuilding when its sources change, and neither app SHALL define the former names `dev` or
`start:dev`. In the root `variants.yaml`, `example-fe` SHALL run `bun run app:watch` and `example-be` SHALL run `bun run server:watch`;
the `fe` and `be` watches of `example/variants.yaml` SHALL run the same commands. The root file SHALL validate against the `variants.yaml` schema.

#### Scenario: Ports per watch

- **WHEN** the configuration is loaded from the repository root
- **THEN** the watches `example-be` and `example-fe` both set `PORT` to `${port}`, and `example-fe` sets `VARIANT_API_PORT` to `${example-be.port}`

#### Scenario: Watch commands

- **WHEN** the configuration is loaded from the repository root, and from `example/`
- **THEN** the frontend watch (`example-fe`, or `fe` in `example/`) runs `bun run app:watch` and the backend watch (`example-be`, or `be`) runs `bun run server:watch`

#### Scenario: Scripts renamed

- **WHEN** the `package.json` of `example/fe` and `example/be` are read
- **THEN** `example/fe` defines `app:watch` and no `dev`, and `example/be` defines `server:watch`, containing `--no-clear-screen`, and no `start:dev`

#### Scenario: Two variants side by side

- **WHEN** two variants of the repository run their watches at once
- **THEN** each frontend watch listens on the port of its own variant and proxies `/api` to the backend watch of that variant

### Requirement: SQLite database file

For the `sqlite` type `db.database` SHALL be the database file of a variant: a full path, absolute or relative, that MAY contain the placeholder `${slug}` for the slug of the variant. The resolved configuration SHALL carry it as written, so `${slug}` stays in the value, and it is the one variant placeholder that `db` accepts; any other variant placeholder in `db.database`, and every one in another `db` setting, SHALL still fail naming the setting. A relative path is resolved per variant against the directory of that variant, as `variant-api` does. When no setting names a file, `db.database` SHALL be `.cache/variants/${slug}.sqlite`, both when the type was autodetected and when `db.type: sqlite` is set without `database`, and an explicit one SHALL NOT read the environment for it. An explicit `db.database` SHALL win over every detected value.

Environment detection SHALL stay as it is: `SQLITE_DATABASE` and `SQLITE_PATH` select the type. Both SHALL be read as `db.database`, `SQLITE_DATABASE` first, and neither SHALL be read as another field. A `DATABASE_URL` that starts with `sqlite:` SHALL yield the file it names as `db.database`: `sqlite:///<absolute path>` is that absolute path, and `sqlite:<path>`, `sqlite:./<path>` and `sqlite://<path>` are relative paths. `variant config` SHALL comment a `database` from the environment `# from env <NAME>` and the default `# default`.

#### Scenario: Default file

- **WHEN** `variants.yaml` sets no `db` and the environment has no database setting
- **THEN** `config.db.type` is `sqlite` and `config.db.database` is `.cache/variants/${slug}.sqlite`
- **AND** `variant config` comments the `database` line `# default`

#### Scenario: Explicit sqlite without a file

- **WHEN** `variants.yaml` has `db.type: sqlite` and no `database`
- **THEN** `config.db.database` is `.cache/variants/${slug}.sqlite`, and no environment is read

#### Scenario: Explicit file

- **WHEN** `variants.yaml` has `db.type: sqlite` and `db.database: abc.sqlite`
- **THEN** `config.db.database` is `abc.sqlite`, whatever the process cwd is

#### Scenario: Environment file

- **WHEN** `SQLITE_PATH` is `/tmp/app.sqlite` and `variants.yaml` sets no `db`
- **THEN** `config.db.type` is `sqlite` and `config.db.database` is `/tmp/app.sqlite`
- **AND** `config.db.filename` does not exist
- **AND** `variant config` comments the `database` line `# from env SQLITE_PATH`

#### Scenario: Both variables

- **WHEN** `SQLITE_DATABASE` is `a.sqlite` and `SQLITE_PATH` is `b.sqlite`
- **THEN** `config.db.database` is `a.sqlite`

#### Scenario: File in a connection URL

- **WHEN** `DATABASE_URL` is `sqlite:///var/data/app.sqlite`
- **THEN** `config.db.type` is `sqlite` and `config.db.database` is `/var/data/app.sqlite`

#### Scenario: Slug placeholder stays

- **WHEN** `variants.yaml` has `db.database: data/${slug}.sqlite`, or `SQLITE_DATABASE` is that value
- **THEN** `config.db.database` is `data/${slug}.sqlite`
- **AND** `db.database: ${abbr}/${slug}.sqlite` fails and names `db.database` and `abbr`

#### Scenario: Explicit file wins

- **WHEN** `variants.yaml` has `db.database: ./mine.sqlite` and `SQLITE_DATABASE` is `/tmp/app.sqlite`
- **THEN** `config.db.database` is `./mine.sqlite`

### Requirement: db.filename is read as db.database

The setting `db.filename` of an earlier version SHALL be read as `db.database` under the same rules as the other renames of "Legacy configuration is read under the current names": loading reads it in memory, writes nothing, produces a migration notice (the file, `db.filename` and `db.database`) and no unknown-key warning, the function that returns the migrated text keeps comments, key order and layout, and the file migration of the `variant` command and the extension rewrites it. When both are present `db.database` SHALL win and `db.filename` SHALL be dropped, with a notice. A `filename` in `.cache/variant/runtime.yaml` SHALL be read as `database` the same way. The JSON schema of `variants.yaml` SHALL NOT list `filename`.

#### Scenario: Former filename

- **WHEN** `variants.yaml` sets `db: { type: sqlite, filename: data/app.db }`
- **THEN** loading succeeds, `config.db.database` is `data/app.db`, one migration notice names `db.filename` and `db.database`, and there is no warning for `filename`

#### Scenario: Both names present

- **WHEN** `variants.yaml` sets `db.filename: old.db` and `db.database: new.sqlite`
- **THEN** `config.db.database` is `new.sqlite` and the notice says `db.filename` was ignored

#### Scenario: Text rewritten with comments kept

- **WHEN** the rewrite function gets a file whose `db.filename` line carries a trailing comment
- **THEN** the returned text names `database` instead, with that comment and every other line unchanged

### Requirement: The database type is db.type

The database type SHALL be the setting `db.type` (`postgres`, `mysql` or `sqlite`) and the key `type` of `state.yaml`, of `runtime.yaml` and of the variant records. A file of an earlier version that names it differently SHALL be read as `type` without a migration notice, without a warning and without a message on the console or in the editor. The rewrite of `variants.yaml` SHALL rename the key with its comments and layout kept, under the same conditions as the other renames, and SHALL drop the former key when `type` exists. The documentation SHALL NOT name the former key.

#### Scenario: Former key read silently

- **WHEN** `variants.yaml` sets `db: { dialect: sqlite }`
- **THEN** loading succeeds, `config.db.type` is `sqlite`, and there is no migration notice and no warning

#### Scenario: Former key rewritten silently

- **WHEN** the CLI runs on a tracked, clean `variants.yaml` whose `db` block has the former key
- **THEN** the file names `type` instead, with comments and every other line unchanged, and the CLI prints nothing about it

### Requirement: MySQL gets a database per variant

MySQL has no schemas, so `db.database` of type `mysql` MAY hold the placeholder `${schema}`, the schema name of the variant (`v_<slug>`), as in `project_x__${schema}`. Like `${slug}` for SQLite, the placeholder SHALL stay as written when `db` is loaded, while `${NAME}` references in the same value are resolved. Autodetection SHALL append `__${schema}` to a database name read from `MYSQL_DATABASE` or `MARIADB_DATABASE`, so detection and `variant init` give the same database per variant as the example of the Database page; it SHALL NOT add it to a name read for another type, and a `DATABASE_URL` alone SHALL give no database name. A `${schema}` in `db.database` of another type than `mysql`, and a `${slug}` in `db.database` of another type than `sqlite`, SHALL fail and name `db.database`. The database name that autodetection finds for another type SHALL NOT be used for an explicit `db.type`.

#### Scenario: Placeholder kept

- **WHEN** `variants.yaml` has `db: { type: mysql, host: h, database: "${MYSQL_DATABASE}__${schema}" }` and `MYSQL_DATABASE` is `project_x`
- **THEN** `config.db.database` is `project_x__${schema}`

#### Scenario: Detected prefix

- **WHEN** `MYSQL_HOST` is `h` and `MYSQL_DATABASE` is `shop`
- **THEN** the detected `database` is `shop__${schema}`
- **AND** a PostgreSQL detection with `POSTGRES_DB` `shop` keeps `shop`

#### Scenario: Placeholder of another type

- **WHEN** `variants.yaml` has `db.type: postgres` and `db.database: x_${schema}`
- **THEN** reading `config.db` fails naming `db.database` and `${schema}`

### Requirement: SQLite files of the former location are kept

Earlier versions stored the SQLite file of a variant in `<directory of variants.yaml>/.cache/variants/<slug>.db`. When the resolved type is SQLite, no `db.database` is set in `variants.yaml` and the environment names no SQLite file, and that directory holds at least one `.db` file, loading SHALL resolve `db.database` as `<absolute directory>/.cache/variants/${slug}.db`, so those files stay the databases of their variants, and SHALL add a migration notice that names the directory. Loading SHALL NOT write anything. The system SHALL offer a function that reports that value for a directory (nothing when the directory has no such file or a `db.database` is set), and the function that returns the migrated text SHALL accept it and set `db.database` to it, adding `db` and `type: sqlite` when the file has no `db`, keeping comments, key order and layout. The file migration of the `variant` command and the extension SHALL write it under the same rules as a rename, with the same notice. Once `db.database` is set, no further migration applies, and an `.sqlite` file in the new default location SHALL NOT trigger it. A `db.filename` of an earlier version is only renamed (see "db.filename is read as db.database"); its files are not searched for.

#### Scenario: Old files found

- **WHEN** `.cache/variants/demo.db` exists below the directory of `variants.yaml`, which sets no `db`, and the environment names no database
- **THEN** `config.db.database` is `<absolute directory>/.cache/variants/${slug}.db` and one migration notice names the directory
- **AND** nothing was written

#### Scenario: Old files found, file rewritten

- **WHEN** the same project runs a `variant` command and `variants.yaml` is tracked and unchanged
- **THEN** `variants.yaml` has `db.type: sqlite` and that `db.database`, and the next command prints no migration notice

#### Scenario: No old files

- **WHEN** `.cache/variants/` does not exist, or holds only `.sqlite` files
- **THEN** `config.db.database` is `.cache/variants/${slug}.sqlite` and there is no notice

#### Scenario: Explicit file wins

- **WHEN** `variants.yaml` sets `db.database: abc.sqlite` and `.cache/variants/demo.db` exists
- **THEN** `config.db.database` is `abc.sqlite` and there is no notice

#### Scenario: Text keeps comments

- **WHEN** the rewrite function gets a file whose `db` block has `type: sqlite # my choice` and the former-location value
- **THEN** the returned text adds `database` below `type` with that comment and every other line unchanged

#### Scenario: Old file still used

- **WHEN** `demo.db` of the former location exists and `provision` runs for `demo` after the migration
- **THEN** the database file of `demo` is `.cache/variants/demo.db` of that directory, and no `.sqlite` file is created

### Requirement: The runtime state records the spec phase and its chats

The runtime state SHALL accept the keys `phase` and `chats`. `phase` SHALL be one of `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup` and `wrapup-done`. `chats.cursor` and `chats.claudeCode` SHALL each be a list of entries `{id, title, phase}` where `id` is a non-empty string, `title` is an optional non-empty string and `phase` is one of the same eight values; the order of each list SHALL be kept. A list SHALL be written only when it holds at least one entry, and `chats` only when at least one list is written; an empty list SHALL be omitted on write and SHALL read as absent. Any other key in those places SHALL be ignored with one warning that names the file and the path, as for an unknown key of an operational file. Any other value SHALL be dropped with one warning that names the file and the path, and the rest of the file SHALL still be read. Both keys SHALL be written to `.cache/variant/state.yaml` and SHALL survive `clearRuntime`, which removes only `mode`, `log` and `watches`. The JSON schema of `variants.local.yaml` SHALL describe them.

#### Scenario: Round trip

- **WHEN** a runtime with `phase: iterate` and `chats.cursor: [{id: c1, phase: iterate}]` is written and read
- **THEN** the read runtime holds the same `phase` and `chats`

#### Scenario: Claude Code list round trip

- **WHEN** a runtime with `chats.claudeCode: [{id: s1, title: demo, phase: start}]` is written and read
- **THEN** the read runtime holds the same list and no `chats.cursor`

#### Scenario: Empty lists are not written

- **WHEN** a runtime with `chats: {cursor: [], claudeCode: []}` is written
- **THEN** `state.yaml` has no `chats` key

#### Scenario: One empty list

- **WHEN** a runtime with `chats: {cursor: [], claudeCode: [{id: s1, phase: start}]}` is written
- **THEN** `state.yaml` has `chats.claudeCode` and no `chats.cursor`

#### Scenario: Unknown phase

- **WHEN** `state.yaml` holds `slug: demo` and `phase: finished`
- **THEN** reading succeeds, the resolved state has slug `demo` and no `phase`, and one warning names the file and `phase`

#### Scenario: Unknown key beside a chat

- **WHEN** one `chats.cursor` entry has `id`, `phase`, and an unknown key
- **THEN** the entry keeps `id` and `phase`, the unknown key is absent, and one warning names that key

#### Scenario: Unknown editor list

- **WHEN** `chats` holds a key `vim` beside `cursor`
- **THEN** `cursor` is kept, `vim` is absent, and one warning names that key

#### Scenario: Cleared runtime keeps them

- **WHEN** `clearRuntime` runs on a runtime with `mode`, `watches`, `phase: pipeline` and one chat
- **THEN** `phase` and `chats` remain and `mode` and `watches` are gone

#### Scenario: Order kept

- **WHEN** `chats.cursor` lists `c2` before `c1`
- **THEN** a read returns `c2` before `c1`
