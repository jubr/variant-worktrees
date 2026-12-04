## 1. The phase table and the phase schema (`variant-config`)

- [x] 1.1 Red then green in `packages/variant-config/src/spec-phase.spec.ts`: the ordered list of the eight phases, `rank`, `highest(a, b)` (an absent value is the lowest) and the emoji lookup return the table of `variant-api/chat-phase`. Add `src/spec-phase.ts` and export it. Verify the spec passes.
- [x] 1.2 Red then green in `packages/variant-config/src/local.spec.ts`: `phase` and `chats.cursor[]` round-trip through `writeRuntime` and `readRuntime`, an unknown `phase` fails validation, the order of chats is kept, and `clearRuntime` keeps both while it drops `mode`, `log` and `watches`. Add the keys to `RuntimeSchema`, `StateFileSchema`, `runtimeFromState` and `stateFromRuntime`. Verify the spec passes.
- [x] 1.3 Regenerate `variants.local.yaml.schema.json` and verify `schema-file.spec.ts` passes.
- [x] 1.4 Task-group commit (`feat(variant-config): ...`) with the code and tests of 1.1 to 1.3.

## 2. Recording a phase (`variant-api`)

- [x] 2.1 Red then green in `packages/variant-api/src/chat-phase.spec.ts` through `createVariantClient().chatPhase`: first phase, a lower phase keeps `runtime.phase`, MRU order with one entry per chat, no chat id (falls back to `runtime.chats.cursor[0]`, and with no chats only `runtime.phase` changes), an unknown phase and a slug without worktree fail and write nothing, an identical repeat leaves the modification time of `state.yaml` unchanged. Implement `src/operations/chat-phase.ts` and the client method. Verify the spec passes.
- [x] 2.2 Red then green in the same spec: the `setEmoji` hook is called once with the chat id and emoji only when `runtime.phase` changed and a chat id exists, its `title` is stored, a rejecting hook leaves the phase recorded and reports `failed` with the reason, and a caller `title` is stored when the hook gives none. Verify the spec passes.
- [x] 2.3 Red then green: `down` and `watch` keep `phase` and `chats` (`runtime-phase.spec.ts`), records from `list` and `status` carry `phase` and `phaseEmoji` (absent without a phase), `status` and verbose `list` carry `runtime.chats`, and `subscribe` delivers a set when a phase is recorded (`subscribe.spec.ts`). Add the fields to `VariantRecord`, `RuntimeStatus` and the record builder. Verify the specs pass.
- [x] 2.4 Task-group commit (`feat(variant-api): ...`) with the code and tests of 2.1 to 2.3.

## 3. The command (`variant-cli`)

- [x] 3.1 Red then green in `packages/variant-cli/src/commands/chat.spec.ts`: `variant chat phase <phase>` records the phase from a worktree and with `-s`, an unknown or missing phase exits 1 naming the eight phases, the chat id is `--chat-id`, else `CURSOR_CONVERSATION_ID` (an empty value is unset), else the first chat of the variant, no chat at all records the phase and warns, `--title` is stored. Implement `src/commands/chat.ts`, register it in `commands/index.ts` (`CLI_ONLY_COMMANDS`) and the help. Verify the spec passes.
- [x] 3.2 Red then green in the same spec against a real `variant-ipc` listener: a raised phase sends `setChatEmoji` with the chat id and emoji and stores the title of the answer, a phase that is not raised sends nothing, no socket and a request that errors or times out leave exit code 0 with the emoji reported as not set. Implement the `setEmoji` hook beside `ipc-vscode.ts`. Verify the spec passes.
- [x] 3.3 Red then green: text, `--json` and `--yaml` output of `chat phase` (`output-text.spec.ts`, `output-formats.spec.ts`), and completions for `chat`, `phase` and the phases (`completions.spec.ts`, `completions-scripts.spec.ts`). Verify the specs pass.
- [x] 3.4 Task-group commit (`feat(variant-cli): ...`) with the code and tests of 3.1 to 3.3.

## 4. The renamer (`chat-renamer-api`, `chat-renamer-vscode`)

