## 1. Parse and validate the option

- [ ] 1.1 Add failing tests in `packages/variant-cli/src/chat-phase-flag.spec.ts` for `takeChatPhase`: `--chat-phase start` and `--chat-phase=start` are removed from the arguments before and after the command name, the last one wins, a missing, empty, flag-like (`--chat-phase --json`) or unknown value throws an error that names the eight phases. Verify they fail because the module does not exist.
- [ ] 1.2 Add `packages/variant-cli/src/chat-phase-flag.ts` with `takeChatPhase` and wire it in `cli.ts` beside `takeSlug`. Verify the tests from 1.1 pass.

## 2. Shared report

- [ ] 2.1 Move the body of `chatCommand` (chat id lookup, debug log line, `client.chatPhase`, no-chat warning, emoji info line) into `reportChatPhase(client, options)` in `packages/variant-cli/src/commands/chat.ts` and make the command call it. Verify `packages/variant-cli/src/commands/chat.spec.ts` still passes unchanged.

## 3. Report as early as the variant exists

- [ ] 3.1 Add failing tests in `packages/variant-api/src/operations/create.spec.ts`, `provision.spec.ts`, `up.spec.ts` and `watch.spec.ts` (or the shared spec they use) for `onWorktree`: it is called once with the slug and worktree path after the worktree exists and the runtime identity is recorded, before `mise install` and before provisioning or the watch start, for a new and for an existing worktree; for `main` it is called with the checkout. Verify they fail because the option is unknown.
- [ ] 3.2 Add `onWorktree` to the options types, `createVariant`, `provisionVariant` and `prepareVariant`, and pass it through the `args` of `commands.ts` the way `onStarted` is passed. Verify 3.1 passes and that the MCP tool schemas and the webview command forms did not change.
- [ ] 3.3 Add failing tests in `packages/variant-cli/src/commands/chat-phase-option.spec.ts` for every scenario of `variant-cli/global-options` in `openspec/changes/cli-chat-phase-arg/specs/variant-cli/global-options/spec.md`: create reports after the worktree exists and before `mise install`, option before and after the command, a command without a worktree step reports before it runs, a detached watch does not get the option, `--json` stays one document, a failing report does not fail the command and logs a `[warn]`, an unknown phase and a missing value fail before anything runs, `chat` ignores it. Verify they fail.
- [ ] 3.4 In `cli.ts` and `commands/lifecycle.ts` run the report: through `args.onWorktree` for `create`, `provision`, `up` and `watch`, else before `definition.execute`; print the line only in text format; catch, `logW` and continue on failure. Verify 3.3 passes.

## 4. maintree line

- [ ] 4.1 Add failing tests in `packages/variant-cli/src/output-text.spec.ts` for `variant-cli/variant-text` in `openspec/changes/cli-chat-phase-arg/specs/variant-cli/variant-text/spec.md`: `create`, `up` and `watch` text has `maintree:` aligned directly after `worktree:`, `status` and `list --verbose` do not, the `main` variant has none, `--json` has no field, and `watch` prints it in the start block. Verify they fail.
- [ ] 4.2 Add `maintree` to `TextOptions` and compute it with `primaryWorktree(process.cwd())` in `lifecycleCommand` for text output of those three commands; render it in the `create` layout and in `started()`. Verify 4.1 passes.

## 5. Help and completions

- [ ] 5.1 Add failing tests in `packages/variant-cli/src/help.spec.ts` and `packages/variant-cli/src/commands/completions-scripts.spec.ts` / `completions-shells.spec.ts`: the global flags section lists `--chat-phase <phase>` after `-s`, every script offers `--chat-phase` for `create`, `watch` and `status` and not for `chat`, and offers the eight phases after it. Verify they fail.
- [ ] 5.2 Add the row to `help.ts` and the option and its values to `completions.ts`. Verify 5.1 passes.

## 6. Documentation

- [ ] 6.1 Add the `--chat-phase` row to the global flags table of `README.md` and `docs/guide/cli.md`, add `maintree:` to the `create` output examples (`docs/guide/database.md`) and a paragraph where `variant create` and `variant watch` print their start block (`docs/guide/commands.md`), and add a bullet under `## Unreleased` in `CHANGELOG.md` for the option, the `maintree:` line, and the shell prefix. Extend `scripts/docs-site.spec.ts` for the row and its position, the options tables without the row, and the examples. Verify `mise x -- bun test scripts/docs-site.spec.ts` passes.

## 7. Skills and shell prefix

- [ ] 7.1 Extend `scripts/spec-skills.spec.ts` for `meta/spec-skills` in `openspec/changes/cli-chat-phase-arg/specs/meta/spec-skills/spec.md`: `vw-spec-start` has `--chat-phase=start` on its `variant -s $slug create` step and no numbered report step, the other three are unchanged, and the shell prefix form in `AGENTS.md`, `CONTRIBUTING.md` and the skills. Verify the new tests fail.
- [ ] 7.2 Edit `.agents/skills/vw-spec-start/SKILL.md`: one `create` step run as `cd {workspace}/{main} && eval "$(mise hook-env -s bash)"; set -x; variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start` with no discovery before it, remove the separate `start` report step, renumber, and say that the output names `worktree:` and `maintree:`. Replace the shell prefix in `AGENTS.md`, `CONTRIBUTING.md` and every skill that has the old one (`vw-spec-iterate`, `vw-spec-pipeline`, `vw-spec-wrapup`, `tdd`, `git-scripted-rebase`, `openspec-*` where present). Verify `mise x -- bun test scripts/spec-skills.spec.ts` passes.

## 8. Validation

- [ ] 8.1 Run `task check:full`, `mise x -- openspec validate --all --strict --no-interactive`, and `task bleed:cli`; paste a minimal `variant ... --chat-phase=...` run and its output from the bled binary into the chat.
