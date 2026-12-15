# variant-ipc Specification

## Purpose

Unix domain socket for editor requests. Lifecycle commands stay in `variant-api`. Messages that do cross the socket use the same `{name, args}` JSON shape.

## Requirements

### Requirement: Socket paths are an ordered list

For a start directory the package SHALL give an ordered list of socket paths, and every process of one user that asks for the same start directory, or for two directories that resolve to the same `resolveMainVscodeDir` result, SHALL get the same list. The list SHALL begin with these paths, in this order:

1. The directory from `resolveMainVscodeDir` joined with the file name `vw.sock`.
2. `vw-<hash>.sock` inside the directory `variant-worktrees` of `$TMPDIR`, only when `$TMPDIR` is set and the resulting path differs from the third path.
3. `vw-<hash>.sock` inside a directory of the platform's temporary location that does not depend on `$TMPDIR` or any other environment variable: `/tmp/variant-worktrees` on macOS and Linux, and `<home>\AppData\Local\Temp\variant-worktrees` on Windows, where `<home>` is the user's home directory and `%TEMP%` is not used.

`<hash>` SHALL be the first 12 lowercase hexadecimal digits of the SHA-256 of the `resolveMainVscodeDir` result as UTF-8. The package SHALL NOT bind a path beyond these three. This package SHALL NOT choose a different `.vscode` directory.

#### Scenario: Join the file name

- **WHEN** `resolveMainVscodeDir` returns `/work/vw/variant-worktrees/.vscode`
- **THEN** the first socket path is `/work/vw/variant-worktrees/.vscode/vw.sock`

#### Scenario: Single-repo directory

- **WHEN** `resolveMainVscodeDir` returns `/work/.vscode`
- **THEN** the first socket path is `/work/.vscode/vw.sock`

#### Scenario: TMPDIR path comes before the platform path

- **WHEN** `$TMPDIR` is `/var/folders/ab/T` and `resolveMainVscodeDir` returns `/work/.vscode`
- **THEN** the second socket path is `/var/folders/ab/T/variant-worktrees/vw-<hash>.sock`
- **AND** `<hash>` is the first 12 hexadecimal digits of the SHA-256 of `/work/.vscode`

#### Scenario: No TMPDIR

- **WHEN** `$TMPDIR` is unset
- **THEN** the list has no path inside a `$TMPDIR` directory
- **AND** the second socket path is the platform path

#### Scenario: TMPDIR equals the platform directory

- **WHEN** the platform is Linux and `$TMPDIR` is `/tmp`
- **THEN** the list holds `/tmp/variant-worktrees/vw-<hash>.sock` once

#### Scenario: Platform path ignores the environment

- **WHEN** the platform is macOS or Linux, whatever `$TMPDIR` is
- **THEN** the platform socket path is `/tmp/variant-worktrees/vw-<hash>.sock`

#### Scenario: Windows platform path

- **WHEN** the platform is Windows and the home directory is `C:\Users\me`
- **THEN** the platform socket path is `C:\Users\me\AppData\Local\Temp\variant-worktrees\vw-<hash>.sock`

#### Scenario: Two start directories, one list

- **WHEN** a main checkout and one of its worktrees resolve to the same `resolveMainVscodeDir` result
- **THEN** both give the same list of socket paths

### Requirement: Listener binds an owner-only socket

Starting a listener on a socket path SHALL create missing parent directories for that path, bind the Unix domain socket, and set the socket so only the owner can read and write it. A directory created for the socket SHALL allow only the owner to access it. An existing directory SHALL keep its current mode.

#### Scenario: First listen creates the socket

- **WHEN** a listener starts for `/work/variant-worktrees/.vscode/variant-worktrees.sock` and `/work/variant-worktrees/.vscode` does not exist
- **THEN** that path exists as a Unix domain socket
- **AND** group and other permission bits on the socket are clear
- **AND** group and other permission bits on `/work/variant-worktrees/.vscode` are clear

#### Scenario: Existing directory keeps its mode

- **WHEN** `/work/.vscode` already exists with mode `0755` and a listener starts for `/work/.vscode/variant-worktrees.sock`
- **THEN** `/work/.vscode` remains mode `0755`
- **AND** the new socket grants access only to the owner

### Requirement: Stale socket is replaced and a live socket is kept

