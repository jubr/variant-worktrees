## Why

The Variant Worktrees title bar spends two buttons on opening the same list: the editor panel and the external browser. Nothing on that bar opens this extension's settings.

## What Changes

- The Explorer section and the activity-bar tree replace the separate **Open Variants Panel** and **Open Variants in Browser** title buttons with one launch control. A click opens the UI server in the external browser. The resting tooltip is two lines, the same host presentation as a row's Open url control: the first line is `Open in external browser`, and the second line begins with the host's Alt modifier label (on macOS, the Option key) and names the alternate. Holding Alt and clicking opens the Variants panel and does not open the browser.
- A gear button is the rightmost title action. It opens the editor Settings with the search filtered to the Variant Worktrees extension.
- **Sort** stays immediately left of the launch control. **Create variant** stays immediately left of **Sort**.
- When no UI server is running, opening the web page starts that server inside the extension host and then opens the browser. The extension does not run the `variant` command to start it. Stopping a server this extension started closes it and does not signal the extension host. `variant ui --stop` does not signal the extension host either.
- The activity-bar container is titled `Variant`, so the host categorizes its focus command as `Variant: Focus on Variant Worktrees View`. The tree view stays titled `Variant Worktrees`.

Non-goals:

- No new setting, and no change to what the existing settings do.
- The launch control does not open the Cursor simple browser. That Alt behavior stays on a row's Open url control, for that row's URL.
- Palette commands **Variant: Open Variants Panel** and **Variant: Open Variants in Browser**, the row context menu, and the UI server row's open and stop actions stay separate.
- `variant ui` from the command line stays the way to start the server outside the editor.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `variant-vscode/variants-tree`: one title launch control (external browser, Alt opens the panel), a rightmost settings gear, an in-process UI server when none is running, and an activity-bar container titled `Variant` so the focus command uses that prefix. **Sort** sits immediately left of that launch control.
- `variant-vscode/variants-panel`: **Variant: Open Variants in Browser** starts the UI server in the extension host when none is running, instead of naming `variant ui --detach`.

## Impact

- `packages/variant-vscode` view-title menu, one new settings command, and the view tests that lock title order.
- User docs that describe the title bar: `packages/variant-vscode/README.md`, the root `README.md`, `docs/vscode/extension.md`, and `CHANGELOG.md`.
- `variant-vscode` gains a dependency on `variant-server` and starts that server in-process. `variant ui --stop` refuses to signal a server the extension is hosting.
- The `variant` command, its flags, and the database are unchanged.
