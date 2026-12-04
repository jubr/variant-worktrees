# variant-cli/logging Specification

## Purpose

Prints the variant log stream on the `variant` CLI and lets a person choose how much of it they see, without changing the command result on standard output.

## Requirements

### Requirement: Log level flag

The CLI SHALL accept a global `--log-level` whose value is `trace`, `debug`, `info`, `warn` or `error`. The value `warning` SHALL also be accepted and SHALL select `warn`; the help, the error message for a bad value and the documentation SHALL NOT name it. The flag SHALL be accepted before and after the command name. The default threshold SHALL be `warn`. The flags `-v`, `-vv` and `-vvv` (see Short verbosity flags) SHALL also set the threshold, and a given `--log-level` SHALL win over them. An event below the threshold SHALL NOT be written. An event at or above the threshold SHALL be written to standard error and SHALL NOT be written to standard output.

A written line SHALL start with `[trace]`, `[debug]`, `[info]`, `[warn]`, or `[error]`, using `warn` for a `warn` event. When the event has a step, that step SHALL be printed once, after the level bracket and one space, and the message SHALL follow the step after one space. When the step is absent, the message SHALL follow the level bracket after one space. The CLI SHALL NOT invent a step by reading brackets in the message. The CLI SHALL NOT rewrite a command message into `cmd=`. The event's slug SHALL NOT be printed.

When standard error is a terminal and `NO_COLOR` is unset, the line SHALL be colored and SHALL otherwise be the same characters. `[` and `]` SHALL be dark gray (`ESC[90m`). The level word SHALL be gray-blue for `trace` (`ESC[38;5;67m`), yellow for `debug` (`ESC[33m`), green for `info` (`ESC[32m`), orange for `warn` (`ESC[38;5;208m`), and red for `error` (`ESC[31m`). The step SHALL be cyan (`ESC[36m`). `ESC` is the byte `0x1B`. The default color SHALL be restored (`ESC[0m`) after `]` and, when a step is present, again after the step, so the message uses the terminal default. When standard error is not a terminal, or `NO_COLOR` is set, the line SHALL contain no ANSI sequence.

#### Scenario: Default shows the warning

- **WHEN** the configured database cannot be contacted and a user runs `variant list` with no log flag, and the project directory is not a known temporary directory
- **THEN** standard error contains a line that starts with `[warn]` and contains the contact warning
- **AND** standard output is the list text and does not contain that warning

#### Scenario: Error threshold hides the warning

- **WHEN** a user runs `variant list --log-level=error` and the configured database cannot be contacted
- **THEN** standard error does not contain the contact warning
- **AND** standard output is the list and the process exits 0

#### Scenario: Trace flag

- **WHEN** a user runs `variant list --log-level=trace` and the library emits a trace event during that command
- **THEN** standard error contains a line that starts with `[trace]`

#### Scenario: Flag before the command

- **WHEN** a user runs `variant --log-level=debug list`
- **THEN** the threshold is `debug`

#### Scenario: Warning alias

- **WHEN** a user runs `variant list --log-level=warning`
- **THEN** the threshold is `warn`

#### Scenario: Bad value

- **WHEN** a user runs `variant list --log-level=loud`
- **THEN** the process exits non-zero, standard error names `--log-level` and the allowed values `trace`, `debug`, `info`, `warn`, `error`, and not `warning`, and the command does not run

#### Scenario: Step from the event

- **WHEN** an info event is written with message `+"mise install"`, step `create`, and slug `add-auth`
- **THEN** the line's text is `[info] create +"mise install"`
- **AND** the line does not contain `add-auth` or `cmd=`

#### Scenario: No step

- **WHEN** an info event is written whose message is `ready` and which has no step
- **THEN** the line's text is `[info] ready`

#### Scenario: Brackets in the message are not a step

- **WHEN** an info event is written with message `[provision] create schema app` and no step
- **THEN** the line's text is `[info] [provision] create schema app`

#### Scenario: Colored line

- **WHEN** standard error is a terminal, `NO_COLOR` is unset, and an info event with step `create` and message `+"mise install"` is written
- **THEN** the line is dark-gray `[`, green `info`, dark-gray `]`, a reset, cyan `create`, a reset, then ` +"mise install"`

#### Scenario: Plain line

- **WHEN** standard error is not a terminal, or `NO_COLOR` is set, and a warn event whose message does not begin with `[` is written
- **THEN** the line starts with `[warn]`, contains the message, and contains no ANSI sequence

