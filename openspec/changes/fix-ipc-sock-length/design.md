## Context

`socketPath(startDir)` in `variant-ipc` returns one path. Three kinds of caller use it: the extension (`bindSockets` in `variant-vscode`, which listens), the CLI and MCP (`ipc-vscode.ts`, `editor-log.ts`, `chat-emoji.ts`, which connect), and tests. `bindSockets` swallows every bind error. See proposal.md for the failure.

The limit is the operating system's `sun_path`: 104 bytes on macOS including the terminator. The Node bundled with the editor enforces it with `EINVAL`; a plain Node or Bun on the same machine may accept a longer path, so the failure appears only inside the extension host.

## Goals / Non-Goals

**Goals:**
- A workspace gets a working editor socket however deep its main checkout is.
- Listener and clients agree on the candidate paths with no negotiation and no state shared between processes.
- A skipped path is always visible in the log.

**Non-Goals:**
- Making the `.vscode` token and owner files location-independent.
- Detecting the limit up front per platform.
- Cleaning up the old `variant-worktrees.sock` name.

## Decisions

**The list is the contract.** `socketPath` becomes `socketPaths(startDir): string[]` (the user asked for "a list"; the plural name says so). Both listener and client derive it from `resolveMainVscodeDir`, so the extension and the CLI compute the same list as long as they see the same directory. Alternative: a single path that is shortened when it is long. Rejected: the shortened path would be a second code path that only long workspaces exercise, and a list lets the common case keep its readable `.vscode/vw.sock`.

**Bind by trying, not by measuring.** The listener tries each path and treats a bind error as "skip". It does not compare the length with a constant. The real limit depends on the platform and on the Node build; the only reliable answer is the bind error. The same code covers other bind failures (permissions, a read-only directory). A live listener is the one exception: it is an answer, not a failure, so it ends the search.

**Client tries by connecting.** `connect` accepts the list and uses the first path that connects. An absent or stale file at the first path falls through to the fallback quietly: an unreachable editor is the normal case for the CLI and must not warn.

**`vw.sock` first.** The shorter name saves 12 characters, which alone fixes some workspaces, and keeps the file next to the other editor state. The fallback is `$TMPDIR/variant-worktrees/vw-<hash>.sock` with `<hash>` the first 12 hex digits of the SHA-256 of the resolved `.vscode` directory: stable across processes, short (about 90 characters with a macOS per-user `$TMPDIR`), and unique per main checkout. `os.tmpdir()` reads `$TMPDIR`.

**Fallback directory safety.** A shared temporary directory (Linux `/tmp`) lets another user create `variant-worktrees` first. The directory is created `0700`; an existing one is used only when it belongs to the current user and has no group or other access. The socket itself keeps its owner-only mode.

**Warn on skip, error on nothing.** One `warn` per skipped path with step `listen`, naming the path, the reason and the next candidate. One `error` when the list is exhausted. `bindSockets` stops swallowing the failure: it logs through the shared log stream, which the extension already writes to its channel.

**The listener reports where it bound.** `start()` resolves with the bound path; `bindSockets` keeps listeners keyed by the joined list so repeated resolutions share one.

## Risks / Trade-offs

- [Version skew: an old CLI looks for `variant-worktrees.sock`, a new extension binds `vw.sock`] → Both ship in one release; a leftover old file is stale and ignored. Recorded as breaking in the changelog.
- [`$TMPDIR` differs between the extension host and the CLI, for example inside a sandboxed agent shell, so a fallback socket is not found] → Only workspaces that need the fallback are affected, and they have no working socket today. The warn line names the path so it can be checked.
- [Stale files accumulate in `$TMPDIR/variant-worktrees`] → The listener removes its file on stop and exit; a killed host leaves one, replaced on the next start, and the operating system clears the temporary directory.
- [A hash collision of two main directories] → 48 bits for a handful of checkouts per user; a collision looks like a live foreign socket and fails loudly.

## Migration Plan

Ship the extension and the CLI together. No data migration. Rollback is the previous release: it ignores `vw.sock` and the fallback directory.
