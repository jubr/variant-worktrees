## 1. Operational reads warn

- [ ] 1.1 Add failing tests for [specs/variant-config/core | Local runtime state](../../specs/variant-config/core/spec.md#requirement-local-runtime-state) and [specs/variant-config/core | The runtime state records the spec phase and its chats](../../specs/variant-config/core/spec.md#requirement-the-runtime-state-records-the-spec-phase-and-its-chats) in `packages/variant-config/src/local.spec.ts`: an unknown key, a `pid` of `0`, a bad timestamp, `phase: finished`, an unknown key on a chat, a non-YAML `state.yaml` (no legacy fallback), and an unknown key in `runtime.yaml` each warn, keep the valid remainder, and do not throw. `writeRuntime` of an invalid value still throws. Schema `safeParse` tests stay strict. Verify with `mise x -- bun test packages/variant-config/src/local.spec.ts`: the new assertions fail.
- [ ] 1.2 Add a failing test for [specs/variant-config/cfg-runtime | Runtime state discovery](../../specs/variant-config/cfg-runtime/spec.md#requirement-runtime-state-discovery) in `packages/variant-config/src/runtimes.spec.ts`: a `state.yaml` with an unknown key is returned without that key and with a warning, and a non-YAML file is not returned, warns, and does not fail the search. Verify with `mise x -- bun test packages/variant-config/src/runtimes.spec.ts`: the new assertions fail.
- [ ] 1.3 Add the recovering reader next to `parseConfig` and use it from the operational reads in `packages/variant-config/src/local.ts`. Do not change `parseConfig`'s throw on a `variants.yaml` structural error. Verify with the commands of 1.1 and 1.2: both files pass.

## 2. Warnings reach the command

- [ ] 2.1 Add a failing CLI test for the scenario Operational warning reaches the user: `variant config --json` and `variant list` on a project whose `state.yaml` has an unknown key exit 0, stderr has one `warning:` line that names the file and the key, and stdout has no `warning:`. A second worktree whose `state.yaml` has an unknown key is still listed, with the same kind of warning. Verify with `mise x -- bun test packages/variant-cli/src/cli.spec.ts`: the new assertions fail.
- [ ] 2.2 Append operational warnings onto `config.warnings` from `loadConfig` and from discovery, and call `printWarnings` again after `execute`. Verify with the command of 2.1: the file passes.

## 3. Quiet socket lines

- [ ] 3.1 Change `packages/variant-cli/src/ipc-vscode.spec.ts` to the scenarios of [specs/variant-cli/logging | Vscode log stream](../../specs/variant-cli/logging/spec.md#requirement-vscode-log-stream): `--log-level=debug` does not print `[debug] cli end`, `[debug] ipc connected`, or `[debug] ipc write failed`; connect failure still prints one `[debug] ipc connect failed`; a listener that never answers still finishes within 1.8 seconds and prints no `write failed`. Verify with `mise x -- bun test packages/variant-cli/src/ipc-vscode.spec.ts`: the new assertions fail.
- [ ] 3.2 Remove the `connected`, `write failed`, and `end` emissions in `packages/variant-cli/src/ipc-vscode.ts`. Keep the one-second write limit, the dropped socket, and the wait before exit. Verify with the command of 3.1: the file passes.

## 4. Docs

- [ ] 4.1 In the logging paragraph of `README.md`, stop saying that connect success, write failure, and CLI end are debug lines. In `docs/guide/configuration.md`, say that a recoverable problem in `state.yaml`, `runtime.yaml`, or a legacy local file is the same kind of `warning:` as an unknown key in `variants.yaml`. Add a Changed bullet under `## Unreleased` in `CHANGELOG.md`. Verify with `mise x -- bun test scripts`.

## 5. Verification

- [ ] 5.1 Run `mise x -- openspec validate --all --strict --no-interactive` and `mise x -- task check:all`, then `mise x -- task bleed:cli`. Show in chat a `list` of a project whose `state.yaml` has an unknown key (exit 0, one `warning:` line) and a `--log-level=debug` command whose stderr contains none of `[debug] cli end`, `[debug] ipc connected`, or `[debug] ipc write failed`.
