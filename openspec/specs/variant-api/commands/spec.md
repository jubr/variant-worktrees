# variant-api commands Specification

## Purpose

Declarative command definitions expose one consistent lifecycle contract across
the CLI, MCP server, and VS Code webview interfaces.

## Requirements

### Requirement: CommandDefinition schema

The system SHALL define commands as typed objects with name, description, args, and execute function.

#### Scenario: Valid command definition
- **WHEN** a command is registered
- **THEN** the object has `name: keyof VariantClient`, `description: string`, `args: ArgDefinition[]`, and `execute: (client, args) => Promise<unknown>`

#### Scenario: ArgDefinition structure
- **WHEN** a command declares an argument
- **THEN** the argument has `name: string`, `description: string`, `type: "string" | "number" | "boolean"`, and `required: boolean`

### Requirement: CLI routing from commands

The system SHALL auto-generate cleye CLI routing from the `commands[]` array.

#### Scenario: CLI discovers commands
- **WHEN** the CLI boots
- **THEN** each `commands[i]` becomes a cleye subcommand

#### Scenario: No arguments show help
- **WHEN** a user runs `variant` without arguments
- **THEN** the CLI produces the same top-level command help as `variant --help`

#### Scenario: Arg parsing
- **WHEN** a user runs `variant create --slug test-feature`
- **THEN** `execute()` receives `{ slug: "test-feature" }`

### Requirement: CLI reports the package version

The `variant` CLI SHALL report the `version` of the `variant-cli` package, not a fixed number. `variant --version` SHALL print the version token and a parenthetical on the first line. When standard output is a terminal, it SHALL then print a cursive ASCII drawing of the words `Variant-Worktrees`, then a blank line, then one details line. The drawing SHALL be the same text on every run and SHALL occupy more than one line. When standard output is a terminal and `NO_COLOR` is unset, the drawing SHALL be colored orange, each hyphen glyph in that drawing SHALL be the default terminal color via an ANSI reset with the orange color resumed after the glyph, and the first line and the details line SHALL NOT be colored. When standard output is a terminal and `NO_COLOR` is set, the drawing SHALL be those same glyphs with no ANSI color sequences. When standard output is not a terminal, the drawing and that blank line SHALL be omitted, and the details line SHALL be the second line.

On a build from the `main` branch, and when the commit id cannot be determined, the parentheses SHALL contain the UTC date as `YYYY-MM-DD`. On a build from any other branch the parentheses SHALL contain the UTC time as `YYYY-MM-DD HH:MM:SS`. The details line SHALL be the runtime platform, a comma and a space, the runtime name, a comma and a space, then the repository URL. The runtime name SHALL be `node` under Node.js, `bun-v<version>` under the default Bun runtime (`<version>` is its `Bun.version`), `bun-standalone-v<version>` under a Bun standalone runtime (its `Bun.version` ends in `-standalone`, which is not part of `<version>`), and `bun-slim-v<version>` under a Bun standalone runtime that has no `Bun.Image`. A compiled executable that embeds a runtime published as build `<N>` of that Bun version by `github.com/jubr/bun-slim` SHALL append `-<N>` to the standalone and slim names, as in `bun-slim-v1.4.5-0`; a build that cannot name the build number SHALL leave it out. That URL SHALL be the `homepage` of the `variant-api` package. When `homepage` is absent or empty, the URL SHALL be the package `repository` string, or `repository.url` when `repository` is an object, with a leading `git+` removed and a trailing `.git` removed. For the `variant-api` package that URL is `https://github.com/jubr/variant-worktrees`. The details line SHALL NOT contain a date or a commit hash. The platform SHALL be `macos` when the runtime is Darwin, `linux` when it is Linux, and `windows` when it is Windows, then a hyphen, then the runtime CPU architecture, as in `macos-arm64`. For a run from source that parenthetical SHALL use the UTC clock of that run. For the built `dist/` and for a compiled single-file executable it SHALL use the UTC clock of that build, including when the artifact runs outside that checkout.

