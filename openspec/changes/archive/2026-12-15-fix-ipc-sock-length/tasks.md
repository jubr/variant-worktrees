## 1. Socket paths and listener (`variant-ipc`)

- [x] 1.1 Add failing tests in `socket.spec.ts` for `socketPaths` (`vw.sock` first, `$TMPDIR` second only when set and different from the third, the platform directory third for macOS, Linux and Windows inputs with no environment dependence, same list for a main checkout and its worktree), then implement it and verify they pass
- [x] 1.2 Add failing tests for a listener on a list: first path binds, too-long first path falls back with one `warn` event, live first path does not fall back, unsafe fallback directory is skipped, nothing binds emits one `error` event, no path beyond the first three is ever bound; implement `createListener` over a list and verify they pass
- [x] 1.3 Add failing tests for `connect` on a list (first path, fallback only, stale first path, no listener creates no file); implement and verify they pass
- [x] 1.4 Rename the exported helper and file-name constant, update `requestChatEmoji` to use the list, and verify `bun run build` and `bun test` pass in `packages/variant-ipc`

## 2. Callers

- [x] 2.1 Switch `variant-cli` (`ipc-vscode.ts`, chat commands), `variant-mcp` (`editor-log.ts`) and their specs to the list, and verify the package tests pass
- [x] 2.2 Add failing tests in `variant-vscode/src/ipc.spec.ts` for activation on a path too long for the operating system (fallback bound, one warning in the channel), no path binds (one error, activation completes), and deactivation removing the fallback file; update the existing scenarios to `vw.sock`; make `bindSockets` log instead of swallowing, and verify the tests pass

## 3. CLI version notification (`variant-vscode`)

- [x] 3.1 Add failing tests in a sibling `variant-version.spec.ts` for the version comparison (numeric core only, suffix ignored, equal and higher pass, lower fails) and for the check, which runs `mise x -- variant --version` in the workspace with the configured Mise executable (lower version shows one warning naming both versions, once per activation; equal, no Mise or no `variant`, failing probe and unparseable output show nothing; activation does not wait for it; the `mise upgrade` button runs `mise upgrade --bump --no-global packslip:jubr/variant-worktrees` in the workspace folder and confirms a success; a failure shows Mise's message; a `bleed` Mise version adds the bleed text); implement `minimumVariantVersion` and the check in `variant-version.ts` and verify they pass
- [x] 3.2 Call the check from `activate` in `extension.ts` when a workspace folder is open and verify with a test in `extension.spec.ts` that a lower version shows the notification
- [x] 3.3 Add one dense line to the Development patterns list in `CONTRIBUTING.md`: when to bump `minimumVariantVersion` and the path of the code; verify the line cites `packages/variant-vscode/src/variant-version.ts`

## 4. Documentation and housekeeping

- [x] 4.1 Update `docs/vscode/socket-ipc.md` for the file name, the fallback, the warning, and that `$TMPDIR` is only a late candidate; verify `task docs:build` passes
- [x] 4.2 Add `.vscode/vw.sock` to `.gitignore` next to the existing entry and add `CHANGELOG.md` entries (root and `variant-vscode`); verify with `git diff`
- [x] 4.3 Verify against the real limit: run the extension-host Node (`ELECTRON_RUN_AS_NODE=1` Cursor binary) listener test with a 105-character path and confirm the fallback binds
- [x] 4.4 Run `openspec validate --all --strict --no-interactive` and `task check:all`, and verify both pass