When the socket path exists and no listener accepts connections, a new listener SHALL remove that path and bind. When a listener already accepts connections, a second listener SHALL fail and SHALL leave the existing socket in place.

#### Scenario: Leftover socket file is replaced

- **WHEN** `/work/.vscode/variant-worktrees.sock` exists and no process accepts connections on it
- **THEN** starting a listener removes that file, binds a new socket, and accepts a connection

#### Scenario: Live listener is not replaced

- **WHEN** a listener is already accepting connections on `/work/.vscode/variant-worktrees.sock`
- **THEN** starting a second listener fails
- **AND** the first listener still accepts connections

### Requirement: Request JSON uses the API command object

A connection SHALL exchange UTF-8 JSON values, one value per line, terminated by a newline. A request line SHALL be an object with string `name` and object `args`. A success response line SHALL be the handler's return value, with no added envelope. A failed request SHALL respond with an object `{"error":{"message":"<text>"}}` whose message is non-empty. Requests on one connection SHALL be answered in order. The listener SHALL keep serving other connections when one request fails. This package SHALL NOT call `variant-api`.

#### Scenario: Command object round trip

- **WHEN** a client sends `{"name":"create","args":{"slug":"test-feature"}}` followed by a newline and the handler returns `{"slug":"test-feature"}`
- **THEN** the handler receives `name` `create` and `args` `{"slug":"test-feature"}`
- **AND** the response line is `{"slug":"test-feature"}`
- **AND** `variant-api` does not run

#### Scenario: Handler failure

- **WHEN** a client sends `{"name":"list","args":{}}` followed by a newline and the handler fails
- **THEN** the response line has a non-empty `error.message`
- **AND** `variant-api` does not run

#### Scenario: Invalid line

- **WHEN** a client sends `not-json` followed by a newline
- **THEN** the response line has a non-empty `error.message`
- **AND** the listener still accepts a later request on a new connection

#### Scenario: Two sequential requests

- **WHEN** a client sends two request lines on the same connection
- **THEN** the first response line is the first handler result and the second response line is the second handler result

### Requirement: Connect does not create a socket

A client connect SHALL NOT create the socket file. Connecting to a path that is not a live socket SHALL fail.

#### Scenario: Connect without a listener

- **WHEN** a client connects to `/work/.vscode/variant-worktrees.sock` and no listener is bound there
- **THEN** the connect attempt fails
- **AND** the client does not create that socket file

### Requirement: Stopping the listener removes its socket

Stopping a listener SHALL remove the socket file that listener bound, and SHALL complete even when clients still hold open connections: those connections SHALL be closed and SHALL NOT delay or prevent the removal. It SHALL NOT remove a socket that another live listener still owns.

#### Scenario: Stop unlinks the socket

- **WHEN** a listener bound `/work/.vscode/variant-worktrees.sock` and then stops
- **THEN** that socket file is gone

#### Scenario: Open client connection does not block removal

- **WHEN** a client holds a connection open to a listener bound at `/work/.vscode/variant-worktrees.sock` and the listener stops
- **THEN** the stop completes
- **AND** that socket file is gone
- **AND** the client's connection is closed

#### Scenario: Failed second listener does not unlink the live socket

- **WHEN** a second listener fails because the first listener is live, and the second listener then stops
- **THEN** the first listener's socket file remains

### Requirement: Process exit removes the socket

A listener that is bound SHALL remove its socket file when its process exits without the listener having been stopped. The removal SHALL be synchronous, so it completes during process exit, and SHALL apply only while the path is still the file that listener bound: a different file at that path SHALL stay. A listener that has stopped SHALL NOT remove anything at process exit. A process that is killed without running exit handlers leaves its file; the next listener on that path SHALL replace it as a stale socket.

#### Scenario: Exit without stop unlinks the socket

- **WHEN** a process binds a listener on `/work/.vscode/variant-worktrees.sock` and exits without stopping it
- **THEN** that socket file is gone

#### Scenario: Exit leaves a replaced file alone

- **WHEN** a process binds a listener on `/work/.vscode/variant-worktrees.sock`, the file is removed, another server binds the same path, and the first process then exits without stopping the listener
- **THEN** the other server's socket file remains

#### Scenario: Exit after stop removes nothing

- **WHEN** a listener stops, another server then binds the same path, and the first process then exits
- **THEN** the other server's socket file remains

