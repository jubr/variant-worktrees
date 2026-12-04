## MODIFIED Requirements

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
