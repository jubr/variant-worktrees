## Why

Each default phase emoji has its own text anchor, and those anchors sit to the right of the 16px square. One shared anchor puts the painted glyph on the center of that square.

## What Changes

- Every phase emoji uses the same `<text>` anchor: `x` 8, `y` 8.5, `text-anchor` middle, `dominant-baseline` central, `font-size` 12. A variation selector does not change it. An emoji that is not one of the eight defaults uses that same anchor.
- The per-emoji anchor table goes away.
- The square, the 50% saturation, the 2px inset, the fallback mark, and the green circle after a running slug stay as they are.

Non-goals: the variants app, chat titles, the activity-bar container icon, and the run-state circle.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-vscode/variants-tree`: the phase emoji in the row icon uses one text anchor, `x` 8 and `y` 8.5, instead of a per-emoji anchor.

## Impact

- `packages/variant-vscode`: `tree-icon.ts`, its sibling spec, and the extension changelog. The Explorer section and the activity-bar tree share one icon, so both rows move together.
- No library, CLI, app, or socket behavior changes.
