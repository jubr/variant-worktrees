## Why

The editor socket lives at `{main .vscode}/variant-worktrees.sock`. On macOS a Unix socket path holds at most 103 characters, and the Node bundled with the editor rejects a longer one (`EINVAL`). A workspace whose main checkout sits in a deep directory gets no socket, and the extension swallows the failure: no socket file, no log line, and every request that needs the editor (`variant chat phase`, the `log` relay from the CLI and MCP) silently goes nowhere.

## What Changes

- The socket file name in the `.vscode` directory becomes the shorter `vw.sock`.
- A start directory now maps to an ordered list of socket paths instead of one path:
  1. `{resolveMainVscodeDir}/vw.sock`
  2. `$TMPDIR/variant-worktrees/vw-<hash>.sock`, only when `$TMPDIR` is set and names another location than the third path. The variable is supported but not relied on: it differs between CI jobs, sandboxes and shells.
  3. `vw-<hash>.sock` in a fixed `variant-worktrees` directory of the platform's temporary location (`/tmp` on macOS and Linux, the home-based `AppData\Local\Temp` on Windows), the same for every process of the user whatever its environment.

  `<hash>` derives from the path `resolveMainVscodeDir` returned.
- A listener binds the first path in the list that works. When a path fails to bind (for example because it is too long), it emits a `warn` log event and tries the next one.
- A client connects to the first path in the list that accepts a connection.
- A listener that cannot bind any path reports it instead of failing silently.
- The extension tells the user when the `variant` command that Mise provides for the workspace is older than the first release that understands the new socket paths, because an old CLI cannot find the socket of a new extension. The notification has a button that runs `mise upgrade --bump --no-global packslip:jubr/variant-worktrees`, and it says when a bleed build is the active one.

## Capabilities

### New Capabilities

- `variant-vscode/cli-version`: the extension compares the version of the `variant` command that `mise x --` runs in the workspace with a minimum it declares and shows a notification with an upgrade button when it is lower.

### Modified Capabilities

- `variant-ipc/unix-socket`: the socket path becomes an ordered list (`vw.sock`, then a `$TMPDIR` one, then the platform temp-directory one); the listener binds the first usable path and warns on a fallback; the client connects to the first live path.
- `variant-vscode/ipc-endpoint`: activation binds the first usable path of the list; a fallback binding is visible in the channel; deactivation removes whichever file was bound.

## Impact

- `packages/variant-ipc` (`socketPath` becomes a list, `createListener` and `connect` take it), and its callers in `variant-cli`, `variant-mcp` and `variant-vscode`; a version check module in `variant-vscode`; one line in `CONTRIBUTING.md`.
- `.gitignore` entry, `docs/vscode/socket-ipc.md`, and the changelogs.
- Non-goals: moving the token and owner files that also live in the main `.vscode` directory; changing `resolveMainVscodeDir`; any change to the request/response protocol.
