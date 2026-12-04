## Context

See proposal.md for why. Operational files are parsed with `StateFileSchema.parse` and `RuntimeSchema.parse` (`packages/variant-config/src/local.ts`). Those schemas are `strictObject`, so an unknown key throws. `parseConfig` already turns unknown keys of `variants.yaml` into `config.warnings` and leaves every other violation as a throw. `readRuntimes` catches a throw and returns the directory in `errors`; `runtimeBySlug` drops that list, so the variant disappears from `list`. `printWarnings` runs once, before `execute`. The three debug lines are `logD` calls in `packages/variant-cli/src/ipc-vscode.ts` (`connected`, `write failed`, `end`).

Cursor's `registerMCPServer` sets the server name to `extension-${sanitizedName}` and the identifier to `user-${extensionId}-${name}` when there is no project path. With extension id `jubr.variant-worktrees` and registered name `variant`, the row is `user-jubr.variant-worktrees-extension-variant`. `$registerMCPServer` reads only `name` and `server`.

## Goals / Non-Goals

**Goals:**

- One reader for operational files that drops the bad part, records a warning, and returns the rest.
- Those warnings land on `config.warnings` and are printed, including warnings discovered while the command runs.
- The socket sink keeps its write timeout, without the three debug lines. A connect that has not succeeded does not block the command. Connect failure is one trace line.

**Non-Goals:**

- A mode flag on `parseConfig` that softens `variants.yaml`. Structural errors there stay throws.
- Persisting a cleaned file on read. The in-memory drop is what the command uses; a later write saves whatever that command writes.
- Renaming the extension id, or the VS Code provider id and label, which stay `variant`.

## Decisions

### 1. Operational reads go through a recovering parser, not `schema.parse`

`parseConfig` stays strict for non-unknown-key issues, because `variants.yaml` uses it. A new helper next to it, used only by the operational readers, loops like `parseConfig`: delete unknown keys and warn `<file>: unknown key <path>`. When other issues remain, delete the smallest failing value (the last path segment) and warn with the file and that path. If a pass deletes nothing, or the root is not an object, the file contributes no state and one warning names the file. YAML that does not parse, and a read that throws, take that same path. A `state.yaml` that exists and cannot be used does not fall through to `variants.local.yaml`.

Alternative: loosen the Zod objects to `strip` and ignore bad values. That would hide the warning and still fail a nested bad value. Rejected.

### 2. Warnings join `config.warnings`, and the CLI prints again after `execute`

`readRuntimeState` returns the warnings of that read. `loadConfig` appends the loaded directory's operational warnings when it builds `config.warnings`. `readRuntimes` returns the same warnings and does not put a recoverable problem in `errors`. `runtimeBySlug` appends discovery warnings onto `context.config.warnings`. Other operations that call `readRuntime` / `readRuntimeState` on a worktree append that read's warnings onto the same array. `printWarnings` already dedupes. Call it again after `execute` so a warning found mid-command still reaches stderr. Standard output stays free of `warning:`.

Alternative: a process-global warning list beside the config. Rejected. The spec puts them on the resolved configuration, which `variant config` and the MCP config tool already return.

### 3. Queue the editor log, and do not await a connect that has not succeeded

Remove the `connected`, `write failed`, and `end` emissions. Emit connect failure with `logT`, step `ipc`, once: `[trace] ipc connect failed: <reason>`. Step `ipc` is already excluded from the socket, so the trace line is not sent.

The sink pushes socket-eligible events onto an in-process queue and returns. Connect starts in the background on the first such event. The command never awaits it. When the connect resolves as success while the process is alive, flush the queue in order on that connection. When it fails, schedule one later connect, also not awaited, and do not emit a second failure line. `finishCliLog` does not wait for a connect that is still pending or that failed. It may wait for writes that already started on a live connection, bounded by the existing one-second write limit. A pending connect is abandoned on exit so it cannot hold the process. Unsent events are dropped. A write timeout still drops the socket for the rest of that process and does not schedule the later connect.

Alternative: keep awaiting connect in `finishCliLog` and only lower the log level. That still stalls `implode` on a socket that accepts slowly. Rejected.

### 4. Register the Cursor server as `mcp`

`registerServer` / `unregisterServer` use the name `mcp`. Cursor's identifier becomes `user-jubr.variant-worktrees-extension-mcp`. The VS Code provider id and the definition label stay `variant`, because that host is not the row in the screenshot and its contribution id is a separate string. No `mcp.json`. The extension id stays `jubr.variant-worktrees`.

## Risks / Trade-offs

- [A bad `pid` or timestamp is dropped, so `down` may not stop that process] → The rest of the file still applies, and the warning names the path. Failing the whole command is the behavior this change removes.
- [A later `up` or `watch` rewrites state from the recovered object and drops keys this reader does not know] → That is the same loss as today's strict reader refusing the file. Known `phase` and `chats` stay in the schema, so they are not dropped.
- [`printWarnings` before and after `execute` could look like a double print] → The helper records what it already printed.
- [An already shipped `0.0.13` binary still throws] → Only a binary that contains this reader is tolerant. No file-format change to appease the old binary.
- [A short command exits before the later connect runs, so the editor misses those lines] → Delivery is best-effort. A live connection still flushes before exit, up to the one-second write limit. A connect that has not succeeded does not delay exit.
- [Cursor still shows `-extension-`] → The only lever is the registered name. `mcp` replaces the `-variant` tail.

## Migration Plan

No file rewrite and no settings change. Deploy by releasing a `variant` binary and extension that include the reader. Rollback is reverting that release: operational files with unknown keys throw again, and the three debug lines return. `phase` and `chats` stay valid across rollback because they are already in the schema.
