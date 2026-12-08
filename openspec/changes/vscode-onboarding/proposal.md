## Why

Onboarding shortens the product to "Variant" or "variants", and the dialog always talks about a database even when detection found none. The values Initialize would write stay hidden, the prefix field stacks its label above the box, and the product icon in the dialog is a 20px mark.

## What Changes

- Onboarding copy uses the product name **Variant Worktrees**. It does not shorten that name to Variant or variants. The dialog heading is **Initialize into workspace**. The filename `variants.yaml` stays as it is.
- The intro sentence says a database was found only when one was detected, and that watches were found only when some were detected. It does not name the database type or the watch keys. Ports stay in the sentence. The names stay in the detected-values list.
- Under the `Write variants.yaml with autodetected values` checkbox, a collapsed disclosure lists those detected values. The list is a preview: opening it writes nothing.
- In **Advanced**, the Prefix label and its text field sit on one row.
- The dialog icon is drawn at twice its current size, 40×40 CSS pixels, and stays at the top right of the dialog.
- The no-config introduction and the empty-list welcome stay `viewsWelcome` on the existing trees. Neither shows the extension icon. Both name the product Variant Worktrees.
- The one-time notification and its button say Variant Worktrees.
- The mise checkbox reads `Add variant-cli to mise.toml`. Cancel and Initialize sit at the right of their row.
- A package script whose name matches `test` and then later `watch` (`test:watch`, `test-watch`, `test.watch`) is not a detected watch. A later dev watch in the same package still is.
- The Variants tree shows no play control on a down row whose directory has no watches. A watch is one that row's play would start. Dropping those watches hides play without a reload.
- Non-goals: the command-palette category stays `Variant:` and the activity-bar container stays titled Variant. `variant init` still writes the same file. Cancel and Initialize stay.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-vscode/onboarding`: the dialog heading, intro sentence, detected-values disclosure, prefix row, icon size, right-aligned buttons, and the notification's product name.
- `variant-api/init`: script-watch detection skips a test watch script.
- `variant-vscode/variants-tree`: the no-config introduction and the empty-list welcome stay `viewsWelcome`, name Variant Worktrees, and show no extension icon. A down row shows play only when its directory has a watch play would start.

## Impact

- `packages/variant-vscode`: the onboarding page, the `viewsWelcome` strings on both trees, their tests, the extension changelog, `docs/vscode/extension.md`, and the extension README.
- The dialog previews detection with the same rules `variant init` uses to decide what it would write. It does not write the file until Initialize. No CLI, MCP, or library write-path changes.
