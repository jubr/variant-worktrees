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

The webview sends `followLog` / `unfollowLog` on the existing message port. The extension reads the file and posts `{ type: "log", slug, text }` for the tail and for later additions. It stops on unfollow, on a different slug, and when the panel closes. The webview never reads the file itself.

The app keeps a single follow. `showOutput(slug)` still runs, so the editor opens the file as it does today. The dialog and the browser `onOutput` path go away; the pane is the only log surface in the app.

Alternative: poll the one-shot endpoint. It repeats the tail and lags. Rejected.

### 4. ANSI and the filter stay in the app

A small SGR renderer in `variant-ui` turns color, bold, dim, italic, underline and reset into spans and drops other escape sequences. No new dependency. The filter compares the line with those sequences removed, case-insensitive, and does not touch the follow.

### 5. Grippers write three `localStorage` entries

`variant-ui.leftWidth` (pixels, expanded), `variant-ui.leftCollapsed` (`yes` or `no`), `variant-ui.split` (content fraction from 0 to 1). Missing or unreadable storage uses an expanded list wide enough for the four columns and a half split. The 10/90 rule is applied at layout time from whether a frame `src` is set and whether the log text is non-empty. It does not overwrite the stored split. A drag always writes the split the person just set. Collapsing the list does not write over `leftWidth`.

The browser and the webview have different origins, so each remembers its own sizes.

### 6. Icons are the ones already published

The Vite app ships copies of `favicon-32.png`, `favicon-16.png` and `vw-mini-icon.svg`. `index.html` links the two PNGs. The expanded header uses the 32×32 icon. The collapsed header uses the mini svg. Nothing is redrawn.

### 7. Initials are a pure function of the slug

Split on `-`, drop empty pieces, take the first character of each, lower-case. `vscode-tree-settings` → `vts`. The collapsed row renders the phase emoji (when present) and those initials. The accessible name stays the slug. The tree does not gain a collapsed mode.

## Risks / Trade-offs

- [A watch sets `X-Frame-Options` or `frame-ancestors` and the frame stays blank] → The URL text stays in the list to copy. No proxy.
- [A follow keeps a file open] → Cap the first read at 2000 lines, stop on unfollow and on panel close, and send the 15-second comment so a dead browser is not the only signal.
- [A long ANSI line is expensive to re-render on every append] → Append new lines. Do not re-parse the whole tail on each chunk.
- [`localStorage` throws] → Catch it and keep the defaults. The page still works.
- [10/90 hides a gripper the person just set] → The stored split returns as soon as both panes have content, or neither does.

## Migration Plan

No stored project data changes. Deploy is the usual app and extension build. Rollback is reverting those commits. Leftover `variant-ui.*` entries in `localStorage` are unused after rollback and can stay.

## Open Questions

None. The assumptions in the decisions above are the ones the specs already require.