### Requirement: Vscode log stream

The CLI SHALL send each log event to vscode on the project Unix socket, except an event whose step is `ipc` or `cli`. Those steps SHALL NOT be sent on the socket. The CLI SHALL NOT emit an event whose message is `connected`, `write failed`, or `end` at any threshold, so standard error SHALL NOT contain `[debug] ipc connected`, `[debug] ipc write failed`, or `[debug] cli end`. The socket path SHALL be the path resolved for the process working directory. The CLI SHALL NOT connect while attaching the log sink. The first event that is eligible for the socket SHALL start a connect in the background. Emitting an event SHALL NOT wait for that connect, and the command SHALL NOT wait for it.

Events other than steps `ipc` and `cli` SHALL wait on an in-process queue until a connect has succeeded. When a connect succeeds while the process is alive, the queue SHALL be sent in order on that connection. When a connect fails, or is still pending when the process finishes, the command SHALL still finish and the process SHALL exit without waiting for it. One later connect MAY run in the background after a failure, only while the process is alive, and SHALL NOT keep the process alive. If that later connect succeeds, it SHALL send the queue in order. If the process finishes first, or the later connect fails, the unsent events SHALL be dropped. That later delivery SHALL NOT change the command result.

When a connect fails, the CLI SHALL emit one trace event whose step is `ipc` and whose message is `connect failed: ` followed by the reason. A missing socket file SHALL use `file not found`. A refused connection SHALL use `connection refused`. A permission failure SHALL use `permission denied`. Any other failure SHALL use that error's text. The CLI SHALL NOT emit that outcome again, including when the later attempt fails. The trace event SHALL NOT be sent on the socket. `--log-level=debug` SHALL NOT show it. A failed attempt SHALL NOT fail the command, SHALL NOT write a log event to standard output, and SHALL NOT create the socket file. A successful connect SHALL NOT emit a `connected` event.

Each event that is sent SHALL be one request line whose `name` is `log` and whose `args` carry `level`, `message`, `origin` `cli`, `step` when the event has a step, and `slug` when the event has a slug. When the event has no slug and the command was given an explicit slug (`-s` or `--slug`), `args.slug` SHALL be that slug. When the event has no slug and the command was not given an explicit slug, `args.slug` SHALL be the autodetected slug of the working directory, including `main` for the primary checkout. When that slug cannot be derived and no explicit slug was given, `args.slug` SHALL be omitted and the command SHALL still succeed. An event that already has a slug SHALL keep it. A request that fails after a successful connect SHALL NOT fail the command and SHALL NOT start another attempt.

A single write SHALL NOT wait longer than 1 second. When a write does not finish within that time after the connection succeeded, the CLI SHALL drop the socket and SHALL NOT connect again for the rest of the process. It SHALL NOT emit a `write failed` event. A stalled or closed editor SHALL NOT change the command result, and the next command starts a fresh attempt. Events still queued after that drop SHALL NOT be sent and SHALL NOT wait on the socket.

When the CLI finishes and the log sink is attached, including when the command fails, the CLI SHALL NOT emit an `end` event. It SHALL NOT wait for a connect that has not succeeded. It MAY wait for writes already started on a connection that has succeeded, and that wait SHALL end when those writes finish or the one-second limit drops the socket. The stderr threshold SHALL still apply. An event below the threshold SHALL still be queued for the socket. The slug SHALL NOT be printed on stderr. Standard error SHALL NOT contain ` [cli]` or ` @cli`.

#### Scenario: Event reaches a listening vscode

- **WHEN** a listener is accepting connections on the project socket and the CLI emits an info event with message `+"mise install"`, step `create`, and slug `add-auth`
- **THEN** the listener receives a request named `log` whose args are level `info`, that message, step `create`, slug `add-auth`, and origin `cli`
- **AND** standard output does not contain `+"mise install"`

#### Scenario: Autodetected slug fills a bare event

- **WHEN** the CLI runs in the primary checkout with no explicit slug and emits an info event `ready` with no slug
- **THEN** the request has slug `main`
- **AND** standard error does not contain `main`

#### Scenario: Explicit slug fills a bare event

- **WHEN** the CLI runs in the primary checkout with `-s release-smoke` and emits a debug event `ready` with no slug
- **THEN** the request slug is `release-smoke`
- **AND** the request slug is not `main`
- **AND** standard error does not contain `release-smoke`
- **AND** the listener receives no request whose step is `ipc` or `cli`

