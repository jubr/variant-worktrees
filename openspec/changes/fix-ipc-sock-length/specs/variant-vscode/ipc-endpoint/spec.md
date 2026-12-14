## MODIFIED Requirements

### Requirement: Activation binds the resolved socket

When the extension activates, it SHALL listen for the workspace folder on the first path of its socket path list that binds: `{resolveMainVscodeDir}/vw.sock`, else `$TMPDIR/variant-worktrees/vw-<hash>.sock`. Distinct socket path lists SHALL each get a listener. Repeated resolutions of one list SHALL share one listener. When no workspace folder is open, it SHALL NOT create a socket. A path that was skipped SHALL be visible in the Variant Worktrees log channel as a warning, and a list where no path binds SHALL be visible there as an error; a bind failure SHALL NOT pass silently.

#### Scenario: Worktree workspace in a symlink container

- **WHEN** the extension activates with workspace folder `/work/vw/_v-lib-ipc` in the linked checkout layout
- **THEN** a listener accepts connections on `/work/vw/variant-worktrees/.vscode/vw.sock`
- **AND** `/work/vw/_v-lib-ipc/.vscode/vw.sock` is absent

#### Scenario: Main checkout workspace

- **WHEN** the extension activates with workspace folder `/work/vw/variant-worktrees` in the linked checkout layout
- **THEN** a listener accepts connections on `/work/vw/variant-worktrees/.vscode/vw.sock`

#### Scenario: Single-repo workspace

- **WHEN** the extension activates with workspace folder `/work/_v-lib-ipc` in the single-repo layout
- **THEN** a listener accepts connections on `/work/.vscode/vw.sock`

#### Scenario: Two folders, one socket path

- **WHEN** the extension activates with workspace folders `/work/vw` and `/work/vw/variant-worktrees` and both resolve to `/work/vw/variant-worktrees/.vscode/vw.sock`
- **THEN** one listener accepts connections on that path

#### Scenario: Path too long for the operating system

- **WHEN** the extension activates for a workspace whose `{resolveMainVscodeDir}/vw.sock` is longer than the operating system allows for a socket path
- **THEN** a listener accepts connections on `$TMPDIR/variant-worktrees/vw-<hash>.sock` for the hash of `resolveMainVscodeDir`
- **AND** the Variant Worktrees log channel has one warning that names both paths

#### Scenario: No path binds

- **WHEN** the extension activates and neither path of the list can be bound
- **THEN** the Variant Worktrees log channel has one error that names both paths
- **AND** the activation still completes

#### Scenario: No workspace folder

- **WHEN** the extension activates with no workspace folder
- **THEN** it does not create `.vscode/vw.sock`

### Requirement: Deactivation removes sockets this activation bound

When the extension deactivates, it SHALL remove each socket file bound during that activation, at whichever path of the list it bound, and deactivation SHALL complete even when a client still holds an open connection to that socket. It SHALL leave a socket that this activation failed to bind because another listener already owns it.

#### Scenario: Deactivate unlinks the socket

- **WHEN** the extension activated for `/work/vw/variant-worktrees` and then deactivates
- **THEN** `/work/vw/variant-worktrees/.vscode/vw.sock` is gone

#### Scenario: Deactivate unlinks the fallback socket

- **WHEN** the extension activated and bound the fallback path `$TMPDIR/variant-worktrees/vw-<hash>.sock` and then deactivates
- **THEN** that file is gone

#### Scenario: Deactivate with a connected client

- **WHEN** the extension activated for `/work/vw/variant-worktrees`, a client holds a connection open to its socket, and the extension then deactivates
- **THEN** deactivation completes
- **AND** `/work/vw/variant-worktrees/.vscode/vw.sock` is gone

#### Scenario: Live foreign socket survives deactivation

- **WHEN** another listener already owns `/work/.vscode/vw.sock`, this activation does not take it over, and the extension then deactivates
- **THEN** that socket file remains and still accepts connections
