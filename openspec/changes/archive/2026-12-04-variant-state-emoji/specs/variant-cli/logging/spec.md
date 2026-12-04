## MODIFIED Requirements

### Requirement: Lifecycle invocation

When the CLI runs a lifecycle command and the arguments do not include `--help` or `-h`, it SHALL emit one `info` event with no step. The message SHALL be the command name and the arguments typed after it, joined by single spaces. The lifecycle commands that emit it are `create`, `provision`, `up`, `down`, `watch`, and `implode`. `config` and `list` SHALL NOT emit this event, with or without flags. A command outside the lifecycle set SHALL NOT emit it. `--help` and `-h` SHALL NOT emit it.

#### Scenario: Flags stay as typed

- **WHEN** a user runs `variant create --from abc --pull-ff=no`
- **THEN** one info event has no step and the message `create --from abc --pull-ff=no`

#### Scenario: Config is not an invocation

- **WHEN** a user runs `variant config --verbose`
- **THEN** no info event has a message that starts with `config`

#### Scenario: List is not an invocation

- **WHEN** a user runs `variant list` or `variant list --verbose`
- **THEN** no info event has a message `list` or a message that starts with `list `

#### Scenario: Help is not an invocation

- **WHEN** a user runs `variant watch --help`
- **THEN** no info event has the message `watch --help`