- [x] 4.1 Red then green in `packages/chat-renamer-api/src/chat-emoji.spec.ts`: `withLeadingEmoji` prepends, replaces a leading emoji with and without a space, handles skin tone, ZWJ and flag sequences, returns an unchanged title for the same emoji, and refuses a non-emoji argument and an empty title. Implement `src/chat-emoji.ts` and export it. Verify the spec passes.
- [x] 4.2 Red then green in `chat-title-numbering.spec.ts`: `titleBase`, `hasSameBase` and `numberedTitle` ignore a leading emoji. Verify the spec passes and `chat-existing-plan.spec.ts` still passes.
- [x] 4.3 Red then green in `packages/chat-renamer-api/src/cursor/cursor-chat-rename.spec.ts`: `setChatEmoji` writes the title only when it changes, resolves with the title, and fails for an empty id, a build without the catalog, a chat not listed and a chat without a title. Verify the spec passes.
- [x] 4.4 Red then green in `packages/chat-renamer-vscode/src/register.spec.ts` and `commands.ts`: add `setChatEmoji` to `ChatRenamerNames`, register `<prefix>.setChatEmoji` in every instance, return `false` with a warning when `enable` is off, log one `info` or `error` line. Verify the specs and the manifest spec of both extensions pass.
- [x] 4.5 Task-group commit (`feat(chat-renamer): ...`) with the code and tests of 4.1 to 4.4.

## 5. The editor request (`variant-vscode`)

- [x] 5.1 Red then green in `packages/variant-vscode/src/ipc.spec.ts`: `setChatEmoji` runs the embedded command and answers `{title}`, a missing argument and a switched-off renamer answer an error message, and no lifecycle operation runs. Add the handler in `ipc.ts` and extend `src/test/mock-vscode.ts` where needed. Verify the spec passes.
- [x] 5.2 Task-group commit (`feat(variant-vscode): ...`) with 5.1.

## 6. The views

- [x] 6.1 Red then green in `packages/variant-vscode/src/variants-tree.spec.ts`: the label is `<emoji> <slug>` with the `dbOnly` suffix after the slug, no emoji means the slug alone, the tooltip names the spec phase, sorting and `main`-first use the slug. Verify the spec passes.
- [x] 6.2 Red then green in `packages/variant-ui/src/VariantList.spec.tsx` and `App.spec.tsx`: the row text begins with the emoji and a space, the emoji's tooltip names the phase, the accessible name of the row is the slug, and a new set updates the emoji. Add `phase` and `phaseEmoji` to `Variant`, render them in `VariantRow`, style them in `styles.css`. Verify `variant-ui` tests and the `describeTransportContract` suite pass, and the HTTP API (`variant-server` `api.spec.ts`) passes the fields through.
- [x] 6.3 Task-group commit (`feat(variant-vscode): ...` and `feat(variant-ui): ...`, one per package) with the code and tests of 6.1 and 6.2.

## 7. The skills

- [x] 7.1 Red then green in `scripts/spec-skills.spec.ts`: each of the four `.agents/skills/vw-spec-*/SKILL.md` names `variant chat phase` with its phase and done phase as numbered steps, says to continue when the command fails, `wrapup-done` precedes `variant implode`, and `iterate-done` follows the step that runs `task check:full`. Verify it fails first.
- [x] 7.2 Edit the four skills (start after `variant create` and after the commit, iterate around `task check:full`, pipeline around the checks, wrapup before `variant implode`) and verify `bun test scripts` passes.
- [x] 7.3 Task-group commit (`docs(skills): ...`) with 7.1 and 7.2.

## 8. Documentation and gates

- [x] 8.1 `README.md` and `docs/`: `variant chat phase` in the README CLI section, as ``### `variant chat phase` `` in `docs/guide/cli.md` (section `cli`) with the link lists, the phase table with emoji, `CURSOR_CONVERSATION_ID` and the socket behavior, the Variant Worktrees view and app, and `setChatEmoji` in the docs of Chat Renamer and Variant Worktrees. Verify `task docs:sentences` and the docs build pass.
- [x] 8.2 `CHANGELOG.md`, `packages/variant-vscode/CHANGELOG.md` and `packages/chat-renamer-vscode/CHANGELOG.md` under `Unreleased`, and the package READMEs that list commands. Verify the changelog and readme specs pass.
- [x] 8.3 `task bleed:cli`, then in chat run `variant chat phase start-done --chat-id <id> --json` in a scratch worktree and show the command with its output proving the bled binary records the phase.
- [x] 8.4 `openspec validate --all --strict --no-interactive` and `task check:full` pass.
- [x] 8.5 Task-group commit (`docs: ...`) with 8.1 and 8.2.

