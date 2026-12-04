## 1. Shown URL (`variant-ui`)

- [ ] 1.1 Red then green in `packages/variant-ui/src/state.spec.ts`: `shownUrl` returns the first watch other than `variant-ui` with `alive: true` and a `url`, in watch order, and returns nothing when every such watch is dead or has no URL. Add it beside `stateOf` in `state.ts`. Verify the spec passes.
- [ ] 1.2 Task-group commit (`feat(variant-ui): show a url only while its watch is alive`) with 1.1.

## 2. Log follow on the transport (`variant-ui`)

- [ ] 2.1 Red then green in `packages/variant-ui/src/testing/contract.ts`: `followLog(slug)` delivers the current text and then a later chunk with ANSI sequences intact, a variant with no log delivers nothing and does not fail the row, and a second follow stops the first. Add `followLog` and `unfollowLog` to the transport, the memory transport and the webview protocol. Verify `describeTransportContract` passes.
- [ ] 2.2 Red then green in `packages/variant-ui/src/http-transport.spec.ts`: the HTTP transport follows `GET /api/variants/<slug>/log/follow` (tail event, then append events) and a 404 delivers no text. Verify the spec passes.
- [ ] 2.3 Task-group commit (`feat(variant-ui): follow a variant log from the host`) with 2.1 and 2.2.

## 3. Browser server (`variant-server`)

- [ ] 3.1 Red then green in the server log spec: `GET /api/variants/<slug>/log/follow` sends a tail event of at most 2000 lines, then an append event when the file grows, keeps SGR bytes, answers 404 when there is no log, and `GET /api/variants/<slug>/log?lines=50` stays the one-shot body. Implement the route. Verify the spec passes.
- [ ] 3.2 Red then green in the static spec: served `index.html` links the 32×32 and 16×16 product icons, those paths return the same bytes as `docs/public/favicon-32.png` and `docs/public/favicon-16.png`, and the content security policy allows `frame-src` of `http` and `https` while scripts stay on the server. Ship the icons from the variants app build. Verify the spec passes.
- [ ] 3.3 Task-group commit (`feat(variant-server): favicon and live log for the browser ui`) with 3.1 and 3.2.

## 4. Panes (`variant-ui`)

- [ ] 4.1 Red then green in `VariantList.spec.tsx`: expanded rows are the four columns (name, state, buttons, url), a row with no shown URL shows `‒` and no link, a stale stored URL is not shown, an alive watch wins over a dead one, uptime stays in the state cell, and `main` leaves an empty implode slot aligned with `demo`. Verify the spec passes.
- [ ] 4.2 Red then green in the same spec: the header has the product icon and `Collapse variants`; collapsed it has the mini icon, `Expand variants`, and the minimum width; initials are `vts` for `vscode-tree-settings` and `m` for `main`; a collapsed `watching` or `up` row with a shown URL is underlined and activating it loads that URL in the content frame and follows the log; a `down` row is not underlined and loads no frame; an expanded URL does the same and the variants page stays put. Verify the spec passes.
- [ ] 4.3 Red then green: the content frame's accessible name includes the slug, a second activation replaces it, and a fresh page has no frame. The log pane follows that variant, renders a green SGR `ready` without showing the escape bytes, filters `ERR` case-insensitively, keeps the scroll position when the person has moved away from the end, and show-output follows the log with no dialog. Add `ansi.spec.ts` beside the renderer. Verify the specs pass.
- [ ] 4.4 Red then green: grippers move by pointer and keyboard; `localStorage` keys `variant-ui.leftWidth`, `variant-ui.leftCollapsed` and `variant-ui.split` restore on reload; one filled pane and one empty pane are 90/10; both filled use the stored split; collapsing keeps the expanded width. A storage throw leaves the defaults. Verify the spec passes.
- [ ] 4.5 Task-group commit (`feat(variant-ui): split the variants page into list, frame and log`) with 4.1 to 4.4.

## 5. Tree (`variant-vscode`)

- [ ] 5.1 Red then green in `packages/variant-vscode/src/variants-tree.spec.ts`: a dead watch's URL adds no Open url control and the tooltip URL line is `none` without that URL; a `watching` row shows Open url left of stop for the alive watch; a dead watch's URL is not chosen over an alive one. Use `shownUrl`. Verify the spec passes.
- [ ] 5.2 Task-group commit (`fix(variant-vscode): hide a url whose watch is not running`) with 5.1.

## 6. Panel (`variant-vscode`)

- [ ] 6.1 Red then green in `packages/variant-vscode/src/variants-panel.spec.ts`: the content security policy allows `frame-src http: https:`, keeps script sources on the nonce and the extension, and sets `connect-src 'none'`. Closing the panel stops a log follow. Verify the spec passes.
- [ ] 6.2 Red then green in the same spec: a `followLog` for `demo` posts the tail and a later line with ANSI intact, a variant with no log posts nothing and raises no error notification, and a follow of another slug stops the first read. Verify the spec passes.
- [ ] 6.3 Task-group commit (`feat(variant-vscode): frame a watch and follow its log in the panel`) with 6.1 and 6.2.

## 7. Documentation and gates

- [ ] 7.1 Update `docs/vscode/extension.md` and the `variant ui` section of `docs/guide/cli.md` so they name the list, the content frame, the watch log, the running-only URL, and the browser favicon. Add the Unreleased notes to the root `CHANGELOG.md` and `packages/variant-vscode/CHANGELOG.md`. Extend `scripts/docs-site.spec.ts` for the new sentences. Verify `task docs:sentences` and `bun test scripts/docs-site.spec.ts` pass.
- [ ] 7.2 `openspec validate --all --strict --no-interactive` and `task check:full` pass.
- [ ] 7.3 Task-group commit (`docs: describe the variants page panes`) with 7.1.
