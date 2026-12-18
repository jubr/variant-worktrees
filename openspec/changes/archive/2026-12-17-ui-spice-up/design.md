## Context

See proposal.md for why. What exists today:

- `variant-ui` is one list (`VariantList` / `VariantRow`). A URL is an `<a target="_blank">` whenever `record.url` is set. `record.url` is the first own watch that has a URL, alive or not (`ownWatches` in `variant-api`). Show-output fetches `GET /api/variants/<slug>/log?lines=200` once in the browser and opens `OutputDialog`. In the editor the same action opens the log file.
- The Variant Worktrees tree shows Open url whenever `record.url` is set (`has-url`), and the tooltip always prints that URL. `uiServerOf` already hides the UI server item when `variant-ui` is not alive.
- The panel CSP is `default-src 'none'` plus nonce scripts, extension styles, and `font-src` / `img-src`. It sets no `frame-src`, so a frame cannot load. The page does not connect out; the webview talks through `postMessage`.
- The browser page is the Vite `index.html` served by `variant-server`, with a CSP that keeps scripts and styles on that server. Favicons already exist for the docs site at `docs/public/favicon-32.png` and `docs/public/favicon-16.png`. The activity-bar mark is `packages/variant-vscode/media/vw-mini-icon.svg`.
- `stateOf` in `variant-ui` already ignores the `variant-ui` watch when it decides `watching` / `up` / `down`. The tree imports that helper.

## Goals / Non-Goals

**Goals:**

- One function decides the URL a person may see, and both the app and the tree use it.
- The browser page and the editor panel render the same panes. Only the browser document gets a favicon.
- The log pane follows the file. The browser uses a stream on the existing server. The panel keeps `connect-src` closed and receives the text from the extension.
- One tail of `watch.log` feeds both the panel and an output channel `Variant Worktrees - {slug}`. A watch started from the CLI is covered, because the file is the source.

**Non-Goals:**

- Changing `list`'s `url` field, proxying framed pages, or collapsing the native tree. See the proposal.

## Decisions

### 1. Shown URL is a view helper, not a new `list` field

`shownUrl` lives next to `stateOf` in `variant-ui`. It returns the `url` of the first watch other than `variant-ui` with `alive === true`, in the record's watch order, or nothing. The app's url cell and the tree's Open url, tooltip, and `has-url` context all use it. `record.url` stays the first stored URL so `variant list` does not change.

Alternative: teach `list` to drop dead URLs. That would change the CLI table and every JSON consumer to hide a fact the files still hold. The proposal keeps that field.

### 2. The content pane is a frame

The activated URL is the `src` of an iframe. Primary activation does not navigate the variants page. The server CSP and the panel CSP gain `frame-src http: https:`. Scripts stay as they are. The panel also sets `connect-src 'none'` so the new frame permission is not a connection permission.

Alternative: the server fetches the watch and serves it same-origin. That strips the framed page's own refusal, puts the watch's cookies on the UI origin, and is a proxy. Rejected.

### 3. Log follow is a stream per host

The browser opens `GET /api/variants/<slug>/log/follow` as server-sent events: one `tail` event (last 2000 lines at most), then `append` events, plus a comment every 15 seconds. ANSI bytes are copied through. No log file is 404. `GET /api/variants/<slug>/log` stays the one-shot tail.

The webview sends `followLog` / `unfollowLog` on the existing message port. It does not read the file. The extension already tails that file for the output channel (decision 8) and posts `{ type: "log", slug, text }` from that same tail. Unfollow only drops the webview subscriber. The tail keeps running while the channel exists.

The app keeps a single follow. `showOutput(slug)` still runs, so the editor opens the file as it does today. The dialog and the browser `onOutput` path go away; the pane is the only log surface in the app.

Alternative: poll the one-shot endpoint. It repeats the tail and lags. Rejected.

### 4. ANSI and the filter stay in the app

A small SGR renderer in `variant-ui` turns color, bold, dim, italic, underline and reset into spans and drops other escape sequences. No new dependency. The filter compares the line with those sequences removed, case-insensitive, and does not touch the follow.

### 5. Grippers write three `localStorage` entries

