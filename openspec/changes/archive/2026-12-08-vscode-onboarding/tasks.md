## 1. Dialog

- [x] 1.1 Red then green in `packages/variant-vscode/src/onboarding-html.spec.ts`: heading `Initialize into workspace`; icon 40×40 at the top right; collapsed `Detected values` under the variants.yaml checkbox (after the existing-file note when that note shows); `Prefix` label and input on one row inside collapsed `Advanced`, input filling the row; intro sentences for nothing detected, postgres with watches `fe` then `be`, one watch `web` and no database, and sqlite with no watches; list lines `Abbreviation`, `Prefix`, `Branch`, `Database`, and `Watch: fe (vite)`; no database line when none was detected; the Prefix line follows the field; a failed preview shows its message and the ports-only intro; no password in the list; opening the page writes nothing. Implement `buildOnboardingHtml` as in `design.md`. Verify that spec passes.
- [x] 1.2 Red then green in `packages/variant-vscode/src/onboarding-view.spec.ts`: opening the dialog previews with `renderInitConfig` for the onboarding directory and does not write `variants.yaml`; the summary reaches the page; a thrown preview leaves Cancel and Initialize usable and shows the message; an existing `variants.yaml` keeps the first checkbox unchecked and disabled and still shows the preview. Verify that spec passes.
- [x] 1.3 Task-group commit (`feat(variant-vscode): show detected values in onboarding`) with the code and tests of 1.1 and 1.2. Verify the commit contains those files and no docs or `openspec/`.

## 2. Welcome and notification

- [x] 2.1 Red then green in `packages/variant-vscode/src/test/variants-manifest.spec.ts`: both trees keep `viewsWelcome`. The no-config text is `Variant Worktrees is not initialized in this workspace.` with `[Onboard](command:variant.onboardingInit)`. The `noVariants` text is `Variant Worktrees is not initialized, but no worktrees have been created yet.` with `[Onboard](command:variant.create)`. Neither string references the extension icon. Tree `when` clauses stay as they are. Verify that spec passes.
- [x] 2.2 Red then green in `packages/variant-vscode/src/onboarding-notice.spec.ts` and `packages/variant-vscode/src/variants-view.spec.ts`: the notification is `Detected <detected>, want to bootstrap Variant Worktrees in this repo?` with button `Bootstrap Variant Worktrees`, and the empty-list welcome assertions match 2.1. Verify those specs pass.
- [x] 2.3 Task-group commit (`feat(variant-vscode): name Variant Worktrees in onboarding`) with the code and tests of 2.1 and 2.2. Verify the commit contains those files and no docs or `openspec/`.

## 3. Docs

- [x] 3.1 Update `docs/vscode/extension.md`, `packages/variant-vscode/README.md`, `README.md`, and the `Unreleased` sections of `CHANGELOG.md` and `packages/variant-vscode/CHANGELOG.md`: the dialog heading is `Initialize into workspace`, the intro names the detected database and watches and omits either that was not detected, `Detected values` lists the preview, Prefix sits on one row, the dialog icon is 40×40, the tree welcomes stay `viewsWelcome` with no icon, and the notification says Variant Worktrees. Verify those sentences match `specs/variant-vscode/onboarding/spec.md` and `specs/variant-vscode/variants-tree/spec.md`.
- [x] 3.2 Run `openspec validate --all --strict --no-interactive` and verify it passes. Task-group commit (`docs(variant-vscode): describe onboarding copy`) with 3.1 only. Verify the commit does not mix product code or `openspec/`.

## 4. Play without watches

- [x] 4.1 Hide the inline play control on a down row whose directory has no watch that play would start. `main` with no worktree uses the workspace folder. Editing `variants.yaml` updates the control without a reload. Verify `configured-watches.spec.ts`, `variants-tree.spec.ts`, and `variants-view.spec.ts`.
