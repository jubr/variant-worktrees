## Context

See [proposal.md](proposal.md) for why. `chatPhase` in `variant-api` records `runtime.phase` and the reporting chat, then calls the caller-supplied `setEmoji` hook once for that chat when the report landed. The CLI and the MCP tool pass a hook that sends `setChatEmoji` on the editor socket. `runtime.chats.cursor` and `runtime.chats.claudeCode` in `.cache/variant/state.yaml` are the lists of chats that reported. `vw-spec-wrapup` reports `wrapup-done` before implode, while that file still exists. The socket records a chat only when the emoji is a phase emoji, so the default quiet mark ✔️ does not write state. Harvest skips a title that already starts with an emoji. `variant.phase.titleEmoji` already gates every title edit. `variant.phase.emoji` already overrides the eight phase emoji.

## Goals / Non-Goals

**Goals:**

- One place, `chatPhase`, decides which chats get the quiet mark after `wrapup-done`.
- The reporting chat keeps 🎁. Every other listed chat gets the quiet mark, default ✔️.
- `variant.phase.finalEmoji: ignore` opts out of quieting. `variant.phase.emoji.final` overrides the mark.
- CLI, MCP, and `--chat-phase=wrapup-done` all quiet through that same call.

**Non-Goals:**

- A ninth phase, or treating `final` as a spec phase.
- Quieting chats that never reported and are absent from `state.yaml`.
- Changing tree or app icons.

## Decisions

### 1. `chatPhase` quiets after a `wrapup-done` report

The library already knows both chat lists and already owns the hook. After the reporting chat is marked, `chatPhase` walks `runtime.chats.cursor` and `runtime.chats.claudeCode` and calls the hook with the quiet mark for every id that is not the reporting chat. The CLI hook already sends whatever emoji it is given, so the CLI and MCP need no second socket path.

Alternative: a new command `variant chat quiet`. The wrap-up skill would have to call it, and a missed call would leave loud titles. Rejected: `wrapup-done` is the moment the skill already reports.

Alternative: the extension watches `runtime.phase` and quiets. The CLI would then depend on the extension being the writer of titles it already asks for. Rejected.

### 2. The quiet mark is a title mark, not a phase

The eight phases stay the contract of skills, records, and the tree. `final` is not added to `SPEC_PHASES`. Records keep `phaseEmoji` 🎁 for `wrapup-done`. A chat's stored `phase` stays the highest phase that chat reported. `setChatEmoji` with the default ✔️ titles the chat and records nothing, because ✔️ is not in the phase table. `specPhaseOfEmoji` still walks only the eight phases, so a quiet mark that equals no phase emoji is not harvested as a phase.

Alternative: store a synthetic phase `quiet`. That would change the state schema and every reader of `phase`. Rejected.

### 3. The reporting chat is the present

The chat of the `wrapup-done` report is the final chat and keeps 🎁, even when it is not the first entry before the call (`chatPhase` moves it to the front). Every other listed chat, in both editor lists, gets the quiet mark. When no chat id is given, the existing fallback still names the present, which keeps 🎁, and the other listed chats get the quiet mark.

A later `wrapup-done` from another chat makes that chat the present and quiets the previous one. Repeating `wrapup-done` is safe: the quiet mark on a title that already starts with it is a no-op rename.

### 4. Failures stay best-effort

The same five-second socket limit and the same `titleEmoji: ignore` gate apply. A failed quiet does not undo `wrapup-done` or the 🎁. The existing result still reports the emoji outcome of the reporting chat. Quieting outcomes stay in the debug log of each `setChatEmoji`.

### 5. Docs put ✔️ in the wrapup-done done cell

The CLI table already pairs started phases on the left with done phases on the right. ✔️ is appended in the emoji cell of `wrapup-done` on that right-hand done column: `🎁 ✔️`. The README emoji list and the configuration guide say that `wrapup-done` quiets the other listed chats with the quiet mark, and they name `finalEmoji` and `emoji.final`.

### 6. Two settings, next to the existing phase settings

`variant.phase.finalEmoji` is `update` or `ignore`, default `update`, the same shape as `titleEmoji`. `ignore` skips only the quiet mark of the other listed chats. The reporting chat still gets 🎁 when `titleEmoji` is `update`. `titleEmoji: ignore` still skips every title edit, including 🎁 and the quiet mark.

`variant.phase.emoji.final` is one emoji, default ✔️. It lives on the emoji map so an override of the quiet mark sits with the other emoji overrides. The resolved table always carries `final`. `final` is not a spec phase: unknown keys such as `finished` still warn, and the eight phase keys stay the phase table.

Alternative: a top-level `variant.phase.final` emoji beside `finalEmoji`. Rejected: the user asked for `variant.phase.emoji.final`.

## Risks / Trade-offs

- [Implode removes `state.yaml` before a missed `wrapup-done`] → the skill already reports `wrapup-done` before implode; a missed report leaves the old emoji, which is true of every phase today.
- [A chat of the variant that never reported is absent from `state.yaml`] → not quieted. Harvest or a later report can list it; a full catalog scan is a non-goal.
- [Editor down during wrap-up] → titles stay as they are; the phase is recorded. Same as today's emoji.
- [A person renamed an earlier chat after wrap-up] → a later `wrapup-done` would quiet it again; nothing else rewrites the quiet mark.
- [A configured `emoji.final` equals a phase emoji] → the socket's existing phase-emoji recording applies to that mark. The default ✔️ is not a phase emoji.

## Migration Plan

Additive. Existing wrapped-up chats keep their titles until `wrapup-done` is recorded again. Absent settings keep today's proposed default: quiet with ✔️. Rollback: stop quieting in `chatPhase`; titles already set to the quiet mark stay until a later phase emoji replaces them.

## Open Questions

None.