`variant-ui.leftWidth` (pixels, expanded), `variant-ui.leftCollapsed` (`yes` or `no`), `variant-ui.split` (content fraction from 0 to 1). Missing or unreadable storage uses an expanded list wide enough for the four columns and a half split. The 10/90 rule is applied at layout time from whether a frame `src` is set and whether the log text is non-empty. It does not overwrite the stored split. A drag always writes the split the person just set. Collapsing the list does not write over `leftWidth`.

The browser and the webview have different origins, so each remembers its own sizes.

### 6. Icons are the ones already published

The Vite app ships copies of `favicon-32.png`, `favicon-16.png` and `vw-mini-icon.svg`. `index.html` links the two PNGs. The expanded header uses the 32×32 icon. The collapsed header uses the mini svg. Nothing is redrawn.

### 7. Collapsed initials call `abbreviate`

The collapsed row shows `abbreviate(slug)` from `variant-config`, the same function that derives `variant.abbr` from a directory name. Words split on characters that are not letters or digits and on a lowercase-to-uppercase boundary. The first letter or digit of each word is kept and lowercased. No letter or digit yields `app`. `vscode-tree-settings` → `vts`, `main` → `m`, `moreStuff` → `ms`. A hyphen-only split is the wrong function: it would turn `moreStuff` into `m`.

`abbreviate` moves to a module that imports nothing from Node, and `variant-ui` imports that module. The current file also reads the filesystem, and the webview bundle must not pull that in. The collapsed row renders the phase emoji (when present) and those initials. The accessible name stays the slug. The tree does not gain a collapsed mode.

### 8. One tail of `watch.log` feeds a per-variant output channel

The extension can create and dispose output channels by name. It keeps at most one channel named `Variant Worktrees - {slug}`.

The source of the watch text is `.cache/variant/watch.log`. Attached `watch`, detached `watch`, and a watch started from the CLI all write that file. The extension tails it the way attached `watch` already follows the file: remember the size, read new bytes, and on a shrink (a new watch truncates the file) clear the channel and start again. The first read is at most the last 2000 lines. ANSI bytes are copied unchanged. `fs.watch` is not the reader. A size poll is what the CLI follow already trusts.

A library log event that carries a slug is still written to the **Variant Worktrees** channel, and the same formatted line is appended to `Variant Worktrees - {slug}`, creating that channel if needed. An event with no slug stays on the main channel only, so the database contact warning still does not open a channel of its own.

`down` leaves the channel. The variant disappearing (implode) stops the tail and `dispose()`s the channel. Extension deactivation disposes every one of them. A later variant with the same slug creates a new channel.

Alternative: have the watch process push lines over the editor socket. The detached supervisor would need a live extension, and a CLI watch with the extension closed would drop those lines. The file is already the record. Rejected.

### 9. UI actions use origin `ui`

`LogOrigin` gains `ui` after `mcp`. The channel rule stays the one CLI and MCP already use: the formatted line, then ` @` and the origin. An unknown origin still adds nothing.

The browser server is its own process, so it cannot write the channel directly. While it runs `watch`, `down`, or `implode`, it sends the same start line, reported lines, and finish or failure line the editor records, as socket `log` requests with origin `ui`, level `info`, and the variant's slug. A missing socket does not fail the action. The empty `log` callback goes away.

The Variants view and the panel already record those lines in-process. They append ` @ui` there. They do not also send a socket request, so a click is not stamped twice. Onboarding and chat-renamer lines are not UI actions and gain no suffix.

## Risks / Trade-offs

- [A watch sets `X-Frame-Options` or `frame-ancestors` and the frame stays blank] → The URL text stays in the list to copy. No proxy.
- [A follow keeps a file open] → Cap the first read at 2000 lines. The browser stream stops when the client drops. The extension tail stops on implode and on deactivation, not when the panel closes.
- [Two readers of one `watch.log`] → The panel and the output channel share one tail. The browser has its own stream because no extension is in that path.
- [A long ANSI line is expensive to re-render on every append] → Append new lines. Do not re-parse the whole tail on each chunk.
- [`localStorage` throws] → Catch it and keep the defaults. The page still works.
- [10/90 hides a gripper the person just set] → The stored split returns as soon as both panes have content, or neither does.

## Migration Plan

No stored project data changes. Deploy is the usual app and extension build. Rollback is reverting those commits. Leftover `variant-ui.*` entries in `localStorage` are unused after rollback and can stay.

## Open Questions

None. The assumptions in the decisions above are the ones the specs already require.
