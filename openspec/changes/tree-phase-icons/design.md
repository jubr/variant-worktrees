## Context

See proposal.md for why. The Explorer section and the activity-bar tree are one `VariantsTreeProvider`, so one icon path covers both. A row has a single `iconPath`. Today that is a `ThemeIcon`: `circle-filled` in `charts.green` when watching, `arrow-up` when up, `circle-outline` when down, and `loading~spin` while a command or the ready check is in progress. The phase emoji is prefixed to the label. `vw-mini-icon.svg` is the activity-bar container mark. It is monochrome (`currentColor`) and already packaged. `variant.phase.treeEmoji: hide` omits `phaseEmoji` on the record before the tree sees it. The variants app renders the emoji in the row text and is out of scope.

A file decoration is the workbench's annotation slot. Its badge is a `::after` on the label, so the character sits after the slug, and its color sets `color` on that row when `explorer.decorations.colors` is on. That setting defaults to on, so a decoration color paints the slug as well as the badge.

## Goals / Non-Goals

**Goals:**

- One icon document per glyph and theme the tree can hash: the phase emoji at 25% saturation, or the packaged monochrome mark when there is no emoji, centered with a 2px inset (1pt) inside a gray square. The fill is `#3C3C3C` in a dark or high-contrast theme, `#D4D4D4` in a light theme, and `#C4C4C4` in a high-contrast light theme. The square has no outline. Run state does not change the document. The theme kind does.
- A `watching` or `up` row shows the character 🟢 after the slug. A `down` row shows nothing there. The decoration sets no color.
- Tests can read the icon document and the decoration. They do not need a workbench.

**Non-Goals:**

- Coloring the slug, or following a theme's customized colors. The fill and the mark are fixed hexes because a file icon cannot inherit `currentColor`.
- Changing the app, chat titles, or the activity-bar container icon.
- Putting the circle in the description. The description stays the uptime.

## Decisions

### 1. The run mark is a decoration badge with no color

The phase emoji (or the fallback mark) and its square are one image set as `iconPath`. The green circle is a file decoration on a `variant-row` URI whose path is `/${slug}`. The badge is 🟢 and the decoration's color is unset, so the workbench's badge rule uses `color: inherit` and the label class, when applied, is also `inherit`. The emoji glyph stays green. A `down` row sets no URI. While the row is busy or held for the ready check, `iconPath` stays `loading~spin`, the URI is unset, and `provideFileDecoration` returns nothing. The provider fires `onDidChangeFileDecorations` when the records, the hold, or the release change. The view registers that provider.

Alternative: set `FileDecoration.color` to `charts.green`. The workbench then paints the slug. Rejected.

Alternative: draw the circle into the icon. It sits on the glyph, not after the slug. Rejected.

### 2. The emoji icon is an SVG with the filter on the glyph only

A pure function builds the SVG. The emoji is the text of a `<text>` node, `font-size` 12, `text-anchor` `middle`, `dominant-baseline` `central`. 1pt is 2px on this 16px icon. The em square would sit at the center, but at 16px on a 2× display the emoji bitmap is left and high of that square, so each default phase emoji has its own anchor: ▶ and ⏯ and 🟢 and 📦 and 🎁 at `9.5,8.5`, 🔨 at `9.75,8.75`, 🧪 and 🚦 at `9.25,8.5`. A variation selector does not change the anchor. An emoji with no entry stays at `8,8`. The ink then fills the inner 12×12, except a tall glyph such as 🚦, whose width stays narrower so the height still fits. A filter `feColorMatrix` with `type="saturate"` and `values="0.25"` applies to that node and not to the square. The square is a rectangle `width` 16 `height` 16 and no stroke. Its fill is `#3C3C3C` for `dark` and `high-contrast`, `#D4D4D4` for `light`, and `#C4C4C4` for `high-contrast-light`. The packaged mark is nested at `x` 2 `y` 2, 12 of the 16 units, and its `currentColor` is rewritten to `#E6E6E6`, `#FFFFFF`, `#333333`, or `#292929` for those four themes. No new dependency. `watching`, `up`, and `down` share the document for one theme. The view reads `ColorThemeKind` and refreshes the tree when it changes, so the hashed file follows the theme.

A file icon is painted as an image, so `currentColor` stays black. The mark therefore uses the hex. The activity-bar file keeps `currentColor`, because the workbench masks that icon.

The tree writes each distinct document once under the extension global storage and sets `iconPath` to that file. The file name is a hash of the document, so a new drawing does not reuse an older file. `loading~spin` does not write a file.

Alternative: a hairline stroke in the text color. The square already reads on a dark sidebar by its fill. Rejected.

### 3. The mark contrasts with the fill

`#E6E6E6` on `#3C3C3C` stays visible in a dark sidebar. `#333333` on `#D4D4D4` stays visible in a light sidebar. High contrast uses `#FFFFFF` and `#292929`. A customized theme color stays these hexes.

## Risks / Trade-offs

- [A color-emoji glyph ignores `feColorMatrix` when the workbench paints the SVG as an image, so the emoji stays fully saturated] → The filter is on the glyph in the document the tests lock. If a host shows full saturation, rasterize that same document to PNG in this module and point `iconPath` at the PNG. No native dependency until that shows up.
- [The generated files accumulate in global storage] → They are a cache keyed by content. Deleting the directory just rebuilds it. They are not variant state.
- [A cached framed mark lags a future edit of `vw-mini-icon.svg`] → The tree reads the packaged file when it builds the document, so the next refresh after an extension rebuild picks up the new mark.
- [🟢 is an emoji, so a host may draw it a little larger than the letter o] → The badge sets no font size of its own, so it uses the label's font. The character stays 🟢 rather than a `ThemeColor`, which would recolor the slug.

## Migration Plan

No stored project data changes. Deploy is the extension build. Rollback is reverting that commit. Leftover files in the extension global storage are unused after rollback and can stay.

## Open Questions

None. The assumptions above are the ones the specs already require.
