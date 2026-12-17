## 1. Shown URL (`variant-ui`)

- [x] 1.1 Red then green in `packages/variant-ui/src/state.spec.ts`: `shownUrl` returns the first watch other than `variant-ui` with `alive: true` and a `url`, in watch order, and returns nothing when every such watch is dead or has no URL. Add it beside `stateOf` in `state.ts`. Verify the spec passes.
- [x] 1.2 Task-group commit (`feat(variant-ui): show a url only while its watch is alive`) with 1.1.

## 2. Log follow on the transport (`variant-ui`)

- [x] 2.1 Red then green in `packages/variant-ui/src/testing/contract.ts`: `followLog(slug)` delivers the current text and then a later chunk with ANSI sequences intact, a variant with no log delivers nothing and does not fail the row, and a second follow stops the first. Add `followLog` and `unfollowLog` to the transport, the memory transport and the webview protocol. Verify `describeTransportContract` passes.
- [x] 2.2 Red then green in `packages/variant-server/src/http-transport.spec.ts`: the HTTP transport follows `GET /api/variants/<slug>/log/follow` (tail event, then append events) and a 404 delivers no text. Verify the spec passes.
- [x] 2.3 Task-group commit (`feat(variant-ui): follow a variant log from the host`) with 2.1 and 2.2.

## 3. Browser server (`variant-server`)

- [x] 3.1 Red then green in the server log spec: `GET /api/variants/<slug>/log/follow` sends a tail event of at most 2000 lines, then an append event when the file grows, keeps SGR bytes, answers 404 when there is no log, and `GET /api/variants/<slug>/log?lines=50` stays the one-shot body. Implement the route. Verify the spec passes.
- [x] 3.2 Red then green in the static spec: served `index.html` links the 32×32 and 16×16 product icons, those paths return the same bytes as `docs/public/favicon-32.png` and `docs/public/favicon-16.png`, and the content security policy allows `frame-src` of `http` and `https` while scripts stay on the server. Ship the icons from the variants app build. Verify the spec passes.
- [x] 3.3 Task-group commit (`feat(variant-server): favicon and live log for the browser ui`) with 3.1 and 3.2.

## 4. Panes (`variant-ui`)

- [x] 4.1 Red then green in `VariantList.spec.tsx`: expanded rows are the four columns (name, state, buttons, url), a row with no shown URL shows `‒` and no link, a stale stored URL is not shown, an alive watch wins over a dead one, uptime stays in the state cell, and `main` leaves an empty implode slot aligned with `demo`. Verify the spec passes.
- [x] 4.2 Move `abbreviate` to a Node-free module in `variant-config`, re-export it, and import it from `variant-ui`. Red then green: the existing abbreviation specs still pass, and collapsed initials are `vts` for `vscode-tree-settings`, `m` for `main`, `ms` for `moreStuff`, and `app` for `___`. Verify those specs pass.
- [x] 4.3 Red then green in `VariantList.spec.tsx`: the header has the product icon and `Collapse variants`; collapsed it has the mini icon, `Expand variants`, and the minimum width; a collapsed `watching` or `up` row with a shown URL is underlined and activating it loads that URL in the content frame and follows the log; a `down` row is not underlined and loads no frame; an expanded URL does the same and the variants page stays put. Verify the spec passes.
- [x] 4.4 Red then green: the content frame's accessible name includes the slug, a second activation replaces it, and a fresh page has no frame. The log pane follows that variant, renders a green SGR `ready` without showing the escape bytes, filters `ERR` case-insensitively, keeps the scroll position when the person has moved away from the end, and show-output follows the log with no dialog. Add `ansi.spec.ts` beside the renderer. Verify the specs pass.
- [x] 4.5 Red then green: grippers move by pointer and keyboard; `localStorage` keys `variant-ui.leftWidth`, `variant-ui.leftCollapsed` and `variant-ui.split` restore on reload; one filled pane and one empty pane are 90/10; both filled use the stored split; collapsing keeps the expanded width. A storage throw leaves the defaults. Verify the spec passes.
- [x] 4.6 Task-group commits (`refactor(variant-config): share abbreviate with the webview`, `feat(variant-ui): split the variants page into list, frame and log`) with 4.1 to 4.5.

## 5. Tree (`variant-vscode`)

