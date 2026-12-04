## Context

See proposal.md for why. The Explorer section and the activity-bar tree are one `VariantsTreeProvider`, so one icon path covers both. A row has a single `iconPath`. Today that is a `ThemeIcon`: `circle-filled` in `charts.green` when watching, `arrow-up` when up, `circle-outline` when down, and `loading~spin` while a command or the ready check is in progress. The phase emoji is prefixed to the label. `vw-mini-icon.svg` is the activity-bar container mark. It is monochrome (`currentColor`) and already packaged. `variant.phase.treeEmoji: hide` omits `phaseEmoji` on the record before the tree sees it. The variants app renders the emoji in the row text and is out of scope.

A file decoration is the workbench's annotation slot. Its badge is a `::after` on `.monaco-icon-label`, so the character sits after the label, and its color sets `color` on that row, which paints the slug. That is not a dot in the icon's upper right.

## Goals / Non-Goals

**Goals:**

- One icon document per row state the tree can hash: the phase emoji at 25% saturation, or the packaged monochrome mark when there is no emoji, drawn a little smaller inside a hairline text-color box, plus a filled green dot only while the variant is running.
- The dot's green is the workbench default of `charts.green` for the active theme kind.
- Tests can read the icon document. They do not need a workbench.

**Non-Goals:**

- A second icon, a decoration badge, or a character in the description. The description stays the uptime.
- Following a theme's customized `charts.green`. The extension host cannot resolve a `ThemeColor` to a fill inside an image.
- Changing the app, chat titles, or the activity-bar container icon.

## Decisions

### 1. The run mark is drawn into the icon

The phase emoji (or the fallback mark) and the green dot are one image set as `iconPath`. The dot is a small filled circle in the upper right, about the size of a degree sign. It is present only for `watching` and `up`. `down`, including stale, has no circle. While the row is busy or held for the ready check, `iconPath` stays `loading~spin` and that image is not used.

Alternative: a `FileDecoration` badge. It lands after the label and colors the slug. Rejected.

Alternative: keep `circle-filled` as `iconPath` and leave the emoji in the label. That keeps today's scan order. Rejected by the proposal.

### 2. The emoji icon is an SVG with the filter on the glyph only

A pure function builds the SVG. The emoji is the text of a `<text>` node, a size smaller than the slot. A filter `feColorMatrix` with `type="saturate"` and `values="0.25"` applies to that node and not to the circle or the box, so the dot stays the green below. The document uses a 16×16 view box. A hairline rectangle, stroke `currentColor` and width half a unit, frames every row icon, so the outline follows the text foreground. The packaged mark is nested in that frame at 14 of the 16 units. The circle sits snug in the top-right corner: its radius is three eighths of the icon and its edge touches the top and the right. No new dependency.

A down row with no `phaseEmoji` uses this same document: the packaged mark, scaled a little smaller, inside the hairline box, with no circle. `currentColor` in that document still follows the theme foreground.

A running row with no `phaseEmoji` is that framed mark with the circle. The artwork is not copied into a second static file.

The tree writes each distinct document once under the extension global storage and sets `iconPath` to that file. The file name is a hash of the document, so a new drawing does not reuse an older file. A theme change refreshes the tree so a running dot is rewritten. `loading~spin` does not write a file.

Alternative: a `ThemeIcon` for the dot on top of a custom icon. `iconPath` holds one value. Rejected.

### 3. The dot uses the default `charts.green` for the theme kind

| Theme kind | Fill |
| --- | --- |
| Dark | `#89D185` |
| Light | `#388A34` |
| High contrast | `#89D185` |
| High contrast light | `#374e06` |

These are the workbench defaults of `charts.green`. The tree reads `ColorThemeKind` and picks the row. A customized `charts.green` stays the default hex.

Alternative: `currentColor` for the dot. It would match the slug and not read as running. Rejected.

## Risks / Trade-offs

- [A color-emoji glyph ignores `feColorMatrix` when the workbench paints the SVG as an image, so the emoji stays fully saturated] → The filter is on the glyph in the document the tests lock. If a host shows full saturation, rasterize that same document to PNG in this module and point `iconPath` at the PNG. No native dependency until that shows up.
- [The generated files accumulate in global storage] → They are a cache keyed by content. Deleting the directory just rebuilds it. They are not variant state.
- [The monochrome mark plus a circle no longer matches a future edit of `vw-mini-icon.svg` until the next run] → The running fallback reads the packaged file when it builds the document, so a rebuilt extension picks up the new mark.

## Migration Plan

No stored project data changes. Deploy is the extension build. Rollback is reverting that commit. Leftover files in the extension global storage are unused after rollback and can stay.

## Open Questions

None. The assumptions above are the ones the specs already require.
