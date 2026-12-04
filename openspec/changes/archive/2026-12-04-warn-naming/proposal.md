## Why

An operational state file written by a newer build carries keys an older reader does not know. Release `0.0.13` rejects `phase` and `chats` in `.cache/variant/state.yaml`, so the first `implode` that hit that binary stopped before it could tear the variant down. A recoverable problem in a config file must not stop a command. The same runs also still print `[debug] cli end`, `[debug] ipc connected`, and `[debug] ipc write failed`, which read like failures after the command has already succeeded.

## What Changes

- **Recoverable config-file reads warn and continue.** Unknown keys in `.cache/variant/state.yaml`, `.cache/variant/runtime.yaml`, and a legacy `variants.local.yaml` or `.cache/variants/<slug>.yaml` are dropped and reported like an unknown key in `variants.yaml`. A field or entry in those operational files that fails validation (a bad `phase`, a `pid` of `0`, a timestamp that is not `YYYY-MM-DD_HH:MM:SS`, a chat entry that does not match) is dropped the same way. A file that cannot be read or is not YAML is treated as absent. Each case adds one warning to the resolved configuration. The command still runs, including `implode`, `list`, `down`, and `status`. **BREAKING** for callers that caught a thrown validation error on these files.
- **`variants.yaml` structural errors still fail.** A wrong type, a value out of range, a missing required key, or a failed cross-field rule in `variants.yaml` is unchanged. Unknown keys there are already warnings.
- **Socket bookkeeping stays off the command.** At every log level, standard error does not contain `[debug] cli end`, `[debug] ipc connected`, or `[debug] ipc write failed`. A failed editor connect is one `[trace] ipc connect failed` line, hidden at `debug` and never sent on the socket. **BREAKING** for a scraper that matched the old debug lines.
- **A connect that is not already up does not block.** Events wait on an in-process queue. A background attempt delivers them if the socket comes up while the process is still alive. The command and process exit do not wait on a connect that has not succeeded. Delivery after that is best-effort.
- **Cursor MCP tail.** The registered server name changes from `variant` to `mcp`. This Cursor then shows `user-jubr.variant-worktrees-extension-mcp`. The `-extension-` segment stays; Cursor inserts it. The extension id stays `jubr.variant-worktrees`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-config/core`: recoverable reads of operational state files warn, drop the bad part, and do not fail the command. Known `phase` and `chats` values still round-trip.
- `variant-config/cfg-runtime`: discovery keeps a variant whose state file has a recoverable problem, and reports that problem as a warning instead of omitting the variant.
- `variant-cli/logging`: the three debug socket lines are not printed, connect failure is one trace line, and a connect that has not succeeded does not block the command.
- `variant-vscode/mcp-registration`: the Cursor server name is `mcp`, so the host row ends in `-mcp`.

## Impact

- `packages/variant-config` state and runtime readers (`local.ts`, `parse.ts`, schemas) and their specs. `config.warnings` gains the new lines. The CLI already prints that list as `warning: …` on stderr.
- `packages/variant-cli` editor log sink (`ipc-vscode.ts`) and `ipc-vscode.spec.ts`. `README.md` logging paragraph and `CHANGELOG.md`.
- `implode`, `list`, `down`, `up`, `watch`, and `status` keep going when the only problem is a recoverable operational-file read, and they do not wait on an editor connect that has not succeeded.
- `packages/variant-vscode` registers the Cursor MCP server as `mcp` (`mcp-registration.ts`, `extension.spec.ts`). No new CLI flag, configuration key, or MCP tool. Extension id `jubr.variant-worktrees` stays.

## Non-goals

- Changing a binary that is already released. `0.0.13` stays strict until it is replaced.
- Stopping writes of `phase` and `chats`, or moving them to another file so an old reader never sees them.
- Turning a `variants.yaml` structural error, or an invalid `VARIANT_<KEY>_PORT`, `_URL`, or `_PID` override, into a warning.
- Removing the `ipc` send and recv debug lines of `setChatEmoji`.
- Reconnecting after a write timeout. That still drops the socket for the rest of the process.
- Writing `mcp.json`, or renaming the extension id. Cursor still inserts `-extension-`, so the row cannot be `user-jubr.variant-worktrees`.
