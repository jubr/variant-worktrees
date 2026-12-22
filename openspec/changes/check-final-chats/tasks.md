## 1. Settings: finalEmoji and emoji.final

- [ ] 1.1 Add failing specs in `packages/variant-config/src/options.spec.ts` and `packages/variant-config/src/spec-phase.spec.ts` for [specs/variant-config/cfg-settings | Phase emoji setting](../../specs/variant-config/cfg-settings/spec.md#requirement-phase-emoji-setting) and [specs/variant-config/cfg-settings | Phase final emoji setting](../../specs/variant-config/cfg-settings/spec.md#requirement-phase-final-emoji-setting): default `final` ✔️, override `emoji.final`, unknown `finished` still warns, default `finalEmoji` `update`, configured `ignore`, other values fail. Verify `mise x -- bun test src/options.spec.ts src/spec-phase.spec.ts` in `packages/variant-config` goes red, then green after the schema and the resolved table carry both settings.
- [ ] 1.2 Update `packages/variant-config/variants.example.yaml` and regenerate `packages/variant-config/variants.yaml.schema.json`. Verify `mise x -- bun test src/example.spec.ts src/schema-file.spec.ts` in `packages/variant-config`. Commit the task group: `feat(variant-config): add finalEmoji and emoji.final`.

## 2. Library: quiet other chats on wrapup-done

- [ ] 2.1 Add failing specs in `packages/variant-api/src/operations/chat-phase.spec.ts` for [specs/variant-api/chat-phase | wrapup-done quiets the other listed chats](../../specs/variant-api/chat-phase/spec.md#requirement-wrapup-done-quiets-the-other-listed-chats): earlier Cursor chat gets ✔️, Claude Code session gets ✔️, one chat stays 🎁, no-chat report quiets listed chats, `titleEmoji: ignore` edits nothing, `finalEmoji: ignore` still sets 🎁 and leaves earlier titles, `emoji.final` override, stored quiet title, failed quiet does not undo wrapup-done, other phases do not quiet, later wrapup-done chat becomes the present. Verify `mise x -- bun test src/operations/chat-phase.spec.ts` in `packages/variant-api` goes red, then green after `chatPhase` quiets as in `design.md`.
- [ ] 2.2 Keep `runtime.phase`, chat `phase` values, and record `phaseEmoji` unchanged by quieting. Verify the existing chat-phase specs still pass with `mise x -- bun test src/operations/chat-phase.spec.ts` in `packages/variant-api`. Commit the task group: `feat(variant-api): quiet earlier chats on wrapup-done`.

## 3. CLI and MCP

- [ ] 3.1 Add failing specs in `packages/variant-cli/src/commands/chat.spec.ts` for [specs/variant-cli/chat-phase | wrapup-done quiets the other listed chats on the socket](../../specs/variant-cli/chat-phase/spec.md#requirement-wrapup-done-quiets-the-other-listed-chats-on-the-socket) and [specs/variant-cli/chat-phase | The debug log shows each quieting request](../../specs/variant-cli/chat-phase/spec.md#requirement-the-debug-log-shows-each-quieting-request). Verify `mise x -- bun test src/commands/chat.spec.ts` in `packages/variant-cli` goes red, then green.
- [ ] 3.2 Add failing specs in `packages/variant-mcp/src/mcp.spec.ts` for [specs/variant-mcp/chat-phase | wrapup-done quiets the other listed chats](../../specs/variant-mcp/chat-phase/spec.md#requirement-wrapup-done-quiets-the-other-listed-chats). Verify `mise x -- bun test src/mcp.spec.ts` in `packages/variant-mcp` goes red, then green. Commit the task group: `feat(variant-cli): send quiet emoji for earlier wrapup chats`.

## 4. Docs

- [ ] 4.1 Update `docs/guide/cli.md` so the `wrapup-done` emoji cell of the phase table is `🎁 ✔️`, and say that `wrapup-done` puts the quiet mark on the other chats listed in `state.yaml`. Update `README.md` and `docs/guide/configuration.md` the same way, with headings for `variant.phase.finalEmoji` and the `emoji.final` override. Add a `CHANGELOG.md` entry under `Unreleased`. Verify [specs/docs/site | CLI chat table shows the quiet mark](../../specs/docs/site/spec.md#requirement-cli-chat-table-shows-the-quiet-mark) against the built CLI page, or the docs test that reads that table.

## 5. Verify

- [ ] 5.1 `mise x -- task check:all` passes
- [ ] 5.2 `mise x -- openspec validate check-final-chats --strict --no-interactive` passes
- [ ] 5.3 Change affecting the `variant` command: `mise x -- task bleed:cli`, then a minimal `variant chat phase wrapup-done` in chat with command and output
