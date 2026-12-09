## MODIFIED Requirements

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