#### Scenario: Connect waits for the first event

- **WHEN** the CLI has attached the log sink and no event has been emitted
- **THEN** no connection to the project socket has been attempted

#### Scenario: No socket leaves the command result

- **WHEN** no listener is bound and a user runs `variant list` for a project whose list exits 0
- **THEN** the process exits 0
- **AND** standard output is the list
- **AND** the CLI does not create the socket file

#### Scenario: Connect failure is one debug line

- **WHEN** no listener is bound and a user runs `variant list --log-level=debug` for that project
- **THEN** standard error does not contain `connect failed`
- **AND** standard error does not contain `[debug] cli end`
- **AND** standard error does not contain `[debug] ipc connected`
- **AND** the process exits 0 without waiting for a socket

#### Scenario: Connect failure is one trace line

- **WHEN** no listener is bound and a user runs `variant list --log-level=trace` for that project
- **THEN** standard error contains one line whose text is `[trace] ipc connect failed: file not found`
- **AND** standard error does not contain a second `connect failed`
- **AND** that line is not sent on the socket

#### Scenario: Connect success is one debug line

- **WHEN** a listener is accepting connections and a user runs `variant list --log-level=debug` for that project
- **THEN** standard error does not contain `[debug] ipc connected`
- **AND** standard error does not contain `[debug] cli end`
- **AND** standard error does not contain `connect failed`
- **AND** the listener receives no request whose step is `ipc` or `cli`

#### Scenario: Default threshold hides the socket debug

- **WHEN** no listener is bound and a user runs `variant list` with no log flag
- **THEN** standard error does not contain a line that starts with `[debug]`

#### Scenario: Below the threshold still goes to the socket

- **WHEN** the threshold is `warn`, a listener is accepting connections, and an info event is emitted
- **THEN** standard error does not contain that event's message
- **AND** the listener receives a `log` request for that info event

#### Scenario: Write timeout is one debug line

- **WHEN** a listener accepts the connection but never answers, and the CLI emits two info events with the threshold at `debug`
- **THEN** standard error does not contain `write failed`
- **AND** standard error does not contain `[debug] cli end`
- **AND** the CLI finishes its queued socket sends within 1.8 seconds of the first event

#### Scenario: Write timeout is silent at the default threshold

- **WHEN** a listener accepts the connection but never answers, and the CLI emits two info events with the default threshold
- **THEN** standard error does not contain `write failed`
- **AND** standard error does not contain a line that starts with `[warn]`

#### Scenario: A pending connect does not hold the command

- **WHEN** the socket accepts no connection until after the command has finished, and a user runs `variant list` for a project whose list exits 0
- **THEN** the process exits 0 without waiting for that accept
- **AND** the command result is the list

#### Scenario: A later connect delivers the queue

- **WHEN** the first connect fails, a listener is then accepting, and the process is still alive when the later connect runs
- **THEN** the listener receives the queued `log` requests in the order the events were emitted
- **AND** the command result is unchanged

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

### Requirement: Short verbosity flags

The CLI SHALL accept the global flags `-v`, `-vv` and `-vvv`, before and after the command name. `-v` SHALL set the log threshold to `info`, `-vv` to `debug` and `-vvv` to `trace`. A longer run of `v` SHALL select `trace`. When `--log-level` is also given, it SHALL win. `-v` SHALL NOT be the short form of `--verbose`, and no command SHALL declare a short flag `-v`. `--verbose` SHALL keep its meaning as richer command output and SHALL NOT change the log threshold.

#### Scenario: One v is info

- **WHEN** a user runs `variant -v list` or `variant list -v` and the library emits an info event
- **THEN** standard error contains a line that starts with `[info]`
- **AND** standard output is the list text and not the verbose list

#### Scenario: Two and three v

- **WHEN** a user runs `variant list -vv` and the library emits a debug event
- **THEN** standard error contains a line that starts with `[debug]`
- **AND** with `-vvv` and a trace event, it contains a line that starts with `[trace]`

#### Scenario: Log level wins

- **WHEN** a user runs `variant list -vvv --log-level=error`
- **THEN** the threshold is `error`

#### Scenario: Verbose stays a richer result

- **WHEN** a user runs `variant list --verbose` and the library emits a debug event during that command
- **THEN** standard output is the verbose list text
- **AND** standard error does not contain a line that starts with `[debug]`
