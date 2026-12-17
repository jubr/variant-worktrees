## Why

The variants app is one scrolling list. A running watch's page opens in another tab, a dead watch still shows its old URL, and the log is a one-shot dialog (or an editor file) with the ANSI codes left as text. A person watching several variants cannot keep the page, the log, and the list on one screen, or tell a live URL from a stale one.

## What Changes

- The browser page served by `variant ui` shows the product favicon (the same 32×32 and 16×16 icons as the docs site). The editor panel has no browser tab, so it does not.
- A URL is shown only for a watch that is alive. A stale or stopped watch shows no URL in the variants app and no Open url control in the Variant Worktrees tree. The tree tooltip says `none` instead of the stored URL.
- The variants list is a left-aligned table: name, state, buttons (run, show output, implode), and the URL or a figure dash. Uptime stays with the state. Schema names stay with the name.
- The right side is two panes. The top pane loads the URL the person activates, in a frame, without leaving the variants page. The bottom pane follows that variant's watch log as it grows, renders ANSI colors, and has a filter field at its top right.
- When one of those two panes has nothing to show and the other has something, the empty one is 10% of the height and the other is 90%. Otherwise the stored split is used.
- Every pane has a gripper. The sizes and whether the list is collapsed are stored in `localStorage`.
- The list pane has the product logo at the top left and a collapse button at the top right. Collapsed, it shows the mini icon and an expand button, and each row is the phase emoji plus `abbreviate(slug)` (`vscode-tree-settings` → `vts`, `moreStuff` → `ms`) at the minimum width that fits. A collapsed row that is `watching` or `up` and has a live URL is underlined; activating it loads that URL in the content pane.
- The extension keeps an output channel `Variant Worktrees - {slug}`. It tails that variant's `watch.log`, so a watch started from the CLI is included, and it also appends library log events that name the slug. The channel is disposed when the variant is imploded, not when it is brought down.
- A lifecycle action started from the variants app (the browser page, the editor panel, or the Variants view) writes its channel lines with origin `ui`, so each line ends with ` @ui`, the same way a CLI line ends with ` @cli` and an MCP line with ` @mcp`.
- Non-goals: changing the `url` field `variant list` returns (it stays the first watch that has one, alive or not); proxying a page that refuses to be framed; collapsing the native VS Code tree; remembering which variant was selected; a regular-expression log filter; listing every alive watch URL (the row shows the first); a favicon on the editor panel.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-ui/variants-view`: the table, the collapse mode, the content frame, the live log pane, and the grippers.
- `variant-ui/transport`: the host follows a variant's log and delivers the tail, then later text.
- `variant-server/http-api`: the browser page's favicon and frame policy, and a follow stream for the log.
- `variant-vscode/variants-tree`: Open url and the tooltip URL only for an alive watch, and a per-variant output channel fed by `watch.log`.
- `variant-vscode/variants-panel`: the panel may frame a watch URL, and its log pane subscribes to the same tail as the output channel.
- `variant-log/events`: the origin enum gains `ui`.
- `variant-vscode/ipc-endpoint`: a log request whose origin is `ui` ends the channel line with ` @ui`.
- `variant-server/http-api`: an action the browser page runs is logged with origin `ui`.
- `docs/site`: the Extension page and the `variant ui` section describe this layout and the favicon.

## Impact

- `packages/variant-ui`: layout, row cells, frame, ANSI log, grippers, `localStorage`, transport contract.
- `packages/variant-server`: `index.html` icons, content security policy `frame-src`, `GET /api/variants/<slug>/log/follow`.
- `packages/variant-config`: `abbreviate` in a module the webview can import.
- `packages/variant-log`: origin `ui`.
- `packages/variant-vscode`: tree Open url and tooltip, per-variant output channels, panel content security policy, log follow messages, ` @ui` on UI actions.
- `packages/variant-server`: action lines forwarded to the editor socket with origin `ui`.
- `docs/vscode/extension.md`, `docs/guide/cli.md`, root `CHANGELOG.md`, `packages/variant-vscode/CHANGELOG.md`.
- `variant list`, the CLI table, and the native tree's other actions stay as they are.