## 9. The override setting `variant.phase.emoji`

- [x] 9.1 Red then green in `packages/variant-config/src/options.spec.ts` and `spec-phase.spec.ts`: `variant.phase.emoji` accepts a partial map of phases to one emoji (flag, skin tone and ZWJ sequence included), warns about an unknown phase and ignores it, `variant.phase` warns about any other key, rejects a value that is empty, plain text, a digit or several emoji, and the resolved config carries the complete table with the defaults for the phases not named. Add the key to `VariantRuntimeSchema` and `ResolvedVariant`, a resolver beside the table in `spec-phase.ts`, and regenerate `variants.yaml.schema.json`. Verify the specs and `schema-file.spec.ts` pass.
- [x] 9.2 Red then green in `packages/variant-api/src/operations/chat-phase.spec.ts` and `list` specs: the record `phaseEmoji`, the `chatPhase` result and the emoji given to the `setEmoji` hook come from `config.variant.phase.emoji`, and a phase that is not overridden keeps its default. Replace the default-table lookups in `records.ts` and `chat-phase.ts`. Verify the specs pass.
- [x] 9.3 `variants.example.yaml`, `docs/guide/configuration.md` (headings `### \`variant.phase\`` and `### \`variant.phase.emoji\``), the phase table in `docs/guide/cli.md`, `CHANGELOG.md` and `packages/variant-vscode/CHANGELOG.md` under `Unreleased`. Verify `task docs:sentences`, the docs-examples spec and the changelog specs pass.
- [x] 9.4 Task-group commits (`feat(variant-config): ...`, `feat(variant-api): ...`, `docs: ...`) with the code and tests of 9.1 to 9.3.

## 10. The log of `variant chat phase`

- [x] 10.1 Red then green in `packages/variant-cli/src/commands/chat.spec.ts`: at `--log-level=debug` stderr names the chat id with its source (`--chat-id`, `CURSOR_CONVERSATION_ID`, the last chat of the variant), shows `ipc send:` and `ipc recv:` with the JSON of the `setChatEmoji` exchange, shows `ipc recv failed:` with the reason, shows no `ipc send:` when nothing is sent, and shows none of it at the default level. Log the source in `commands/chat.ts` and in `chat-phase.ts` of `variant-api` for the fallback, and the exchange in `requestChatEmoji`. Verify the specs pass.
- [x] 10.2 Task-group commits (`feat(variant-cli): ...`, `feat(variant-api): ...`) with the code and tests of 10.1.

## 11. The display settings (`variant-config`, `variant-api`)

- [x] 11.1 Red then green in `packages/variant-config/src/options.spec.ts`: `variant.phase.treeEmoji` (`show` default, `hide`) and `variant.phase.titleEmoji` (`update` default, `ignore`) resolve, other values fail, `variants.example.yaml` and `variants.yaml.schema.json` describe them. Verify the specs pass.
- [x] 11.2 Red then green in `packages/variant-api/src/operations/chat-phase.spec.ts`: `hide` leaves `phase` and drops `phaseEmoji` from records, `ignore` does not call the hook and reports `skipped` while the phase and chat are recorded. Verify the specs pass.
- [x] 11.3 Red then green in the same spec: `backfill` keeps the position of a listed chat, appends a new one, calls the hook with the emoji of the chat's own phase also when `runtime.phase` did not change, and never removes state. Add the option to `ChatPhaseOptions`. Verify the specs pass.
- [x] 11.4 Task-group commits (`feat(variant-config): ...`, `feat(variant-api): ...`).

## 12. Reading the prompts (`chat-renamer-api`)

