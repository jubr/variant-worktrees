# variant-cli/global-options Specification

## Purpose

Options that work on every `variant` command, wherever they stand on the command line: the slug of the variant to act on, ignored by commands that take none, and never a positional argument.

## Requirements

### Requirement: The slug is a global option

The CLI SHALL accept the slug as the global option `-s <slug>`, `--slug <slug>` or `--slug=<slug>`, before and after the command name, so `variant create -s preview-one` and `variant -s preview-one create` are the same command. A command that takes no slug (`init`, `config`, `list`, `ui`, `mcp`, `completions`) SHALL ignore it without an error or a warning. Without it, a command that takes a slug SHALL take the slug of the current worktree branch. A slug given without a value SHALL fail before the command runs. No command SHALL take the slug as a positional argument: a command line with an argument that no command defined, such as `variant implode preview-one`, SHALL fail before the command runs with an error that names the argument and says to use `-s`. A library command definition SHALL keep its `slug` argument, so the MCP server and the webview forms are unchanged.

#### Scenario: Slug after the command

- **WHEN** a user runs `variant create -s preview-one`
- **THEN** `execute()` receives `{ slug: "preview-one" }`

#### Scenario: Slug before the command

- **WHEN** a user runs `variant -s preview-one create`
- **THEN** `execute()` receives `{ slug: "preview-one" }`

#### Scenario: Long forms

- **WHEN** a user runs `variant --slug preview-one create` or `variant create --slug=preview-one`
- **THEN** `execute()` receives `{ slug: "preview-one" }`

#### Scenario: Ignored where it makes no sense

- **WHEN** a user runs `variant list -s preview-one` or `variant -s preview-one config`
- **THEN** the command runs as without the option and prints no error and no warning

#### Scenario: No positional slug

- **WHEN** a user runs `variant implode preview-one`
- **THEN** the process exits non-zero, standard error names `preview-one` and `-s`, and nothing is imploded

#### Scenario: Slug without a value

- **WHEN** a user runs `variant create -s`
- **THEN** the process exits non-zero and the command does not run

### Requirement: --chat-phase reports a spec phase as early as the variant exists

The CLI SHALL accept the global option `--chat-phase <phase>` or `--chat-phase=<phase>`, before and after the command name, wherever `--slug` is accepted. The phase SHALL be one of the eight phases of `variant chat phase` (`start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`). A missing, empty, or unknown phase SHALL fail before the command runs with an error that names the eight phases, and nothing SHALL run or be recorded. When the option is given more than once, the last one wins.

The report SHALL be what `variant chat phase <phase>` does for the variant of the command (the global `--slug`, else the variant of the current worktree branch), with the same chat lookup (`CURSOR_CONVERSATION_ID`, else the last chat of the variant), the same phase record, and the same editor request. `--chat-id` and `--title` SHALL NOT be accepted by it.

The report SHALL run as early as the variant can take it:

- for `create`, `provision`, `up` and `watch`, once the worktree of the variant exists (created, or already there) and before `mise install`, provisioning, container start, or watch start; the variant is the one that command resolved, also when no slug was given;
- for every other command except `chat`, before the command runs;
- for `variant chat`, never: the command reports a phase itself, so the option SHALL be accepted and ignored there, as a slug is by a command that takes none. The CLI-only commands `ui`, `mcp` and `completions` SHALL ignore it the same way, because they own standard output or have no variant.

In text output the report SHALL print the one line `variant chat phase` prints, on standard output, before the output of the command. With `--json` or `--yaml` the report SHALL record the phase and SHALL print nothing, so standard output stays one document. A report that fails (no editor, no chat, an older state file, any error) SHALL log at the `warn` level, SHALL NOT change the exit code, and SHALL NOT stop the command.

The option SHALL be listed in the Global flags section of the help, right after `-s`, with its eight phases. The option SHALL NOT be passed on to a detached watch, to the library command definitions, or to the MCP tools.

#### Scenario: create reports after the worktree exists

- **WHEN** a user runs `variant -s demo create --pull-ff --mise-install=bg --chat-phase=start` and the worktree of `demo` does not exist
- **THEN** the worktree is created, then the phase `start` is recorded for `demo`, then `mise install` starts in the background
- **AND** standard output has the line of `variant chat phase start` before the line `Created demo`

#### Scenario: Option before and after the command

- **WHEN** a user runs `variant --chat-phase=start -s demo create` or `variant -s demo create --chat-phase start`
- **THEN** both record the phase `start` for `demo`

#### Scenario: Command without a worktree step

- **WHEN** a user runs `variant -s demo status --chat-phase=iterate`
- **THEN** the phase `iterate` is recorded for `demo` before the status is printed
- **AND** the line of `variant chat phase iterate` comes before the status text

#### Scenario: Existing worktree

- **WHEN** a user runs `variant -s demo watch --detach --chat-phase=iterate` and the worktree of `demo` exists
- **THEN** the phase is recorded before the watches start, and the detached watch process is started without `--chat-phase`

#### Scenario: Structured output stays one document

- **WHEN** a user runs `variant -s demo create --json --chat-phase=start`
- **THEN** the phase `start` is recorded for `demo`
- **AND** standard output is the one JSON object of `create`

#### Scenario: A failing report does not fail the command

- **WHEN** a user runs `variant -s demo create --chat-phase=start` and no editor listens and the variant has no chat
- **THEN** the command exits 0 and prints the result of `create`
- **AND** standard error has a `[warn]` line that no chat was found

#### Scenario: Unknown phase

- **WHEN** a user runs `variant -s demo create --chat-phase=finished`
- **THEN** the process exits non-zero, standard error names the eight phases, no worktree is created, and nothing is recorded

#### Scenario: Missing value

- **WHEN** a user runs `variant create --chat-phase`
- **THEN** the process exits non-zero and the command does not run

#### Scenario: Ignored by chat

- **WHEN** a user runs `variant chat phase iterate --chat-phase=start`
- **THEN** the phase recorded is `iterate`, once
