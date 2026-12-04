## 1. Title launch

- [x] 1.1 Red: in `packages/variant-vscode/src/variants-view.spec.ts`, assert the `view/title` navigation order is `variant.create`, the six Sort submenus, `variant.openVariantsExternal`, then `variant.openSettings`. Assert `variant.openVariantsExternal` has `alt` `variant.openVariantsPanel`, title `Open in external browser`, icon `$(link-external)`, and group `navigation@2`. Assert `variant.openVariantsPanel` has title `Open Variants panel` and icon `$(layout-panel)`. Assert both, and `variant.openSettings`, are hidden from the command palette (`when: false`). Assert `variant.openPanel` and `variant.openInBrowser` are absent from `view/title` and keep titles `Variant: Open Variants Panel` and `Variant: Open Variants in Browser`. Invoking `variant.openVariantsExternal` with a running UI server calls `openExternal` with the token URL and does not create a webview. Invoking `variant.openVariantsPanel` creates the panel and does not call `openExternal`, including when no server runs. This covers [specs/variant-vscode/variants-tree | Title launch](../../specs/variant-vscode/variants-tree/spec.md#requirement-title-launch) and the Sort placement in [specs/variant-vscode/variants-tree | Sort order](../../specs/variant-vscode/variants-tree/spec.md#requirement-sort-order). Verify `bun test packages/variant-vscode/src/variants-view.spec.ts` fails on these assertions.
- [x] 1.2 Green: contribute the two commands in `packages/variant-vscode/package.json`, point `view/title` at `variant.openVariantsExternal` with that `alt`, and remove the title entries for `variant.openPanel` and `variant.openInBrowser`. Register both commands in `packages/variant-vscode/src/variants-view.ts` on the existing `openInBrowser` and `panel.open` paths (`attempt("open in browser", …)` and `attempt("open panel", …)`). Verify the same `bun test` passes, and `bun test packages/variant-vscode/src/test/variants-manifest.spec.ts` still passes with the same eight title `when` clauses.

## 2. Settings gear

- [x] 2.1 Red: in `packages/variant-vscode/src/variants-view.spec.ts`, assert `variant.openSettings` has title `Variant Worktrees settings`, icon `$(gear)`, and group `navigation@3`, and that invoking it calls `executeCommand` with `workbench.action.openSettings` and `@ext:jubr.variant-worktrees` and does not call `openExternal`. This covers [specs/variant-vscode/variants-tree | Settings gear](../../specs/variant-vscode/variants-tree/spec.md#requirement-settings-gear). Verify `bun test packages/variant-vscode/src/variants-view.spec.ts` fails on these assertions.
- [x] 2.2 Green: contribute `variant.openSettings` on `view/title` at `navigation@3` for both trees, and register it to run that `executeCommand` inside `attempt("open settings", …)`. Verify the same `bun test` passes.

## 3. Docs

- [x] 3.1 Update `packages/variant-vscode/README.md`, the root `README.md`, and `docs/vscode/extension.md`: Sort sits immediately left of the launch control; a click opens the external browser; the second tooltip line, led by the Option key on macOS, opens the Variants panel; the gear at the right opens Settings filtered to Variant Worktrees; opening the page with no server starts one in the editor; the activity-bar container is titled `Variant` and its focus command is `Variant: Focus on Variant Worktrees View`. Palette commands stay named **Variant: Open Variants Panel** and **Variant: Open Variants in Browser**. Verify those pages no longer describe two separate title buttons for the panel and the browser, and no longer tell the reader to copy `variant ui --detach` from the view.
- [x] 3.2 Under `## Unreleased` in `CHANGELOG.md`, record the combined launch control, the settings gear, the in-editor UI server, and the `Variant:` focus prefix. Verify those bullets are in that section.

## 5. UI server in the extension host

- [x] 5.1 Red: in `packages/variant-vscode/src/variants-browser.spec.ts`, when no server is running `openInBrowser` calls the injected starter and opens the URL and token it returns, and does not show the `variant ui --detach` message. A second example with a live URL and token does not call the starter. Verify `bun test packages/variant-vscode/src/variants-browser.spec.ts` fails on these assertions. This covers [specs/variant-vscode/variants-panel | Open the web page](../../specs/variant-vscode/variants-panel/spec.md#requirement-open-the-web-page).
- [x] 5.2 Green: `openInBrowser` starts through that seam and then opens the browser. Verify the same `bun test` passes.
- [x] 5.3 Red: a sibling spec for the in-process host asserts that starting writes the token and a runtime entry whose pid is this process, and that stopping that pid closes the server and does not call `process.kill`. Verify the new spec fails.
- [x] 5.4 Green: `createUiHost` uses `startUiServer` and the owner marker. `variant ui --stop` sees the marker and does not signal the pid. Verify the host spec and `packages/variant-server/src/ui-command.spec.ts` pass.

## 6. Focus command prefix

- [x] 6.1 Red: `packages/variant-vscode/src/test/variants-manifest.spec.ts` expects the activity-bar container title `Variant` and the tree name `Variant Worktrees`. Verify `bun test packages/variant-vscode/src/test/variants-manifest.spec.ts` fails. This covers [specs/variant-vscode/variants-tree | Variants tree on the activity bar](../../specs/variant-vscode/variants-tree/spec.md#requirement-variants-tree-on-the-activity-bar).
- [x] 6.2 Green: set that container title in `packages/variant-vscode/package.json`. Verify the same `bun test` passes.

## 7. Verification

- [x] 7.1 `openspec validate --all --strict --no-interactive` exits 0.
- [x] 7.2 `task check:full` exits 0.
