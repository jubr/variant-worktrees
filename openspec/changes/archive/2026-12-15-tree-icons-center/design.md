## Context

See [proposal.md](proposal.md) for why. The rasters, blue crosshairs, and sidebar shots are in [proof/index.html](proof/index.html). [proof/measure.html](proof/measure.html) and [proof/zoom.html](proof/zoom.html) measured the ink box. `treeIconSvg` builds the row icon. The emoji is one `<text>` node, `font-size` 12, `text-anchor` middle, `dominant-baseline` central, inside a 16×16 square. A table gives each default phase emoji its own `x` and `y`. A variation selector is stripped before that lookup. An emoji with no entry stays at `8,8`. The mark path is unchanged.

## Goals / Non-Goals

**Goals:**

- One anchor for every emoji: `x` 8, `y` 8.5.
- The per-emoji table is gone. A variation selector does not select a different anchor.

**Non-Goals:**

- A second anchor for a 16 device-pixel raster or for window zoom.
- Changing the square, the saturation filter, the mark inset, or the run-state circle.

## Decisions

### 1. The anchor is `8,8.5` for every emoji

`x` stays on the center of the 16-unit square. `y` is 8.5, half a user unit below that center. `text-anchor` stays `middle` and `dominant-baseline` stays `central`. The numbers are user units, not `50%`: `50%` is `y` 8 in this viewBox, and 8 leaves the ink high.

On a Chromium SVG-as-image raster of this document, the per-emoji anchors put the ink box about 1.5 user units right of center when the 16-unit viewBox is drawn at 32px (the 2× backing store of the 16px slot). `x` 8 and `y` 8 put that box on `x` and about 0.5 user units high. `y` 8.5 brings the 32px box onto the center for the default emoji. The hammer stays about 0.25 user units high there.

Alternative: keep the per-emoji table. Those `x` values are what shove the glyph right. Rejected.

Alternative: `y` 8 for every emoji. The 32px ink stays half a user unit high. Rejected.

### 2. The attributes are literal on the text node

The document writes `x="8"` and `y="8.5"`. Tests read those attributes. No lookup remains, so ▶ and ▶️ produce the same anchor.

## Risks / Trade-offs

- [A 16 device-pixel raster, and a 19px raster at one window zoom step (×1.2), mirror the half-pixel vertical error: `y` 8.5 sits as far low as `y` 8 sits high] → Accepted. The spec locks `y` 8.5 because that centers the 2× backing store. Do not add a size-specific anchor.
- [The hammer's ink stays about a quarter user unit high on the 32px raster, and at 16px `y` 8.5 is what centers that one glyph] → Accepted. One shared `y` is the requirement.
- [Another host's emoji font has a different bearing] → The anchor stays `8,8.5` until a later change. This change does not measure other fonts.
- [Global storage still holds the old icon files] → The document bytes change, so the content hash is a new file. The old files are unused.

## Migration Plan

No stored project data changes. Deploy is the extension build. Rollback is reverting that commit. Leftover icon files in the extension global storage can stay.

## Open Questions

None.
