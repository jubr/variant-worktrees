## RENAMED Requirements

- FROM: `### Requirement: Socket path is the resolved .vscode directory plus the file name`
- TO: `### Requirement: Socket paths are an ordered list`

## MODIFIED Requirements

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

## ADDED Requirements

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