On a build from the `main` branch the version token SHALL be the package version. On a build from any other branch the version token SHALL be the package version, a hyphen, and `{slug}-{n}-{hash4}`. `slug` SHALL be that branch with a variant branch prefix removed (`feat/`, `fix/`, `feature/`) and with every other character that is not a letter or digit turned into a single hyphen. `n` SHALL be the number of commits after the nearest tag reachable from that commit, or the number of commits in the history when no tag is reachable. `{hash4}` SHALL be the first four characters of the full lowercase hexadecimal commit id and SHALL NOT be lengthened to stay unique. A branch that is not `main` and has `n` of zero SHALL still use that suffix. When that commit id cannot be determined, the version token SHALL be the package version with no suffix, and the details line SHALL still contain the platform, the runtime name and the URL.

`variant --help` and `variant` without arguments SHALL start with exactly the text `variant --version` prints (version token and parenthetical, then, on a terminal, the drawing and a blank line, then the details line), followed by one blank line and then the help. The help SHALL NOT repeat the version in a `variant v<version>` line. `variant <command> --help` SHALL NOT print the version text; its first line SHALL be `variant <command> v` followed by the package version. This SHALL hold when the CLI runs from source, from the built `dist/`, and from the compiled single-file executable.

#### Scenario: Version flag

- **WHEN** a user runs `variant --version` from source on a branch other than `main` whose commit id is known, and standard output is a terminal
- **THEN** the first line is the `version` in the `variant-cli` `package.json`, a hyphen, `{slug}-{n}-{hash4}`, and parentheses containing the UTC time of that run as `YYYY-MM-DD HH:MM:SS`
- **AND** the following lines are the cursive drawing of `Variant-Worktrees`
- **AND** a blank line follows that drawing
- **AND** the last line is the runtime platform, a comma, the runtime name, a comma, and `https://github.com/jubr/variant-worktrees`
- **AND** the last line contains no date and no commit hash

#### Scenario: Version flag names the runtime

- **WHEN** `variant --version` runs from a compiled executable that embeds the default Bun runtime 1.4.5, build 0 of the Bun standalone runtime 1.4.5, or build 0 of a Bun standalone runtime without `Bun.Image`, on macOS arm64
- **THEN** the details line is `macos-arm64, bun-v1.4.5, https://github.com/jubr/variant-worktrees`, `macos-arm64, bun-standalone-v1.4.5-0, https://github.com/jubr/variant-worktrees`, or `macos-arm64, bun-slim-v1.4.5-0, https://github.com/jubr/variant-worktrees` respectively

#### Scenario: Version flag from a built artifact

- **WHEN** `variant --version` runs from the built `dist/` or from a compiled single-file executable, outside the checkout it was built from
- **THEN** standard output uses the parenthetical captured when that artifact was built, and the `{slug}-{n}-{hash4}` captured for that build when the branch was not `main`

#### Scenario: Version flag from main

- **WHEN** a user runs `variant --version` from a build of the `main` branch whose commit id is known
- **THEN** the first line is the `version` in the `variant-cli` `package.json`, parentheses containing the UTC date as `YYYY-MM-DD`, and no hyphenated suffix

#### Scenario: Version flag without a commit

- **WHEN** a user runs `variant --version` and the commit id cannot be determined
- **THEN** the first line is the `version` in the `variant-cli` `package.json`, parentheses containing the UTC date as `YYYY-MM-DD`, and no hyphenated suffix
- **AND** the last line is the runtime platform, a comma, the runtime name, a comma, and `https://github.com/jubr/variant-worktrees`, with no date and no commit hash

#### Scenario: Colored banner

- **WHEN** a user runs `variant --version` with standard output on a terminal and `NO_COLOR` unset
- **THEN** the drawing is colored orange, the hyphen glyphs in the drawing are the default terminal color, and the first line and the last line are not

#### Scenario: Plain banner

- **WHEN** a user runs `variant --version` with standard output on a terminal and `NO_COLOR` set
- **THEN** the drawing is present, the drawing has no ANSI color sequences, and the last line is the platform, the runtime name and the URL

#### Scenario: Banner omitted off a terminal

- **WHEN** a user runs `variant --version` with standard output not on a terminal
- **THEN** the cursive drawing is absent
- **AND** the second line is the runtime platform, a comma, the runtime name, a comma, and `https://github.com/jubr/variant-worktrees`
- **AND** there is no blank line between the first line and that details line

#### Scenario: Help header

- **WHEN** a user runs `variant --help` with standard output not on a terminal
- **THEN** the first line is the `version` in the `variant-cli` `package.json` and its parenthetical, exactly as `variant --version` prints it
- **AND** the second line is the runtime platform, a comma, the runtime name, a comma, and the repository URL
- **AND** a blank line and the help follow, and no line of the help is `variant v` followed by the version

