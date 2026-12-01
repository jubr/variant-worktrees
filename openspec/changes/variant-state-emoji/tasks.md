## 1. The phase table and the phase schema (`variant-config`)

- [ ] 1.1 Red then green in `packages/variant-config/src/spec-phase.spec.ts`: the ordered list of the eight phases, `rank`, `highest(a, b)` (an absent value is the lowest) and the emoji lookup return the table of `variant-api/chat-phase`. Add `src/spec-phase.ts` and export it. Verify the spec passes.
- [ ] 1.2 Red then green in `packages/variant-config/src/local.spec.ts`: `phase` and `chats.cursor[]` round-trip through `writeRuntime` and `readRuntime`, an unknown `phase` fails validation, the order of chats is kept, and `clearRuntime` keeps both while it drops `mode`, `log` and `watches`. Add the keys to `RuntimeSchema`, `StateFileSchema`, `runtimeFromState` and `stateFromRuntime`. Verify the spec passes.
- [ ] 1.3 Regenerate `variants.local.yaml.schema.json` and verify `schema-file.spec.ts` passes.
- [ ] 1.4 Task-group commit (`feat(variant-config): ...`) with the code and tests of 1.1 to 1.3.

## 2. Recording a phase (`variant-api`)

- [ ] 2.1 Red then green in `packages/variant-api/src/chat-phase.spec.ts` through `createVariantClient().chatPhase`: first phase, a lower phase keeps `runtime.phase`, MRU order with one entry per chat, no chat id (falls back to `runtime.chats.cursor[0]`, and with no chats only `runtime.phase` changes), an unknown phase and a slug without worktree fail and write nothing, an identical repeat leaves the modification time of `state.yaml` unchanged. Implement `src/operations/chat-phase.ts` and the client method. Verify the spec passes.
- [ ] 2.2 Red then green in the same spec: the `setEmoji` hook is called once with the chat id and emoji only when `runtime.phase` changed and a chat id exists, its `title` is stored, a rejecting hook leaves the phase recorded and reports `failed` with the reason, and a caller `title` is stored when the hook gives none. Verify the spec passes.
- [ ] 2.3 Red then green: `down` and `watch` keep `phase` and `chats` (`runtime-phase.spec.ts`), records from `list` and `status` carry `phase` and `phaseEmoji` (absent without a phase), `status` and verbose `list` carry `runtime.chats`, and `subscribe` delivers a set when a phase is recorded (`subscribe.spec.ts`). Add the fields to `VariantRecord`, `RuntimeStatus` and the record builder. Verify the specs pass.
- [ ] 2.4 Task-group commit (`feat(variant-api): ...`) with the code and tests of 2.1 to 2.3.

## 3. The command (`variant-cli`)

- [ ] 3.1 Red then green in `packages/variant-cli/src/commands/chat.spec.ts`: `variant chat phase <phase>` records the phase from a worktree and with `-s`, an unknown or missing phase exits 1 naming the eight phases, the chat id is `--chat-id`, else `CURSOR_CONVERSATION_ID` (an empty value is unset), else the first chat of the variant, no chat at all records the phase and warns, `--title` is stored. Implement `src/commands/chat.ts`, register it in `commands/index.ts` (`CLI_ONLY_COMMANDS`) and the help. Verify the spec passes.
- [ ] 3.2 Red then green in the same spec against a real `variant-ipc` listener: a raised phase sends `setChatEmoji` with the chat id and emoji and stores the title of the answer, a phase that is not raised sends nothing, no socket and a request that errors or times out leave exit code 0 with the emoji reported as not set. Implement the `setEmoji` hook beside `ipc-vscode.ts`. Verify the spec passes.
- [ ] 3.3 Red then green: text, `--json` and `--yaml` output of `chat phase` (`output-text.spec.ts`, `output-formats.spec.ts`), and completions for `chat`, `phase` and the phases (`completions.spec.ts`, `completions-scripts.spec.ts`). Verify the specs pass.
- [ ] 3.4 Task-group commit (`feat(variant-cli): ...`) with the code and tests of 3.1 to 3.3.

## 4. The renamer (`chat-renamer-api`, `chat-renamer-vscode`)