- [x] 5.1 Red then green in `packages/variant-vscode/src/variants-tree.spec.ts`: a dead watch's URL adds no Open url control and the tooltip URL line is `none` without that URL; a `watching` row shows Open url left of stop for the alive watch; a dead watch's URL is not chosen over an alive one. Use `shownUrl`. Verify the spec passes.
- [x] 5.2 Task-group commit (`fix(variant-vscode): hide a url whose watch is not running`) with 5.1.

## 6. Per-variant output channel (`variant-vscode`)

- [x] 6.1 Red then green in `packages/variant-vscode/src/watch-log-channel.spec.ts`: one channel `Variant Worktrees - demo` is created when `watch.log` exists or a library event names `demo`; a size poll appends new bytes, including a file written without the extension starting the watch; a shrink clears the channel; ANSI bytes are kept; an event with no slug creates no channel; a slug event is on both the **Variant Worktrees** channel and the slug channel; `down` keeps the channel; the variant leaving the records disposes it and stops the poll; deactivation disposes every channel. Verify the spec passes.
- [x] 6.2 Task-group commit (`feat(variant-vscode): tail watch.log into a per-variant output channel`) with 6.1.

## 7. Panel (`variant-vscode`)

- [x] 7.1 Red then green in `packages/variant-vscode/src/variants-panel.spec.ts`: the content security policy allows `frame-src http: https:`, keeps script sources on the nonce and the extension, and sets `connect-src 'none'`. Closing the panel stops delivery to the webview and leaves `Variant Worktrees - demo`. Verify the spec passes.
- [x] 7.2 Red then green in the same spec: a `followLog` for `demo` posts the tail and a later line with ANSI intact from the channel's tail, a variant with no log posts nothing and raises no error notification, and a follow of another slug stops webview delivery of the first without disposing its channel. Verify the spec passes.
- [x] 7.3 Task-group commit (`feat(variant-vscode): frame a watch and follow its log in the panel`) with 7.1 and 7.2.

## 8. UI log origin

- [x] 8.1 Red then green in `packages/variant-log/src/log.spec.ts`: the origin enum is `cli`, `mcp`, `ui` in that order. Verify the spec passes.
- [x] 8.2 Red then green in `packages/variant-vscode/src/ipc.spec.ts` and `format-log.spec.ts`: a log request with origin `ui` ends the channel line with ` @ui` and does not contain ` [ui]`. An unknown origin still adds no suffix. Verify the specs pass.
- [x] 8.3 Red then green in `packages/variant-vscode/src/variants-view.spec.ts` and `variants-panel.spec.ts`: play, the lines the action reports, and the finish line end with ` @ui`. Verify the specs pass.
- [x] 8.4 Red then green in the server action spec: `watch`, a reported line, and `watch finished` are socket log requests with origin `ui` and the slug; a missing socket still returns 200. Verify the spec passes.
- [x] 8.5 Task-group commits (`feat(variant-log): add origin ui`, `feat(variant-vscode): mark ui actions with @ui`, `feat(variant-server): forward ui action logs`).

## 9. Documentation and gates

- [x] 9.1 Update `docs/vscode/extension.md` and the `variant ui` section of `docs/guide/cli.md` so they name the list, the content frame, the watch log, the running-only URL, the browser favicon, the output channel `Variant Worktrees - <slug>` removed on implode, and that a UI action's channel line ends with ` @ui`. Add the Unreleased notes to the root `CHANGELOG.md` and `packages/variant-vscode/CHANGELOG.md`. Extend `scripts/docs-site.spec.ts` for the new sentences. Verify `task docs:sentences` and `bun test scripts/docs-site.spec.ts` pass.
- [x] 9.2 `openspec validate --all --strict --no-interactive` and `task check:full` pass.
- [x] 9.3 Task-group commit (`docs: describe the variants page panes`) with 9.1.

## 10. Header icon, version, gripper

- [x] 10.1 Red then green: the built header image is a data URL of the same bytes as the 32×32 product icon, and `index.html` still links the favicon files. The collapsed header draws the mini icon in the theme colour. Verify the build spec and the list spec pass.
- [x] 10.2 Red then green: the expanded header shows the variants app version beside the icon, and the collapsed header does not. Verify the list spec passes.
- [x] 10.3 Red then green: a gripper drag keeps moving after the pointer leaves the gripper, until release, and a cover stops the content frame from taking the pointer. Verify the list spec passes.
- [x] 10.4 Say in the `variant ui` docs and the changelogs that the list header shows the product icon and the app version.
