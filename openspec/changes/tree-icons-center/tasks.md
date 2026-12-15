## 1. One text anchor

- [ ] 1.1 Red then green in `packages/variant-vscode/src/tree-icon.spec.ts`: ▶️, ▶, ⏯️, ⏯, 🔨, 🧪, 🚦, 🟢, 📦, 🎁, and an emoji that is not a default phase emoji each place the text at `x="8"` `y="8.5"` with `text-anchor="middle"`, `dominant-baseline="central"`, and `font-size="12"`. The square fills, the saturate filter, and the mark inset stay as they are. Remove the per-emoji anchors in `src/tree-icon.ts` as in `design.md`. Verify `bun test src/tree-icon.spec.ts` passes in `packages/variant-vscode`.
- [ ] 1.2 Commit (`fix(variant-vscode): share one anchor for tree emoji`) with the code and tests of 1.1. Verify the commit does not touch `openspec/`.

## 2. Changelog

- [ ] 2.1 Add one Unreleased bullet under Fixed in `CHANGELOG.md` and `packages/variant-vscode/CHANGELOG.md`: the tree's phase emoji uses one anchor, `x` 8 and `y` 8.5. Run `openspec validate --all --strict --no-interactive` and verify it passes.
- [ ] 2.2 Commit (`docs(variant-vscode): note the shared tree-icon anchor`) with 2.1 only. Verify the commit does not touch `openspec/` or `packages/variant-vscode/src`.
