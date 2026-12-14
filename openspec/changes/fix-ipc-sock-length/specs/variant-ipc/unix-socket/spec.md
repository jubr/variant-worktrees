## RENAMED Requirements

- FROM: `### Requirement: Socket path is the resolved .vscode directory plus the file name`
- TO: `### Requirement: Socket paths are an ordered list`

## MODIFIED Requirements

### Requirement: Socket paths are an ordered list

For a start directory the package SHALL give an ordered list of socket paths, and every process that asks for the same start directory, or for two directories that resolve to the same `resolveMainVscodeDir` result, SHALL get the same list. The first path SHALL be the directory from `resolveMainVscodeDir` joined with the file name `vw.sock`. The second path SHALL be `vw-<hash>.sock` inside the directory `variant-worktrees` of the operating system's temporary directory (`$TMPDIR` when set), where `<hash>` is the first 12 lowercase hexadecimal digits of the SHA-256 of the `resolveMainVscodeDir` result as UTF-8. This package SHALL NOT choose a different `.vscode` directory.

#### Scenario: Join the file name

- **WHEN** `resolveMainVscodeDir` returns `/work/vw/variant-worktrees/.vscode`
- **THEN** the first socket path is `/work/vw/variant-worktrees/.vscode/vw.sock`

#### Scenario: Single-repo directory

- **WHEN** `resolveMainVscodeDir` returns `/work/.vscode`
- **THEN** the first socket path is `/work/.vscode/vw.sock`

#### Scenario: Fallback path is derived from the resolved directory

- **WHEN** `$TMPDIR` is `/tmp/u1` and `resolveMainVscodeDir` returns `/work/.vscode`
- **THEN** the second socket path is `/tmp/u1/variant-worktrees/vw-<hash>.sock`
- **AND** `<hash>` is the first 12 hexadecimal digits of the SHA-256 of `/work/.vscode`

#### Scenario: Two start directories, one list

- **WHEN** a main checkout and one of its worktrees resolve to the same `resolveMainVscodeDir` result
- **THEN** both give the same list of socket paths

## ADDED Requirements

### Requirement: Listener binds the first path that works

Starting a listener on a list of socket paths SHALL try the paths in order and bind the first one that binds. A path that cannot be bound, for example because the operating system rejects its length, SHALL be skipped. Each skipped path SHALL emit one `warn` event whose step is `listen` and whose message names the skipped path, the reason, and the path tried next. A path where a live listener already accepts connections SHALL NOT be skipped: the start SHALL fail as it does for a single path. When no path binds, the start SHALL fail with a message naming every path and its reason, and SHALL emit one `error` event whose step is `listen`. A directory created for the second path SHALL allow only its owner to access it, and an existing directory for it SHALL be used only when it belongs to the current user and allows no access to group or others; otherwise that path SHALL be skipped.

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
- **AND** the start fails

#### Scenario: Nothing binds

- **WHEN** no path of the list can be bound
- **THEN** the start fails with a message that names every path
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