#### Scenario: Command help has no version text

- **WHEN** a user runs `variant list --help`
- **THEN** the output does not contain the repository URL

### Requirement: MCP tool generation

The system SHALL expose each command as an MCP tool with an auto-generated schema.

#### Scenario: MCP tool list
- **WHEN** an MCP client lists tools
- **THEN** the result includes one tool per command with name, description, and inputSchema derived from args

### Requirement: VS Code webview form generation

The system SHALL auto-generate webview forms from `ArgDefinition[]`.

#### Scenario: Render input fields
- **WHEN** a VS Code command opens a webview
- **THEN** the form has one `vscode-text-field` per argument with its label from the description

#### Scenario: Required field validation
- **WHEN** an argument has `required: true`
- **THEN** its field has the `required` attribute

### Requirement: Lifecycle commands execute in variant-api

The system SHALL execute `config`, `create`, `list`, `status`, `provision`, `up`, `down`, `watch` and `implode` in `variant-api`. The CLI and the MCP server SHALL call that logic in-process. Those commands SHALL NOT be routed to the VS Code extension. Requests that need the editor are the only socket traffic, and they are not these commands.

#### Scenario: CLI create stays in variant-api

- **WHEN** a user runs `variant create --slug test-feature`
- **THEN** `variant-api` performs the create
- **AND** the extension socket receives no request

#### Scenario: MCP list stays in variant-api

- **WHEN** an MCP client calls `variant_list`
- **THEN** `variant-api` performs the list in the MCP process
- **AND** the extension socket receives no request

#### Scenario: CLI watch stays in variant-api

- **WHEN** a user runs `variant watch --slug test-feature`
- **THEN** `variant-api` supervises the processes in the CLI process
- **AND** the extension socket receives no request

#### Scenario: CLI status stays in variant-api

- **WHEN** a user runs `variant status test-feature`
- **THEN** `variant-api` reads the status in the CLI process
- **AND** the extension socket receives no request

### Requirement: Runtime lifecycle commands

The system SHALL define the commands `up`, `down`, `watch` and `implode` next to `config`, `create`, `list` and `provision`, each with the optional `slug` argument. The commands `destroy` and `switch` SHALL NOT exist; `implode` replaces `destroy`. `watch` SHALL also take a boolean `detach`, and `implode` a boolean `force`. `create`, `provision`, `up` and `watch` SHALL also take an optional string `from`, a git commit-ish that names the start of a newly created variant branch. No other command SHALL take `from`. Every command SHALL also accept a boolean `verbose` that restores the full output of quiet provisioning steps. The CLI, the MCP server and the webview forms SHALL derive their flags, tool inputs and fields from these definitions. The CLI flag SHALL be `--from` and SHALL have no short flag.

#### Scenario: Commands registered

- **WHEN** the CLI lists its commands
- **THEN** `up`, `down`, `watch` and `implode` appear with their descriptions

#### Scenario: Watch detach flag

- **WHEN** a user runs `variant watch --detach --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", detach: true }`

#### Scenario: Implode force flag

- **WHEN** a user runs `variant implode --force demo`
- **THEN** `execute()` receives `{ slug: "demo", force: true }`

#### Scenario: Destroy replaced

- **WHEN** a user runs `variant destroy`
- **THEN** the CLI reports an unknown command and `variant --help` lists `implode`

#### Scenario: Switch removed

- **WHEN** a user runs `variant switch`
- **THEN** the CLI reports an unknown command and `variant --help` does not list `switch`
- **AND** the MCP server registers no `variant_switch` tool

#### Scenario: Verbose flag

- **WHEN** a user runs `variant provision --verbose`
- **THEN** `execute()` receives `{ verbose: true }`

#### Scenario: Create from flag

- **WHEN** a user runs `variant create --from feat/other --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", from: "feat/other" }`

#### Scenario: Implied commands take from

- **WHEN** a user runs `variant watch --from abc123 --slug demo`, `variant up --from abc123 --slug demo`, or `variant provision --from abc123 --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", from: "abc123" }` plus that command's other flags

#### Scenario: From on help

- **WHEN** a user runs `variant create --help`, `variant provision --help`, `variant up --help`, or `variant watch --help`
- **THEN** the help text lists `--from`

#### Scenario: Other commands reject from

