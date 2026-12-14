## Why

The editor socket lives at `{main .vscode}/variant-worktrees.sock`. On macOS a Unix socket path holds at most 103 characters, and the Node bundled with the editor rejects a longer one (`EINVAL`). A workspace whose main checkout sits in a deep directory gets no socket, and the extension swallows the failure: no socket file, no log line, and every request that needs the editor (`variant chat phase`, the `log` relay from the CLI and MCP) silently goes nowhere.

## What Changes

- The socket file name in the `.vscode` directory becomes the shorter `vw.sock`.
- A start directory now maps to an ordered list of socket paths instead of one path:
  1. `{resolveMainVscodeDir}/vw.sock`
  2. `$TMPDIR/variant-worktrees/vw-<hash>.sock`, where `<hash>` derives from the path `resolveMainVscodeDir` returned.
- A listener binds the first path in the list that works. When a path fails to bind (for example because it is too long), it emits a `warn` log event and tries the next one.
- A client connects to the first path in the list that accepts a connection.
- A listener that cannot bind any path reports it instead of failing silently.
- **BREAKING**: the file `.vscode/variant-worktrees.sock` is no longer created or read. Clients and extensions of different versions do not find each other until both are updated; a leftover old file is harmless.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `variant-ipc/unix-socket`: the socket path becomes an ordered list (`vw.sock`, then the temp-directory fallback); the listener binds the first usable path and warns on a fallback; the client connects to the first live path.
- `variant-vscode/ipc-endpoint`: activation binds the first usable path of the list; a fallback binding is visible in the channel; deactivation removes whichever file was bound.

## Impact

- `packages/variant-ipc` (`socketPath` becomes a list, `createListener` and `connect` take it), and its callers in `variant-cli`, `variant-mcp` and `variant-vscode`.
- `.gitignore` entry, `docs/vscode/socket-ipc.md`, and the changelogs.
- Non-goals: moving the token and owner files that also live in the main `.vscode` directory; changing `resolveMainVscodeDir`; cleaning up old `variant-worktrees.sock` files; any change to the request/response protocol.
