## MODIFIED Requirements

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
