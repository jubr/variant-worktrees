## Why

The Variant Worktrees title bar spends two buttons on opening the same list: the editor panel and the external browser. Nothing on that bar opens this extension's settings.

## What Changes

- The Explorer section and the activity-bar tree replace the separate **Open Variants Panel** and **Open Variants in Browser** title buttons with one launch control. A click opens the UI server in the external browser. The resting tooltip is two lines, the same host presentation as a row's Open url control: the first line is `Open in external browser`, and the second line begins with the host's Alt modifier label (on macOS, the Option key) and names the alternate. Holding Alt and clicking opens the Variants panel and does not open the browser.
- A gear button is the rightmost title action. It opens the editor Settings with the search filtered to the Variant Worktrees extension.
- **Sort** stays immediately left of the launch control. **Create variant** stays immediately left of **Sort**.

Non-goals:

- No new setting, and no change to what the existing settings do.
- The launch control does not open the Cursor simple browser. That Alt behavior stays on a row's Open url control, for that row's URL.
- Palette commands **Variant: Open Variants Panel** and **Variant: Open Variants in Browser**, the row context menu, and the UI server row's open and stop actions stay separate.
- The launch control still does not start a UI server.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `variant-vscode/variants-tree`: one title launch control (external browser, Alt opens the panel) and a rightmost settings gear. **Sort** sits immediately left of that launch control.

## Impact

- `packages/variant-vscode` view-title menu, one new settings command, and the view tests that lock title order.
- User docs that describe the title bar: `packages/variant-vscode/README.md`, the root `README.md`, `docs/vscode/extension.md`, and `CHANGELOG.md`.
- No CLI, library, database, or MCP change.
