## 1. Shared editor request

- [ ] 1.1 Move the `setChatEmoji` client (five-second timeout, debug log of the exchange, no retry) from `packages/variant-cli/src/ipc-vscode.ts` into `variant-ipc`, and point `variant chat phase` at it. Verify `packages/variant-cli/src/commands/chat.spec.ts` still passes and `variant --help` does not gain a `chatPhase` command.

## 2. variant_chat_phase

- [ ] 2.1 Add failing tests in `packages/variant-mcp/src/mcp.spec.ts` for `variant_chat_phase`: the tools list has the tool description and the `slug`, `phase`, `chatId`, and `title` descriptions from `openspec/changes/mcp-variant-chat/specs/variant-mcp/chat-phase/spec.md`, with `phase` and `chatId` required; an unknown argument, a missing `chatId`, `""`, `"   "`, and `phase` `finished` fail and leave state unchanged; `CURSOR_CONVERSATION_ID` on the server and a chat id in request metadata do not fill a missing `chatId` and do not override `chatId` `c9`; a variant whose last chat is `c2` is unchanged when `chatId` is omitted; `slug` `demo`, `phase` `iterate`, `chatId` `c1` records that phase and chat and the editor socket receives `setChatEmoji` for `c1` with the `iterate` emoji; no editor still returns JSON that is not a tool error; `title` `My chat` is stored; an omitted `slug` records the worktree's variant. Verify the new tests fail because the tool is not registered.

- [ ] 2.2 Register `variant_chat_phase` in `packages/variant-mcp/src/server.ts` beside the `commands[]` loop, as a strict object in the order `slug`, `phase`, `chatId`, `title`, using the shared editor request and not reading `CURSOR_CONVERSATION_ID` or request metadata. Verify the tests from 2.1 pass.

## 3. Documentation

- [ ] 3.1 Add a *Chat* section after *Lifecycle commands* in `docs/vscode/mcp.md` with `variant_chat_phase` linking to `variant chat` on the CLI page, a parameter table `slug`, `phase`, `chatId`, `title` (`phase` and `chatId` mandatory), and a `chatId` cell that tells the caller to pass the unchanged output of `printenv CURSOR_CONVERSATION_ID` and says the tool call does not include the chat id. Add the tool to the README MCP tool list. Add `## Unreleased` to `CHANGELOG.md` with one bullet for the tool. Extend `scripts/docs-site.spec.ts` for the new heading, the CLI link, the row order, the mandatory marks, and the `chatId` wording. Verify `mise x -- bun test scripts/docs-site.spec.ts` passes.

## 4. Spec skill phase lines

- [ ] 4.1 Write each phase report in the four `vw-spec-*` skills as `variant -s $slug chat phase <phase>` followed by `fire-n-forget, no chat output`. Leave the chat-id instruction out of the skills. Verify `mise x -- bun test scripts/spec-skills.spec.ts` passes.

## 5. Validation

- [ ] 5.1 Verify `mise x -- openspec validate --all --strict --no-interactive` passes, and `mise x -- bun test` in `packages/variant-mcp` and `packages/variant-ipc` passes.