- [x] 12.1 Red then green in `packages/chat-renamer-api/src/cursor/chat-prompts.spec.ts`: `readUserPrompts` reads the user bubbles of the store in order (fake sqlite runner), falls back to the transcripts files, returns an empty list for an unknown chat or an unreadable source, and names its source. Add `src/cursor/chat-prompts.ts` and export it. Verify the spec passes.
- [x] 12.2 Task-group commit (`feat(chat-renamer-api): ...`).

## 13. The harvest (`chat-renamer-vscode`, `variant-vscode`)

- [x] 13.1 Red then green in `packages/chat-renamer-vscode/src/trigger.spec.ts` and `register.spec.ts`: `onTitleEvent` is called for every title event of the owning instance, not by an idle one, and a failing callback is logged only. Verify the specs pass.
- [x] 13.2 Red then green in `packages/variant-vscode/src/cursor/chat-phase-harvest.spec.ts`: the phase of a prompt list (slash commands only, highest wins, `archive` is `wrapup`), and the harvest decision: skip emoji titles, skip without an active variant of that name (trailing digits ignored), skip without a spec skill, once per chat, nothing when `titleEmoji` is `ignore`, and one `chatPhase` call with `backfill` and the editor hook otherwise. Add `src/cursor/chat-phase-harvest.ts`. Verify the spec passes.
- [x] 13.3 Red then green in `packages/variant-vscode/src/ipc.spec.ts` and `extension.spec.ts`: `setChatEmoji` answers an error when `titleEmoji` is `ignore`, and the extension passes the harvest as `onTitleEvent`. Verify the specs pass.
- [x] 13.4 Task-group commits (`feat(chat-renamer-vscode): ...`, `feat(variant-vscode): ...`).

## 14. Documentation and gates of the harvest

- [x] 14.1 `docs/guide/configuration.md` (`variant.phase.treeEmoji`, `variant.phase.titleEmoji`), the harvest in `docs/vscode/extension.md` and `docs/chat-renamer/index.md`, both changelogs under `Unreleased`. Verify `task docs:sentences` and the scripts tests pass.
- [x] 14.2 `openspec validate --all --strict --no-interactive` and `task check:full` pass; `task bleed:all`.
- [x] 14.3 Task-group commit (`docs: ...`).

## 15. Recording on `setChatEmoji` and `[phase]` logs

- [x] 15.1 Red then green in `packages/variant-config/src/spec-phase.spec.ts`: `specPhaseOfEmoji(emoji, table)` finds the phase of an emoji in a table, and none for an emoji no phase uses. Verify the spec passes.
- [x] 15.2 Red then green in `packages/variant-vscode/src/cursor/chat-phase-harvest.spec.ts`: the harvest logs under `[phase]`, writes the `harvested` and `chatBackfill` debug lines, and a recorder for `setChatEmoji` upserts the chat with the phase of the emoji and no hook. Verify the spec passes.
- [x] 15.3 Red then green in `packages/variant-vscode/src/ipc.spec.ts` and `extension.spec.ts`: the `setChatEmoji` request records the chat after the rename, a failing recording leaves the response alone, and the extension passes the recorder. Verify the specs pass.
- [x] 15.4 Docs, changelog, `openspec validate --all --strict --no-interactive`, `task check:full`, `task bleed:all`; task-group commits.

## 16. Harvest the existing-chats window

- [x] 16.1 Red then green in `packages/chat-renamer-vscode/src/trigger.spec.ts`: `onExistingChats` gets the re-listed chats and the window at startup and on a setting change, not when the setting is 0, and a failure is logged only. Verify the specs pass.
- [x] 16.2 Red then green in `packages/variant-vscode/src/cursor/chat-phase-harvest.spec.ts`: the window harvest applies the cutoff after the variant is found, harvests again for a wider window, reads a chat once, and logs `[phase] window`. Verify the spec passes.
- [x] 16.3 Red then green in `packages/variant-vscode/src/extension.spec.ts`: the extension passes the window harvest as `onExistingChats`. Verify the spec passes.
- [x] 16.4 Docs, changelog, `openspec validate --all --strict --no-interactive`, `task check:full`; task-group commits.