- **WHEN** a user runs `variant down --from abc123` or `variant implode --from abc123`
- **THEN** the CLI rejects the unknown flag

### Requirement: List default output

The system SHALL print `variant list` as a text table with the columns `slug`, `mode`, `uptime`, `url`, `log`, `dir` and `database`, one row per variant sorted by slug, with `-` for a missing value. `url` SHALL be the complete URL of the first watch that has one, never shortened. `uptime` SHALL be the human-readable `uptimeSeconds` of the variant. `log` SHALL be the absolute path of the log file of its watch when the runtime state records one. `dir` SHALL be shown relative to the variant root. `database` SHALL be the `database` of the record, never shortened. The `--table` flag SHALL NOT exist. `variant list --json` and `--yaml` SHALL print the records instead (see the output-formats capability).

#### Scenario: Table output

- **WHEN** variant `alpha` runs a detached watch for 5 minutes with URL `http://alpha.vw.localhost:62060/` and a log file, variant `beta` has a database only, and a user runs `variant list`
- **THEN** stdout holds a header row and two rows in that order
- **AND** the `alpha` row shows `watch`, `5m`, the full URL, the absolute log path, its directory and its database
- **AND** `beta` shows `-` for mode, uptime, URL, log and directory, and its database

#### Scenario: Attached watch log column

- **WHEN** variant `alpha` has an attached watch whose state records `log` as `/work/_v-alpha/.cache/variant/watch.log` and a user runs `variant list`
- **THEN** the `alpha` row shows that absolute path in the log column

#### Scenario: Full URL

- **WHEN** a URL is longer than any other cell of its column
- **THEN** the table shows it complete

#### Scenario: Database column

- **WHEN** a user runs `variant list` for a SQLite project with no `db.database`
- **THEN** the last column is `database` and the `alpha` row ends with `.cache/variants/alpha.sqlite`

#### Scenario: JSON on request

- **WHEN** a user runs `variant list --json`
- **THEN** stdout is the JSON array of records, each with the fields of the minimal set (`slug`, `mode`, `uptimeSeconds`, `url`, `log`, `worktree`) and `database`

#### Scenario: Table flag removed

- **WHEN** a user runs `variant list --table`
- **THEN** the CLI reports an unexpected flag and exits non-zero

### Requirement: Verbose list

`variant list` SHALL accept the boolean `verbose` argument. With it, every record SHALL carry all the meta information that `status` returns for that variant (including the `runtime` object, with passwords redacted), and the text output SHALL print each variant as the `status` text does, separated by a blank line, instead of the table. The result for each variant SHALL equal the result of `status` for its slug.

#### Scenario: Verbose records equal status

- **WHEN** variants `alpha` and `beta` exist and a user runs `variant list --verbose --json`
- **THEN** the array holds two records, each equal to the output of `variant status <slug> --json`

#### Scenario: Verbose text

- **WHEN** a user runs `variant list -v` and `alpha` has a runtime state with database settings
- **THEN** stdout shows the database settings and each watch's port, pid and URL of `alpha` the same way `variant status alpha` does

#### Scenario: Minimal by default

- **WHEN** a user runs `variant list --json` without `verbose`
- **THEN** the records have no `runtime` object

### Requirement: Start-branch fast-forward flag

The commands `create`, `provision`, `up`, and `watch` SHALL accept an optional boolean `pullFf`. No other command SHALL take `pullFf`. The CLI, the MCP server, and the webview forms SHALL derive the flag, tool input, and field from that definition. The CLI flag SHALL be `--pull-ff` and SHALL have no short flag. When the flag is omitted, `execute()` SHALL NOT receive `pullFf`.

#### Scenario: Create pull-ff flag

- **WHEN** a user runs `variant create --pull-ff --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", pullFf: true }`

#### Scenario: Implied commands take pull-ff

- **WHEN** a user runs `variant watch --pull-ff --slug demo`, `variant up --pull-ff --slug demo`, or `variant provision --pull-ff --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", pullFf: true }` plus that command's other flags

#### Scenario: Pull-ff on help

- **WHEN** a user runs `variant create --help`, `variant provision --help`, `variant up --help`, or `variant watch --help`
- **THEN** the help text lists `--pull-ff`
- **AND** the help text lists no short flag for it

#### Scenario: Other commands reject pull-ff

- **WHEN** a user runs `variant down --pull-ff` or `variant implode --pull-ff`
- **THEN** the CLI rejects the unknown flag