- [ ] 4.1 Red then green in `packages/chat-renamer-api/src/chat-emoji.spec.ts`: `withLeadingEmoji` prepends, replaces a leading emoji with and without a space, handles skin tone, ZWJ and flag sequences, returns an unchanged title for the same emoji, and refuses a non-emoji argument and an empty title. Implement `src/chat-emoji.ts` and export it. Verify the spec passes.
- [ ] 4.2 Red then green in `chat-title-numbering.spec.ts`: `titleBase`, `hasSameBase` and `numberedTitle` ignore a leading emoji. Verify the spec passes and `chat-existing-plan.spec.ts` still passes.
- [ ] 4.3 Red then green in `packages/chat-renamer-api/src/cursor/cursor-chat-rename.spec.ts`: `setChatEmoji` writes the title only when it changes, resolves with the title, and fails for an empty id, a build without the catalog, a chat not listed and a chat without a title. Verify the spec passes.
- [ ] 4.4 Red then green in `packages/chat-renamer-vscode/src/register.spec.ts` and `commands.ts`: add `setChatEmoji` to `ChatRenamerNames`, register `<prefix>.setChatEmoji` in every instance, return `false` with a warning when `enable` is off, log one `info` or `error` line. Verify the specs and the manifest spec of both extensions pass.
- [ ] 4.5 Task-group commit (`feat(chat-renamer): ...`) with the code and tests of 4.1 to 4.4.

## 5. The editor request (`variant-vscode`)

- [ ] 5.1 Red then green in `packages/variant-vscode/src/ipc.spec.ts`: `setChatEmoji` runs the embedded command and answers `{title}`, a missing argument and a switched-off renamer answer an error message, and no lifecycle operation runs. Add the handler in `ipc.ts` and extend `src/test/mock-vscode.ts` where needed. Verify the spec passes.
- [ ] 5.2 Task-group commit (`feat(variant-vscode): ...`) with 5.1.

## 6. The views

- [ ] 6.1 Red then green in `packages/variant-vscode/src/variants-tree.spec.ts`: the label is `<emoji> <slug>` with the `dbOnly` suffix after the slug, no emoji means the slug alone, the tooltip names the spec phase, sorting and `main`-first use the slug. Verify the spec passes.
- [ ] 6.2 Red then green in `packages/variant-ui/src/VariantList.spec.tsx` and `App.spec.tsx`: the row text begins with the emoji and a space, the emoji's tooltip names the phase, the accessible name of the row is the slug, and a new set updates the emoji. Add `phase` and `phaseEmoji` to `Variant`, render them in `VariantRow`, style them in `styles.css`. Verify `variant-ui` tests and the `describeTransportContract` suite pass, and the HTTP API (`variant-server` `api.spec.ts`) passes the fields through.
- [ ] 6.3 Task-group commit (`feat(variant-vscode): ...` and `feat(variant-ui): ...`, one per package) with the code and tests of 6.1 and 6.2.

## 7. The skills

- [ ] 7.1 Red then green in `scripts/spec-skills.spec.ts`: each of the four `.agents/skills/vw-spec-*/SKILL.md` names `variant chat phase` with its phase and done phase as numbered steps, says to continue when the command fails, `wrapup-done` precedes `variant implode`, and `iterate-done` follows the step that runs `task check:full`. Verify it fails first.
- [ ] 7.2 Edit the four skills (start after `variant create` and after the commit, iterate around `task check:full`, pipeline around the checks, wrapup before `variant implode`) and verify `bun test scripts` passes.
- [ ] 7.3 Task-group commit (`docs(skills): ...`) with 7.1 and 7.2.

## 8. Documentation and gates

- [ ] 8.1 `README.md` and `docs/`: `variant chat phase` in the README CLI section, as ``### `variant chat phase` `` in `docs/guide/cli.md` (section `cli`) with the link lists, the phase table with emoji, `CURSOR_CONVERSATION_ID` and the socket behavior, the Variant Worktrees view and app, and `setChatEmoji` in the docs of Chat Renamer and Variant Worktrees. Verify `task docs:sentences` and the docs build pass.
- [ ] 8.2 `CHANGELOG.md`, `packages/variant-vscode/CHANGELOG.md` and `packages/chat-renamer-vscode/CHANGELOG.md` under `Unreleased`, and the package READMEs that list commands. Verify the changelog and readme specs pass.
- [ ] 8.3 `task bleed:cli`, then in chat run `variant chat phase start-done --chat-id <id> --json` in a scratch worktree and show the command with its output proving the bled binary records the phase.
- [ ] 8.4 `openspec validate --all --strict --no-interactive` and `task check:full` pass.
- [ ] 8.5 Task-group commit (`docs: ...`) with 8.1 and 8.2.
