## Why

The extension writes everything it does to the **Variant Worktrees** log channel, but the only way to read it is **Developer: Show Logs…** and a pick from a list. A person watching the tree has no shortcut, and no command exists that another button or link could call.

## What Changes

- A command, **Variant: Show Logs** (`variant.showLogs`), opens the Output panel with the **Variant Worktrees** log channel selected. It is in the command palette and any later button or link can run it.
- While Alt (Option on macOS) is held, the gear in the title of both Variant Worktrees trees changes to the output icon and its tooltip names the command; activating it then opens the logs instead of Settings. Without Alt the gear is unchanged.
- The commands table in the extension docs, the READMEs, and the changelogs name the command and the Alt gear.

Non-goals: opening a watch's own `watch.log` file (the row's **Show output** already does), a second log channel, new log content, and buttons in other places (the command exists so later changes can add them).

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-vscode/variants-tree`: the **Settings gear** requirement gains an Alt alternate that opens the logs, and a new **Show logs command** requirement defines the command.

## Impact

- `packages/variant-vscode`: `package.json` (the command and the `alt` on the title gear), `src/extension.ts` and `src/variants-view.ts` (register the command), their sibling specs, the README, and the changelog.
- `packages/chat-renamer-vscode`: `src/log.ts` also hands back the channel it creates so an extension can show it; `createExtensionLog` keeps its signature.
- `docs/vscode/extension.md`, `README.md`, and `CHANGELOG.md`.
- No library, CLI, app, or socket behavior changes.
