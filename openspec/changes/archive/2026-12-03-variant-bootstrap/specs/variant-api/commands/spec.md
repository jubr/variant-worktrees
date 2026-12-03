## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Commands belong to a documentation section

Every command SHALL belong to one section, `basic`, `lifecycle` or `cli`, which names where the documentation lists it. Every `CommandDefinition` SHALL carry `section` with the value `basic` or `lifecycle`: `bootstrap`, `init`, `config`, `list` and `status` are `basic`; `create`, `provision`, `up`, `watch`, `down`, `deprovision` and `implode` are `lifecycle`. The registry SHALL list `bootstrap` before `init`, so that the CLI help, the MCP tools and the documentation name it first. The commands only the CLI offers, `ui`, `mcp` and `completions`, SHALL be in section `cli`. The section SHALL NOT change what a command does or how it is routed.

#### Scenario: Every registered command has a section

- **WHEN** the command registry is read
- **THEN** each command has `section` equal to `basic` or `lifecycle`
- **AND** the `basic` commands are `bootstrap`, `init`, `config`, `list`, `status`, in that order, and the `lifecycle` commands are `create`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode`

#### Scenario: CLI-only commands are in section cli

- **WHEN** the CLI-only commands are listed with their sections
- **THEN** `ui`, `mcp` and `completions` are each in section `cli`
