## Why

The Variant Worktrees tree spends its one icon on run state (hollow dot, green dot, or arrow) and puts the phase emoji in the label. The phase is what a person scans for across many variants, and a running variant only needs a small mark that it is up.

## What Changes

- The tree row's primary icon is that variant's phase emoji, drawn at 50% saturation, centered with a 2px inset (1pt) inside a gray square. The fill is the dark gray `#3C3C3C` in a dark theme and `#D4D4D4` in a light theme. The square has no outline. The label is the slug, plus the database-only suffix when the worktree is gone. The emoji no longer leads the label.
- A row with no phase emoji uses the existing monochrome variant mark, `media/vw-mini-icon.svg`, as that glyph, centered in the same square and painted so it reads on the fill (`#E6E6E6` in a dark theme, `#333333` in a light theme). `variant.phase.treeEmoji: hide` already omits `phaseEmoji` from the record, so those rows use the same fallback.
- A running row (`watching` or `up`) shows a green filled circle, the character 🟢, after the slug. A `down` row, including a stale one, shows no circle. The slug stays the normal text color: the decoration has no color, because a file-decoration color paints the label as well as the badge when `explorer.decorations.colors` is on, and that setting defaults to on. The hollow dot and the up arrow leave the tree. The tooltip still names `watching`, `up`, and `down`.
- While a row is busy or waiting on the ready check, it still shows the loading spinner in place of that icon, and it shows no circle.
- Non-goals: the variants app keeps the phase emoji in front of the slug. Chat titles stay as they are. The activity-bar container icon stays `vw-mini-icon.svg`. Run state is not a second icon, and it is not a colored file decoration.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-vscode/variants-tree`: the row icon is the phase emoji at 50% saturation, or the monochrome variant mark when there is none, centered in a gray square with no outline. The square is dark gray in a dark theme and a darker light gray in a light theme. A running row shows a green circle after the slug and does not recolor the slug. The phase emoji no longer leads the label, and the hollow dot and up arrow are gone.

## Impact

- `packages/variant-vscode`: the tree item's icon and label, its tests, the extension changelog, and `docs/vscode/extension.md`. The Explorer section and the activity-bar tree share one provider, so both rows change together.
- No library, CLI, or app behavior changes. `stateOf` stays the source of `watching`, `up`, and `down`.