#### Scenario: Omitted pull-ff

- **WHEN** a user runs `variant create --slug demo`
- **THEN** `execute()` receives `{ slug: "demo" }`
- **AND** the arguments do not include `pullFf`

### Requirement: Choice flags use yes and no

A command argument that selects from a closed set of tokens SHALL be a choice of those tokens, and the allowed tokens SHALL be part of the command definition. A two-token choice SHALL use `yes` and `no`. It SHALL NOT be a boolean. On the CLI, `true` and `1` SHALL be accepted as `yes`, and `false` and `0` SHALL be accepted as `no`, and `execute()` SHALL receive the normalized token. Help text, shell completions, the docs tables and the MCP schema SHALL list only `yes` and `no` for that choice and SHALL NOT list `true`, `false`, `1` or `0`. Any other token SHALL be rejected, and the error SHALL name `yes` and `no` only. An omitted choice SHALL apply the default recorded for that argument. Presence flags that mean on or off (`force`, `detach`, `verbose`, `reprovision` and `pullFf`) SHALL stay booleans.

`implode` SHALL take a choice `branchRm` whose tokens are `yes` and `no` and whose default is `yes`. The CLI flag SHALL be `--branch-rm` and SHALL have no short flag. `--branch-rm=yes` and `--branch-rm=no` SHALL be accepted. `--branch-rm=true`, `--branch-rm=false`, `--branch-rm=1` and `--branch-rm=0` SHALL be accepted as `yes` or `no`. A missing value or any other token SHALL be rejected before `implode` runs, and the error SHALL name `--branch-rm`, `yes`, and `no`. `variant implode --help` SHALL list `--branch-rm` and SHALL name `yes` and `no`, and SHALL NOT name `true`, `false`, `1` or `0` as tokens of that flag.

#### Scenario: Yes is passed through

- **WHEN** a user runs `variant implode --branch-rm=yes demo`
- **THEN** `execute()` receives `{ slug: "demo", branchRm: "yes" }`

#### Scenario: No is passed through

- **WHEN** a user runs `variant implode --branch-rm=no demo`
- **THEN** `execute()` receives `{ slug: "demo", branchRm: "no" }`

#### Scenario: Omitted stays omitted

- **WHEN** a user runs `variant implode demo`
- **THEN** `execute()` receives `{ slug: "demo" }` and does not receive `branchRm`

#### Scenario: Help lists the choice

- **WHEN** a user runs `variant implode --help`
- **THEN** the help text lists `--branch-rm` and names `yes` and `no`
- **AND** it does not name `true`, `false`, `1` or `0` as tokens of `--branch-rm`

#### Scenario: Boolean tokens rejected

- **WHEN** a user runs `variant implode --branch-rm=true demo` or `variant implode --branch-rm=false demo`
- **THEN** `execute()` receives `branchRm` `yes` for `true` and `1`, and `no` for `false` and `0`
- **AND** `implode` is not rejected for those tokens

#### Scenario: Unknown token rejected

- **WHEN** a user runs `variant implode --branch-rm=maybe demo`
- **THEN** the CLI rejects the flag, the error names `yes` and `no`, and `implode` does not run

#### Scenario: Force stays a boolean

- **WHEN** a user runs `variant implode --force demo`
- **THEN** `execute()` receives `{ slug: "demo", force: true }`
### Requirement: Mise install flag

The commands `create`, `provision`, and `watch` SHALL accept an optional string `miseInstall` whose only values are `bg`, `sync`, and `no`. No other command SHALL take `miseInstall`. The CLI, the MCP server, and the webview forms SHALL derive the flag, tool input, and field from that definition. The CLI flag SHALL be `--mise-install` and SHALL have no short flag. When the flag is omitted, the parsed arguments SHALL NOT include `miseInstall`. An omitted `create` SHALL run as `bg`, and an omitted `provision` or `watch` SHALL run as `sync`, as the core capability specifies. A value other than `bg`, `sync`, or `no` SHALL be rejected and SHALL NOT create a worktree.

#### Scenario: Sync value

- **WHEN** a user runs `variant create --mise-install=sync --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", miseInstall: "sync" }`

#### Scenario: Spaced value

- **WHEN** a user runs `variant create --mise-install bg --slug demo`
- **THEN** `execute()` receives `{ slug: "demo", miseInstall: "bg" }`

#### Scenario: Provision and watch take the flag

