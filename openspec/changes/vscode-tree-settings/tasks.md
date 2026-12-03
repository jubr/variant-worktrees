## 1. Title launch

- [ ] 1.1 Red: in `packages/variant-vscode/src/variants-view.spec.ts`, assert the `view/title` navigation order is `variant.create`, the six Sort submenus, `variant.openVariantsExternal`, then `variant.openSettings`. Assert `variant.openVariantsExternal` has `alt` `variant.openVariantsPanel`, title `Open in external browser`, icon `$(link-external)`, and group `navigation@2`. Assert `variant.openVariantsPanel` has title `Open Variants panel` and icon `$(layout-panel)`. Assert both, and `variant.openSettings`, are hidden from the command palette (`when: false`). Assert `variant.openPanel` and `variant.openInBrowser` are absent from `view/title` and keep titles `Variant: Open Variants Panel` and `Variant: Open Variants in Browser`. Invoking `variant.openVariantsExternal` with a running UI server calls `openExternal` with the token URL and does not create a webview. Invoking it with no server opens no browser and shows the message that names `variant ui --detach`. Invoking `variant.openVariantsPanel` creates the panel and does not call `openExternal`, including when no server runs. This covers [specs/variant-vscode/variants-tree | Title launch](../../specs/variant-vscode/variants-tree/spec.md#requirement-title-launch) and the Sort placement in [specs/variant-vscode/variants-tree | Sort order](../../specs/variant-vscode/variants-tree/spec.md#requirement-sort-order). Verify `bun test packages/variant-vscode/src/variants-view.spec.ts` fails on these assertions.
- [ ] 1.2 Green: contribute the two commands in `packages/variant-vscode/package.json`, point `view/title` at `variant.openVariantsExternal` with that `alt`, and remove the title entries for `variant.openPanel` and `variant.openInBrowser`. Register both commands in `packages/variant-vscode/src/variants-view.ts` on the existing `openInBrowser` and `panel.open` paths (`attempt("open in browser", …)` and `attempt("open panel", …)`). Verify the same `bun test` passes, and `bun test packages/variant-vscode/src/test/variants-manifest.spec.ts` still passes with the same eight title `when` clauses.

## 2. Settings gear

- [ ] 2.1 Red: in `packages/variant-vscode/src/variants-view.spec.ts`, assert `variant.openSettings` has title `Variant Worktrees settings`, icon `$(gear)`, and group `navigation@3`, and that invoking it calls `executeCommand` with `workbench.action.openSettings` and `@ext:jubr.variant-worktrees` and does not call `openExternal`. This covers [specs/variant-vscode/variants-tree | Settings gear](../../specs/variant-vscode/variants-tree/spec.md#requirement-settings-gear). Verify `bun test packages/variant-vscode/src/variants-view.spec.ts` fails on these assertions.
- [ ] 2.2 Green: contribute `variant.openSettings` on `view/title` at `navigation@3` for both trees, and register it to run that `executeCommand` inside `attempt("open settings", …)`. Verify the same `bun test` passes.

## 3. Docs

- [ ] 3.1 Update `packages/variant-vscode/README.md`, the root `README.md`, and `docs/vscode/extension.md`: Sort sits immediately left of the launch control; a click opens the external browser; the second tooltip line, led by the Option key on macOS, opens the Variants panel; the gear at the right opens Settings filtered to Variant Worktrees. Palette commands stay named **Variant: Open Variants Panel** and **Variant: Open Variants in Browser**. Verify those pages no longer describe two separate title buttons for the panel and the browser.
- [ ] 3.2 Under `## Unreleased` in `CHANGELOG.md`, record the combined launch control and the settings gear. Verify both bullets are in that section.

## 4. Verification

- [ ] 4.1 `openspec validate --all --strict --no-interactive` exits 0.
- [ ] 4.2 `task check:full` exits 0.
