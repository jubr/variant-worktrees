## Why

An operational state file written by a newer build carries keys an older reader does not know. Release `0.0.13` rejects `phase` and `chats` in `.cache/variant/state.yaml`, so the first `implode` that hit that binary stopped before it could tear the variant down. A recoverable problem in a config file must not stop a command. The same runs also still print `[debug] cli end`, `[debug] ipc connected`, and `[debug] ipc write failed`, which read like failures after the command has already succeeded.

## What Changes

- **Recoverable config-file reads warn and continue.** Unknown keys in `.cache/variant/state.yaml`, `.cache/variant/runtime.yaml`, and a legacy `variants.local.yaml` or `.cache/variants/<slug>.yaml` are dropped and reported like an unknown key in `variants.yaml`. A field or entry in those operational files that fails validation (a bad `phase`, a `pid` of `0`, a timestamp that is not `YYYY-MM-DD_HH:MM:SS`, a chat entry that does not match) is dropped the same way. A file that cannot be read or is not YAML is treated as absent. Each case adds one warning to the resolved configuration. The command still runs, including `implode`, `list`, `down`, and `status`. **BREAKING** for callers that caught a thrown validation error on these files.
- **`variants.yaml` structural errors still fail.** A wrong type, a value out of range, a missing required key, or a failed cross-field rule in `variants.yaml` is unchanged. Unknown keys there are already warnings.
- **Those three debug lines are not printed.** At every log level, including `debug`, standard error does not contain `[debug] cli end`, `[debug] ipc connected`, or `[debug] ipc write failed`. The socket timeout, the dropped connection, and the command result stay as they are. **BREAKING** for a scraper that matched those lines.
- **Cursor MCP row.** No rename. This Cursor shows `user-jubr.variant-worktrees-extension-variant` because it composes `user-` + extension id `jubr.variant-worktrees` + `-extension-` + registered name `variant`. The `-extension-` segment is inserted by Cursor. No field on `registerServer` removes it, and the example `user-jubr.variant-worktrees` is that id with the Cursor suffix cut off.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-config/core`: recoverable reads of operational state files warn, drop the bad part, and do not fail the command. Known `phase` and `chats` values still round-trip.
- `variant-config/cfg-runtime`: discovery keeps a variant whose state file has a recoverable problem, and reports that problem as a warning instead of omitting the variant.
- `variant-cli/logging`: `[debug] cli end`, `[debug] ipc connected`, and `[debug] ipc write failed` are not printed.

## Impact

- `packages/variant-config` state and runtime readers (`local.ts`, `parse.ts`, schemas) and their specs. `config.warnings` gains the new lines. The CLI already prints that list as `warning: …` on stderr.
- `packages/variant-cli` editor log sink (`ipc-vscode.ts`) and `ipc-vscode.spec.ts`. `README.md` logging paragraph and `CHANGELOG.md`.
- `implode`, `list`, `down`, `up`, `watch`, and `status` keep going when the only problem is a recoverable operational-file read.
- No new CLI flag, configuration key, or MCP tool. Extension id `jubr.variant-worktrees` and the registered server name `variant` stay.

## Non-goals

- Changing a binary that is already released. `0.0.13` stays strict until it is replaced.
- Stopping writes of `phase` and `chats`, or moving them to another file so an old reader never sees them.
- Turning a `variants.yaml` structural error, or an invalid `VARIANT_<KEY>_PORT`, `_URL`, or `_PID` override, into a warning.
- Removing other debug lines (`[debug] ipc connect failed`, send, and recv).
- Writing `mcp.json`, renaming the extension, or changing the registered MCP server name. Cursor's identifier formula cannot produce `user-jubr.variant-worktrees`.
