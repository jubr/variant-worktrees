## Context

See [proposal.md](proposal.md) for why. `activate` in `packages/variant-vscode/src/extension.ts` calls `createExtensionLog(context, "Variant Worktrees")` from `chat-renamer`. That function creates the log output channel and returns only a `Logger` wrapped around it, so nothing outside `log.ts` can show the channel. The title gear is the command `variant.openSettings`, hidden from the palette, in the `view/title` menu of `variant.variants` and `variant.worktrees` at `navigation@3`. The launch control next to it already uses a menu `alt` entry, whose command supplies the icon and tooltip while Alt is held.

## Goals / Non-Goals

**Goals:**

- One command, `variant.showLogs`, that anything can run to show the channel.
- The gear's Alt alternate is that command, with no code of its own.

**Non-Goals:**

- Finding the channel through a built-in `workbench.action.output.show.*` id. Those ids are the editor's internal naming and differ between VS Code and Cursor.
- A setting for which channel opens, or a way to open a variant's `watch.log` here.

## Decisions

### 1. The channel is shown through the handle `log.ts` already owns

`packages/chat-renamer-vscode/src/log.ts` gains `createExtensionLogChannel(context, name)`, which returns `{ log, show }`. `show(preserveFocus = true)` calls `channel.show(preserveFocus)`. Outside an editor host (`vscode.env.appName` is not a string) it returns the silent logger and a `show` that does nothing, the same guard `createExtensionLog` has. `createExtensionLog` becomes `createExtensionLogChannel(...).log`, so its signature, its one channel, and its callers do not change. The index exports the new function.

Alternative: look the channel up by name through the editor API. The API has no lookup. Rejected.

Alternative: create a second `OutputChannel` in `variant-vscode`. That would show an empty channel and break the "no second channel" requirement. Rejected.

### 2. The command lives in `activate`, next to the log

`extension.ts` calls `createExtensionLogChannel`, keeps using `.log` as it uses `log` today, and registers `variant.showLogs` as `() => channel.show(true)`. It is in `activate`, not in the tree code, so the command works with no workspace folder and no view, which a later button in another place needs. It is registered even when the Variants view is not.

### 3. The gear's alternate is a menu `alt`, with one command

`package.json` declares `variant.showLogs` with `title` `Variant: Show Logs` and `icon` `$(output)`, and the gear entry in `view/title` gets `"alt": "variant.showLogs"` in both views. The palette is not hidden for it. The tooltip while Alt is held is the command title, so it reads `Variant: Show Logs`. A separate title-only command (as `openVariantsPanel` does for the launch control) would give a cleaner tooltip and double the commands; one command is what other buttons will reuse.

Alternative: a new `variant.showLogsTitle` command with the title `Show Variant Worktrees logs`. Rejected for the duplicate; revisit when the tooltip is judged.

### 4. Tests

`variants-view.spec.ts` already reads the manifest and checks the gear. Red tests, in this order: the manifest's gear entries have `alt` `variant.showLogs` and the command has the output icon; `extension.spec.ts` activates, runs `variant.showLogs`, and expects the channel created with `{ log: true }` to have received `show`; `log.spec.ts` in `chat-renamer-vscode` checks `show` on the returned handle and the silent `show` outside a host. The mock `createOutputChannel` records `show` calls so a test can read them.

## Risks / Trade-offs

- [The tooltip `Variant: Show Logs` repeats the palette prefix] → Accepted for one command; see decision 3.
- [An editor that ignores `alt` in the view title menu] → The gear still opens Settings and the palette command still works.
- [`show(true)` leaves the Output panel unfocused, so a person may not see it switch if the panel is hidden] → The call opens the panel without moving focus, which is the requirement; it is not a risk to correctness.

## Migration Plan

No stored data changes. Deploy is the extension build. Rollback is reverting the commits.
