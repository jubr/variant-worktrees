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

## Decisions

**The list is the contract.** `socketPath` becomes `socketPaths(startDir): string[]` (the user asked for "a list"; the plural name says so). Both listener and client derive it from `resolveMainVscodeDir`, so the extension and the CLI compute the same list as long as they see the same directory. Alternative: a single path that is shortened when it is long. Rejected: the shortened path would be a second code path that only long workspaces exercise, and a list lets the common case keep its readable `.vscode/vw.sock`.

**Bind by trying, not by measuring.** The listener tries each path and treats a bind error as "skip". It does not compare the length with a constant. The real limit depends on the platform and on the Node build; the only reliable answer is the bind error. The same code covers other bind failures (permissions, a read-only directory). A live listener is the one exception: it is an answer, not a failure, so it ends the search.

**Client tries by connecting.** `connect` accepts the list and uses the first path that connects. An absent or stale file at the first path falls through to the fallback quietly: an unreachable editor is the normal case for the CLI and must not warn.

**`vw.sock` first.** The shorter name saves 12 characters, which alone fixes some workspaces, and keeps the file next to the other editor state.

**The platform directory does not come from the environment.** A fallback is only useful when the extension host and a CLI in some shell find the same file. `$TMPDIR` is not that: on macOS it is a per-login directory under `/var/folders`, CI jobs set it per job, and agent sandboxes replace it. So the last bindable path lives in a fixed directory per platform: `/tmp/variant-worktrees` on macOS and Linux (about 50 characters in total, well under the limit), and `<home>\AppData\Local\Temp\variant-worktrees` on Windows, built from the home directory and not from `%TEMP%`. The file name carries the hash, so no per-user name is needed. Alternative: `os.tmpdir()`. Rejected for the reason above.

**`$TMPDIR` is supported, listed before the platform path, and avoided otherwise.** A sandbox may forbid writing to `/tmp` while allowing `$TMPDIR`. The path is listed only when `$TMPDIR` is set and gives a path other than the platform one, so the common case has two entries. The cost: when the first path fails and `$TMPDIR` differs between the listener and a client, the client misses the socket bound under the listener's `$TMPDIR`. That is limited to workspaces whose first path fails.

**`<hash>`** is the first 12 hex digits of the SHA-256 of the resolved `.vscode` directory: stable across processes and unique per main checkout.

**Fallback directory safety.** A shared temporary directory lets another user create `variant-worktrees` first. It is created `0700`; an existing one is used only when it belongs to the current user and has no group or other access, otherwise the path is skipped. The socket itself keeps its owner-only mode.

**Testability.** The platform, home directory and `$TMPDIR` are inputs of the function that builds the list, defaulting to the real ones, so the scenarios for all three platforms run on one machine and the fallback binds under a test temporary directory.

**Warn on skip, error on nothing.** One `warn` per skipped path with step `listen`, naming the path, the reason and the next candidate. One `error` when the list is exhausted. `bindSockets` stops swallowing the failure: it logs through the shared log stream, which the extension already writes to its channel.

**The listener reports where it bound.** `start()` resolves with the bound path; `bindSockets` keeps listeners keyed by the joined list so repeated resolutions share one.

**The extension checks the CLI version, not the protocol.** A new extension binds `vw.sock` while a CLI from before this change looks for another file, so editor requests (`variant chat phase`, the log relay) from that CLI reach nobody. The reverse works: a new CLI also reads the old name. Negotiating at connect time cannot help, because the old client never connects to the new file. So the extension runs `mise x -- variant --version` in the workspace once per activation (the command the project's Mise tools provide, as every project command runs; Mise binary resolved as for the extension's other Mise calls: the `variant.mise.binPath` setting, else `resolveMiseBinary`), compares the numeric `major.minor.patch` of its first token with `minimumVariantVersion` in code, and shows one warning notification when it is lower. The numeric core only: a branch build `0.1.3-feature-4-ab12` counts as `0.1.3`, so builds of the fix are not flagged. A missing `variant`, a failing probe or an unparseable output stays silent: not having the CLI is not an error. The probe is asynchronous with a timeout and never delays activation. The constant lives in its own small module in `variant-vscode`; `CONTRIBUTING.md` says when to bump it (when the extension starts to rely on CLI behavior that older releases lack), with a pointer to the code. Its first value is the release that ships this change. Alternative: put the check in `variant-api` beside the Bun check. Rejected: that check logs a warning during a lifecycle operation, and a log line is not noticed in the editor, while an extension notification is.

**The notification can fix itself.** The `mise upgrade` button runs `mise upgrade --bump --no-global packslip:jubr/variant-worktrees` in the workspace with the same Mise executable: `--bump` because the pinned range would otherwise keep the old release, `--no-global` so the global config is left alone. Whether a bleed build is active is read from Mise (`mise ls --current --json packslip:jubr/variant-worktrees` reporting the version `bleed`), not from the version string: only the bleed alias makes `mise upgrade` a no-op. The notification then says so; the button stays, as the person may drop the alias afterwards.

## Risks / Trade-offs

- [A sandbox allows neither `/tmp` nor the `$TMPDIR` the extension host bound under] → The workspace then has no reachable fallback; the warn line names every path so it can be diagnosed. Only workspaces whose first path fails are affected, and they have no socket today.
- [Windows: Node serves local sockets there as named pipes, so a file path may not bind] → The Windows path is the best candidate for a file socket; if it fails, the same warn and error lines say so. No Windows behavior exists to regress.
- [Stale files accumulate in the fallback directory] → The listener removes its file on stop and exit; a killed host leaves one, replaced on the next start.
- [A hash collision of two main directories] → 48 bits for a handful of checkouts per user; a collision looks like a live foreign socket and fails loudly.

- [No Mise is found: the setting is empty and `resolveMiseBinary` finds none] → The check stays silent then; it only warns about a CLI it ran and parsed. A `variant` that is not managed by Mise is not seen either.

## Migration Plan

No data migration. Rollback is the previous release: it ignores `vw.sock` and the fallback directories.