#### Scenario: Killed process leaves a replaceable file

- **WHEN** a process holding a listener on `/work/.vscode/variant-worktrees.sock` is killed with SIGKILL
- **THEN** the socket file may remain
- **AND** a new listener started on that path replaces it and accepts connections

### Requirement: Listener emits log events

The listener SHALL emit log events on the shared log stream and SHALL NOT depend on `variant-api` to do so. An invalid JSON line and an invalid request SHALL each emit one `warn` event whose step is `request` and whose message is the same text as the socket error. A second listener that finds a live socket SHALL emit one `error` event whose step is `listen` and whose message names the socket path, and SHALL still fail and leave the live socket in place. A successful request SHALL NOT emit a log event. A handler failure SHALL NOT add a second log event.

#### Scenario: Invalid JSON emits a warning

- **WHEN** a client sends `not-json` followed by a newline and a host is receiving events
- **THEN** the socket response still has a non-empty `error.message`
- **AND** one warn event has step `request` and that same message

#### Scenario: Live socket emits an error

- **WHEN** a listener is already accepting connections and a second listener starts on that path
- **THEN** the second listener fails, the first socket stays, and one error event has step `listen` and names the path

#### Scenario: Success stays quiet

- **WHEN** a client sends a valid request and the handler returns
- **THEN** no log event is emitted for that request

### Requirement: Listener binds the first path that works

Starting a listener on the list of socket paths SHALL try the paths in order and bind the first one that binds, and SHALL bind none beyond the first three. A path that cannot be bound, for example because the operating system rejects its length, SHALL be skipped. Each skipped path that is followed by another path SHALL emit one `warn` event whose step is `listen` and whose message names the skipped path, the reason, and the path tried next. A path where a live listener already accepts connections SHALL NOT be skipped: the start SHALL fail as it does for a single path. When no path binds, the start SHALL fail with a message naming every path tried and its reason, and SHALL emit one `error` event whose step is `listen`. A directory created for a path outside the `.vscode` directory SHALL allow only its owner to access it, and an existing directory for such a path SHALL be used only when it belongs to the current user and allows no access to group or others; otherwise that path SHALL be skipped.

#### Scenario: First path binds

- **WHEN** a listener starts on `/work/.vscode/vw.sock` and a fallback path
- **THEN** the socket is bound at `/work/.vscode/vw.sock`
- **AND** the fallback path does not exist
- **AND** no `warn` event is emitted

#### Scenario: Too long first path falls back

- **WHEN** a listener starts on a first path that the operating system rejects for its length and a fallback path that fits
- **THEN** the socket is bound at the fallback path and accepts a connection
- **AND** one `warn` event has step `listen` and names the first path and the fallback path

#### Scenario: Live first path does not fall back

- **WHEN** a listener already accepts connections on the first path and a second listener starts on the same list
- **THEN** the second listener fails
- **AND** the first socket stays
- **AND** the fallback path does not exist

#### Scenario: Unsafe fallback directory is skipped

- **WHEN** the first path cannot be bound and the directory of the fallback path exists with group or other access
- **THEN** the fallback path is skipped with a `warn` event
- **AND** the start fails when no other path binds

#### Scenario: Nothing binds

- **WHEN** no path of the list can be bound
- **THEN** the start fails with a message that names every path tried
- **AND** one `error` event has step `listen`

### Requirement: Connect uses the first path that accepts

A client connecting to a list of socket paths SHALL try the paths in order and use the first one that accepts a connection. A path that is absent, stale, or not connectable SHALL be skipped without a log event. When no path accepts, the connect SHALL fail. A connect SHALL NOT create any socket file.

#### Scenario: Listener on the first path

- **WHEN** a listener is bound at the first path and a client connects to the list
- **THEN** the client is served by that listener

#### Scenario: Listener on the fallback path

- **WHEN** a listener is bound only at the fallback path and a client connects to the list
- **THEN** the client is served by that listener

#### Scenario: Stale first path

- **WHEN** a file that no process listens on exists at the first path and a listener is bound at the fallback path
- **THEN** the client is served by the listener at the fallback path

#### Scenario: No listener anywhere

- **WHEN** no listener is bound at any path of the list
- **THEN** the connect fails
- **AND** no socket file is created
