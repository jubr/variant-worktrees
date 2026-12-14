## 1. Socket paths and listener (`variant-ipc`)

- [ ] 1.1 Add failing tests in `socket.spec.ts` for `socketPaths` (`vw.sock` first, `$TMPDIR/variant-worktrees/vw-<hash>.sock` second, same list for a main checkout and its worktree), then implement it and verify they pass
- [ ] 1.2 Add failing tests for a listener on a list: first path binds, too-long first path falls back with one `warn` event, live first path does not fall back, unsafe fallback directory is skipped, nothing binds emits one `error` event; implement `createListener` over a list and verify they pass
- [ ] 1.3 Add failing tests for `connect` on a list (first path, fallback only, stale first path, no listener creates no file); implement and verify they pass
- [ ] 1.4 Rename the exported helper and file-name constant, update `requestChatEmoji` to use the list, and verify `bun run build` and `bun test` pass in `packages/variant-ipc`

## 2. Callers

- [ ] 2.1 Switch `variant-cli` (`ipc-vscode.ts`, chat commands), `variant-mcp` (`editor-log.ts`) and their specs to the list, and verify the package tests pass
- [ ] 2.2 Add failing tests in `variant-vscode/src/ipc.spec.ts` for activation on a path too long for the operating system (fallback bound, one warning in the channel), no path binds (one error, activation completes), and deactivation removing the fallback file; update the existing scenarios to `vw.sock`; make `bindSockets` log instead of swallowing, and verify the tests pass

## 3. Documentation and housekeeping

- [ ] 3.1 Update `docs/vscode/socket-ipc.md` for the file name, the fallback, the warning, and the `$TMPDIR` caveat; verify `task docs:build` passes
- [ ] 3.2 Replace the `.gitignore` entry with `.vscode/vw.sock` and add `CHANGELOG.md` entries (root and `variant-vscode`), marking the file name change as breaking; verify with `git diff`
- [ ] 3.3 Verify against the real limit: run the extension-host Node (`ELECTRON_RUN_AS_NODE=1` Cursor binary) listener test with a 105-character path and confirm the fallback binds
- [ ] 3.4 Run `openspec validate --all --strict --no-interactive` and `task check:all`, and verify both pass
