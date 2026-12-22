## Why

A variant often has several Cursor chats and Claude Code sessions. After `vw-spec-wrapup` finishes, the wrap-up chat keeps 🎁, and every earlier chat of that variant still shows its last phase emoji (▶️ ⏯️ 🔨 🧪 🚦 🟢 📦). The chat list stays loud after the work is done. Those earlier chats should show the quiet mark ✔️, the same look as a finished earlier chat of a wrapped-up variant. People who want the earlier titles left alone need a switch, and people who want another quiet mark need an override.

## What Changes

- When `wrapup-done` is recorded, the chat that reported it still gets 🎁. Every other chat listed in `runtime.chats.cursor` and `runtime.chats.claudeCode` of that variant's `.cache/variant/state.yaml` gets the quiet mark on its title. The default quiet mark is ✔️.
- `variant.phase.finalEmoji` is `update` or `ignore` and defaults to `update`. `ignore` leaves the earlier chats' titles alone; the reporting chat still gets 🎁 when `titleEmoji` is `update`.
- `variant.phase.emoji.final` is one emoji and defaults to ✔️. It replaces the quiet mark. `final` is not a spec phase.
- ✔️ is not a ninth spec phase. The eight phases, their order, and the tree and app icons stay as they are. The Variant Worktrees view still shows 🎁 for `wrapup-done`.
- `variant.phase.titleEmoji: ignore` still leaves every title alone, including the quiet mark and 🎁.
- A failed or missing editor still records the phase and does not fail the call.
- The CLI page phase table appends ✔️ on the right-hand done column of the `wrapup-done` row. The README emoji list and the configuration guide name the quiet mark and the two settings.
- `setChatEmoji` with the default quiet mark ✔️ does not record a phase: ✔️ is not a phase emoji.

Non-goals:

- No new phase.
- No quieting before `wrapup-done`.
- No scan of chats that are not listed in `state.yaml`.
- No change to harvest: a title that already starts with an emoji is still skipped.
- Implode still removes the worktree and the state file; chats keep the titles they have.

## Capabilities

### New Capabilities

### Modified Capabilities

- `variant-config/cfg-settings`: `variant.phase.emoji` accepts `final`, and `variant.phase.finalEmoji` gates quieting.
- `variant-api/chat-phase`: recording `wrapup-done` puts the quiet mark on every other listed chat of the variant, unless `finalEmoji` is `ignore`.
- `variant-cli/chat-phase`: `variant chat phase wrapup-done` sends those quiet requests on the editor socket and logs them at debug.
- `variant-mcp/chat-phase`: `variant_chat_phase` with `wrapup-done` quiets the other listed chats the same way.
- `docs/site`: the CLI page phase table shows ✔️ in the `wrapup-done` done column.

## Impact

- `packages/variant-config`: schema, resolved phase settings, JSON schema, and `variants.example.yaml`.
- `packages/variant-api`: `chatPhase` asks the editor hook for the quiet mark on the other chats after `wrapup-done`.
- `packages/variant-cli`: the existing `setEmoji` hook already sends `setChatEmoji`; debug lines cover each extra request.
- `packages/variant-mcp`: the tool already calls `chatPhase`.
- `README.md`, `docs/guide/cli.md`, `docs/guide/configuration.md`, `CHANGELOG.md`.
- `packages/variant-vscode`: no harvest or tree change; the default quiet mark ✔️ is not a phase emoji, so a socket `setChatEmoji` with ✔️ records nothing.
