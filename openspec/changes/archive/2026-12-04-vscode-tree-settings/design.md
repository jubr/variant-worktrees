## Context

See proposal.md for why. The Explorer section and the activity-bar tree share one `view/title` menu. Today that menu's navigation group is Create (`navigation@0`), Sort (`navigation@1`), `variant.openPanel` (`$(layout-panel)`, `navigation@2`), then `variant.openInBrowser` (`$(link-external)`, `navigation@3`). A menu item's tooltip is its command title. An `alt` command is what the row Open url control already uses: the host tooltip while Alt is up is `{title}\n[{altKey}] {altTitle}`, and while Alt is held the host runs the alt command, shows its title, and swaps to its icon. On macOS `altKey` is `⌥`.

`variant.openPanel` and `variant.openInBrowser` are also palette commands and context-menu items. Their titles are `Variant: Open Variants Panel` and `Variant: Open Variants in Browser`. The button titles in the spec are shorter, so the title bar cannot reuse those command ids. `openInBrowser` in `variants-browser.ts` opens the UI server URL with its token, or shows the `variant ui --detach` message. `variant.openPanel` calls `panel.open()`. The contributed configuration title is `Variant Worktrees`; publisher `jubr` and extension name `variant-worktrees` make the extension id `jubr.variant-worktrees`.

## Goals / Non-Goals

**Goals:**

- One `view/title` item whose `alt` is the panel command, plus a gear item to its right, on both trees.
- Palette titles, the context menu, and the row Open url pair stay on their current commands.

**Non-Goals:**

- A custom hover widget. The second tooltip line is the host's `alt` rendering.
- Opening the UI server in the simple browser. That stays `variant.openUrlCursor` on a row URL.
- A new configuration key.
- Replacing `variant ui` for people who start the server from a terminal.

## Decisions

**The title bar gets its own commands.** `variant.openVariantsExternal` (title `Open in external browser`, icon `$(link-external)`) and `variant.openVariantsPanel` (title `Open Variants panel`, icon `$(layout-panel)`) are hidden from the command palette (`when: false`), same as `variant.openUrlExternal`. The `view/title` entry is `variant.openVariantsExternal` with `alt` `variant.openVariantsPanel`, group `navigation@2`, `when` `(view == variant.variants || view == variant.worktrees)`. The separate `view/title` entries for `variant.openPanel` and `variant.openInBrowser` go away. Those two commands stay on the palette and the context menu.

The external command calls the existing `openInBrowser` through `attempt("open in browser", …)`. The panel command calls `panel.open` through `attempt("open panel", …)`. Alternative: retitle `variant.openInBrowser` and `variant.openPanel` — rejected, the palette and context menu would lose the `Variant:` titles. Alternative: one command that reads the Alt key itself — rejected, the host already does that for `alt`, including the second tooltip line.

**The gear is `variant.openSettings`.** Title `Variant Worktrees settings`, icon `$(gear)`, group `navigation@3`, the same `when`, also hidden from the palette. The handler runs `vscode.commands.executeCommand("workbench.action.openSettings", "@ext:jubr.variant-worktrees")` inside `attempt("open settings", …)`. That query is the editor's extension filter, so the settings list is this extension's contributed configuration. Alternative: search text `Variant Worktrees` — rejected, it also matches settings that merely mention the name. Alternative: `workbench.action.openApplicationSettings` or a JSON editor — rejected, the request is the filtered Settings UI.

**No server means start one in this process.** `openInBrowser` takes a `startServer` that returns `{ url, token }`. With no live URL or no token it calls that and opens the result. It does not call `child_process.spawn` and it does not offer to copy `variant ui --detach`. The production starter is `createUiHost` in the extension: it calls `startUiServer` from `variant-server` with a `createVariantClient` for the workspace, writes the token and the runtime entry with `process.pid`, and keeps the server's `close`. `defaultStaticDir()` is the built `variant-ui` app. Alternative: `runUi({ detach: true })` — rejected, detach spawns the `variant` command. Alternative: an attached `runUi` that blocks on an abort signal — rejected, stop would still be modeled as signaling `process.pid`.

**Stop closes our server and does not signal this process.** The tree's stop calls the host's `stopOwned` first. When this process holds the server, that closes it, removes the entry and the token, and returns without `process.kill`. A pid that is not this process is still signaled, which is a server started by `variant ui`. The host writes an owner marker next to the token. `variant ui --stop` reads it and, when the owner is the extension, prints that the editor is hosting the server and does not signal the pid. Alternative: signal `process.pid` — rejected, that is the extension host.

**The activity-bar container title is `Variant`.** The host sets the focus command's category from the view container title and the title from the view name (`Focus on Variant Worktrees View`). The container title changes from `Variant Worktrees` to `Variant`, so the palette shows `Variant: Focus on Variant Worktrees View`. The tree view name stays `Variant Worktrees`, so the section header and `View: Show Variant Worktrees` stay. The Explorer view's focus command stays categorized `Explorer` because that container is not ours. Alternative: contribute `variant.worktrees.focus` with category `Variant` — rejected, the host's own palette entry sets the category from the container title and does not take the contributed title.

**Tests lock the manifest and the handlers, not a rendered hover.** `variants-view.spec.ts` asserts the navigation order (Create, the six Sort entries, `variant.openVariantsExternal`, `variant.openSettings`), the `alt`, both titles, both icons, and the gear's group. Invoking `variant.openVariantsExternal` with a running server calls `openExternal` and does not create a webview; invoking `variant.openVariantsPanel` creates the panel and does not call `openExternal`, including when no server runs. Invoking `variant.openSettings` calls `executeCommand` with `workbench.action.openSettings` and `@ext:jubr.variant-worktrees`. The mock's `executeCommand` returns `undefined`; the test spies on it. The two-line tooltip is not rendered in unit tests: it is the host format of the title and the `alt` title. `variants-manifest.spec.ts` still expects eight title entries with the same `when` clauses, because the gear replaces the old browser entry's slot.

## Risks / Trade-offs

- [The second tooltip line exists only because the host renders `alt` that way] → Do not draw a custom tooltip. A host that drops the second line would miss the resting-tooltip scenario; the `alt` link is still the mechanism the row control uses.
- [The panel is no longer a single click on the title bar] → Alt on the launch control, the context menu, and **Variant: Open Variants Panel** still open it.
- [The settings query hardcodes `jubr.variant-worktrees`] → The test hardcodes the same string. A publisher or name change updates the spec, the handler, and the test together.
- [`workbench.action.openSettings` is a workbench command, not a public `vscode` namespace] → It is the command the command palette already binds to Settings. A missing command rejects, and `attempt` shows the error. It does not fall through to a browser.

## Migration Plan

No setting and no stored state. Rollback is reverting the extension: the title bar shows the panel and browser buttons again, and the gear is gone. Installed variants are unchanged.

## Open Questions

None.