- **WHEN** a user runs `variant provision --mise-install=no --slug demo` or `variant watch --mise-install=sync --slug demo`
- **THEN** `execute()` receives `miseInstall` of `no` or `sync` for that command

#### Scenario: Omitted flag runs in the background

- **WHEN** a user runs `variant create --slug demo` in a worktree that contains `mise.toml` and `install` sleeps
- **THEN** the parsed arguments do not include `miseInstall`
- **AND** the command returns while `install` is still running

#### Scenario: Omitted provision and watch wait

- **WHEN** a user runs `variant provision --slug demo` or `variant watch --slug demo` and omits `--mise-install`
- **THEN** `execute()` receives `miseInstall` of `sync` for that command

#### Scenario: No skips install

- **WHEN** a user runs `variant create --mise-install=no --slug demo` in a worktree that contains `mise.toml`
- **THEN** `execute()` receives `{ slug: "demo", miseInstall: "no" }`
- **AND** Mise does not run

#### Scenario: Help lists the flag

- **WHEN** a user runs `variant create --help`, `variant provision --help`, or `variant watch --help`
- **THEN** the help text lists `--mise-install`
- **AND** the help text names `bg`, `sync`, and `no`
- **AND** the help text says that omitting the flag installs in the background
- **AND** the help text lists no short flag for it

#### Scenario: Invalid value

- **WHEN** a user runs `variant create --mise-install=later --slug demo` and no worktree for `demo` exists
- **THEN** the CLI rejects the value
- **AND** no worktree for `demo` exists

#### Scenario: Other commands reject the flag

- **WHEN** a user runs `variant up --mise-install=no`, `variant down --mise-install=no`, `variant implode --mise-install=no`, or `variant config --mise-install=no`
- **THEN** the CLI rejects the unknown flag

#### Scenario: The CLI exits before a background install finishes

- **WHEN** a user runs `variant create --slug demo` in a worktree that contains `mise.toml` and `install` writes a marker when it exits
- **THEN** the process exits 0 before that marker exists
- **AND** the marker is written afterwards

### Requirement: Commands belong to a documentation section

Every command SHALL belong to one section, `basic`, `lifecycle` or `cli`, which names where the documentation lists it. Every `CommandDefinition` SHALL carry `section` with the value `basic` or `lifecycle`: `bootstrap`, `init`, `config`, `list` and `status` are `basic`; `create`, `provision`, `up`, `watch`, `down`, `deprovision` and `implode` are `lifecycle`. The registry SHALL list `bootstrap` before `init`, so that the CLI help, the MCP tools and the documentation name it first. The commands only the CLI offers, `ui`, `mcp` and `completions`, SHALL be in section `cli`. The section SHALL NOT change what a command does or how it is routed.

#### Scenario: Every registered command has a section

- **WHEN** the command registry is read
- **THEN** each command has `section` equal to `basic` or `lifecycle`
- **AND** the `basic` commands are `bootstrap`, `init`, `config`, `list`, `status`, in that order, and the `lifecycle` commands are `create`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode`

#### Scenario: CLI-only commands are in section cli

- **WHEN** the CLI-only commands are listed with their sections
- **THEN** `ui`, `mcp` and `completions` are each in section `cli`

### Requirement: Required flags

An argument with `required: true` SHALL be a mandatory flag of the CLI: when the CLI command line does not give it, or
gives it without a value, the CLI SHALL fail before `execute()` runs, SHALL name the flag as the CLI spells it
(`--url` for `url`), and SHALL NOT change anything. The MCP tool and the webview form already mark the argument
required, and `execute()` SHALL also refuse a missing value. The help of the command SHALL mark the flag as required.
`bootstrap` is the only command with a required argument, `url`.

#### Scenario: Required flag given

- **WHEN** a user runs `variant bootstrap --url https://example.test/acme/shop.git`
- **THEN** `execute()` receives `{ url: "https://example.test/acme/shop.git" }`

#### Scenario: Required flag missing

- **WHEN** a user runs `variant bootstrap`
- **THEN** the CLI fails naming `--url` and `execute()` does not run

#### Scenario: Other commands keep refusing positional values

- **WHEN** a user runs `variant list extra`
- **THEN** the CLI fails with `Unexpected argument: extra`

#### Scenario: Help marks the flag

- **WHEN** a user runs `variant bootstrap --help`
- **THEN** the description of `--url` says it is required
