## 1. Channel handle

- [x] 1.1 Red then green in `packages/chat-renamer-vscode/src/log.spec.ts`: `createExtensionLogChannel` returns `{ log, show }`, `show()` shows the one channel it created with preserve-focus, and outside an editor host `show()` does nothing and does not throw. Implement in `src/log.ts`, make `createExtensionLog` return its `.log`, export the function from `src/index.ts`. Verify `bun test src/log.spec.ts` passes in `packages/chat-renamer-vscode` and the existing `createExtensionLog` tests are unchanged.
- [x] 1.2 Commit 1.1 (`feat(chat-renamer): hand back the log channel handle`). Verify the commit does not touch `openspec/`.
- [x] 1.3 Rework `show` to select the channel as Previewur does. Red then green in `packages/chat-renamer-vscode/src/log.spec.ts`: `show()` shows the channel, then runs the listed command that starts with `workbench.action.output.show.` and contains the extension id and the channel name and no other, and does not throw when none matches, when listing throws, or outside a host. Implement in `src/log.ts` (`show` returns a promise). Verify `bun test src/log.spec.ts` passes in `packages/chat-renamer-vscode`.
- [x] 1.4 Commit 1.3 (`fix(chat-renamer): select the log channel when showing it`). Verify the commit does not touch `openspec/`.

## 2. Command and gear

- [x] 2.1 Red then green in `packages/variant-vscode/src/extension.spec.ts`: activating registers `variant.showLogs`, running it with no workspace folder shows the one `Variant Worktrees` channel, and running it twice creates no second channel. Add `show` call recording to the `createOutputChannel` mock in `src/test/mock-vscode.ts` if a test needs it. Implement in `src/extension.ts` using `createExtensionLogChannel`. Verify `bun test src/extension.spec.ts` passes in `packages/variant-vscode`.
- [x] 2.2 Red then green in `packages/variant-vscode/src/variants-view.spec.ts`: the manifest declares `variant.showLogs` titled `Variant: Show Logs` with the output icon, it is not hidden in `commandPalette`, and the `view/title` gear entry of both `variant.variants` and `variant.worktrees` has `alt` `variant.showLogs` while staying the last title action. Implement in `packages/variant-vscode/package.json`. Verify `bun test src/variants-view.spec.ts` passes.
- [x] 2.3 Commit 2.1 and 2.2 (`feat(variant-vscode): show logs from the tree gear with Alt`). Verify the commit does not touch `openspec/`.

## 3. Docs

- [x] 3.1 Name the command and the Alt gear in `docs/vscode/extension.md` (the gear row and the commands list), `packages/variant-vscode/README.md`, and `README.md` where the gear is described; add an Unreleased `Added` bullet to `CHANGELOG.md` and `packages/variant-vscode/CHANGELOG.md`. Verify `openspec validate --all --strict --no-interactive` passes and `task check:full` is green.
- [x] 3.2 Commit (`docs(variant-vscode): document Variant: Show Logs`) with 3.1 only. Verify it touches neither `openspec/` nor `src`.

## 4. Verification

- [x] 4.1 Run `task lint`, `task test`, `task build`, and `openspec validate --all --strict --no-interactive`. Verify all pass. In an editor with the built `.vsix`, hold Alt over the gear in both trees and verify the output icon, the tooltip, and that the click shows the `Variant Worktrees` channel.
