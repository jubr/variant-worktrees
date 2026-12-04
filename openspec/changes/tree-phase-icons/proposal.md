## Why

The Variant Worktrees tree spends its one icon on run state (hollow dot, green dot, or arrow) and puts the phase emoji in the label. The phase is what a person scans for across many variants, and a running variant only needs a small mark that it is up.

## What Changes

- The tree row's primary icon is that variant's phase emoji, drawn at 25% saturation, a little smaller, inside a hairline box in the text color. The label is the slug, plus the database-only suffix when the worktree is gone. The emoji no longer leads the label.
- A row with no phase emoji uses the existing monochrome variant mark, `media/vw-mini-icon.svg`, as that icon. `variant.phase.treeEmoji: hide` already omits `phaseEmoji` from the record, so those rows use the same fallback.
- A running row (`watching` or `up`) draws the icon's hairline box in green. A `down` row, including a stale one, draws that box in the text foreground at half opacity. There is no separate run dot. The hollow dot and the up arrow leave the tree. The tooltip still names `watching`, `up`, and `down`.
- While a row is busy or waiting on the ready check, it still shows the loading spinner in place of that icon.
- Non-goals: the variants app keeps the phase emoji in front of the slug. Chat titles stay as they are. The activity-bar container icon stays `vw-mini-icon.svg`. Run state is not a second icon after the label, and it is not a file-decoration badge (that badge is drawn after the label and colors the slug).

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-vscode/variants-tree`: the row icon is the phase emoji at 25% saturation, or the monochrome variant mark when there is none, a little smaller and shifted left inside a half-transparent hairline box. The outline is green only while the variant is running. The phase emoji no longer leads the label, and the hollow dot and up arrow are gone.

## Impact

- `packages/variant-vscode`: the tree item's icon and label, its tests, the extension changelog, and `docs/vscode/extension.md`. The Explorer section and the activity-bar tree share one provider, so both rows change together.
- No library, CLI, or app behavior changes. `stateOf` stays the source of `watching`, `up`, and `down`.
