## ADDED Requirements

### Requirement: wrapup-done quiets the other listed chats

When `chatPhase` records `wrapup-done` and the resolved `variant.phase.finalEmoji` is `update`, the chat of that report SHALL still receive the emoji of `wrapup-done` under the existing title rules. Every other chat listed in `runtime.chats.cursor` and `runtime.chats.claudeCode` of that variant SHALL then be asked, through the same editor hook, to put the quiet mark on its title. The quiet mark SHALL be the resolved `variant.phase.emoji.final`, which is ✔️ when the configuration does not override it (`variant-config/cfg-settings`). The quiet mark SHALL NOT be a spec phase: `runtime.phase`, each chat's recorded `phase`, the eight-phase table, and the `phaseEmoji` of variant records SHALL stay as they are. The recorded `phase` of a quieted chat SHALL NOT change. When the hook answers a `title` for a quieted chat, that title SHALL be stored in that chat's entry. A hook that fails or is unavailable for a quieted chat SHALL NOT fail the call and SHALL NOT undo the recorded `wrapup-done` or the 🎁 of the reporting chat. When `variant.phase.titleEmoji` is `ignore`, or when the caller supplied no hook, no title SHALL be edited, including the quiet mark. When `variant.phase.finalEmoji` is `ignore`, the reporting chat SHALL still receive the emoji of `wrapup-done` when `titleEmoji` is `update`, and no other listed chat SHALL be asked for the quiet mark. When no chat id is given, the existing fallback still names the present chat, which keeps 🎁, and every other listed chat SHALL be quieted when `finalEmoji` is `update`. When no chat is known, `runtime.phase` SHALL still become `wrapup-done`. A later `wrapup-done` report SHALL quiet again, so a chat that reported `wrapup-done` earlier and is no longer the reporting chat receives the quiet mark. Quieting SHALL run for a live `wrapup-done` report and SHALL NOT run for any other phase. A `backfill` of `wrapup-done` SHALL quiet the same way.

#### Scenario: Earlier chats get the quiet mark

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1`, chat `c2` is titled `📦 demo2`, chat `c1` is titled `🔨 demo`, and `wrapup-done` is recorded for chat `c2`
- **THEN** the hook is called with `c2` and 🎁
- **AND** the hook is called with `c1` and ✔️
- **AND** `runtime.phase` is `wrapup-done` and the record of the variant has `phaseEmoji` 🎁
- **AND** the recorded phase of `c1` is unchanged

#### Scenario: Claude Code sessions are quieted too

- **WHEN** `runtime.chats.cursor` lists `c1`, `runtime.chats.claudeCode` lists `s1`, and `wrapup-done` is recorded for chat `c1`
- **THEN** the hook is called with `c1` and 🎁
- **AND** the hook is called with `s1` and ✔️

#### Scenario: One chat stays the present

- **WHEN** `runtime.chats.cursor` lists only `c1` and `wrapup-done` is recorded for `c1`
- **THEN** the hook is called with `c1` and 🎁
- **AND** the hook is not called with ✔️

#### Scenario: Fallback chat stays the present

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and `wrapup-done` is recorded with no chat id
- **THEN** the hook is called with `c2` and 🎁
- **AND** the hook is called with `c1` and ✔️
- **AND** `runtime.phase` is `wrapup-done`

#### Scenario: Title emoji ignored

- **WHEN** `variant.phase.titleEmoji` is `ignore` and `wrapup-done` is recorded for chat `c2` while `c1` is also listed
- **THEN** the hook is not called
- **AND** `runtime.phase` and both chat entries are recorded

#### Scenario: Final emoji ignored

- **WHEN** `variant.phase.finalEmoji` is `ignore` and `wrapup-done` is recorded for chat `c2` while `c1` is also listed
- **THEN** the hook is called with `c2` and 🎁
- **AND** the hook is not called with `c1`

#### Scenario: Quiet mark overridden

- **WHEN** `variant.phase.emoji.final` is `☑️` and `wrapup-done` is recorded for chat `c2` while `c1` is also listed
- **THEN** the hook is called with `c2` and 🎁
- **AND** the hook is called with `c1` and ☑️

#### Scenario: A quieted title is stored

- **WHEN** the hook answers `{title: "✔️ demo"}` for the earlier chat `c1`
- **THEN** the entry of `c1` has title `✔️ demo`

#### Scenario: A failed quiet does not undo wrapup-done

- **WHEN** the hook sets 🎁 on `c2` and rejects for `c1`
- **THEN** the call succeeds, `runtime.phase` is `wrapup-done`, and the entry of `c2` keeps the title the hook answered for 🎁

#### Scenario: Another phase leaves earlier titles

- **WHEN** `pipeline-done` is recorded for chat `c2` and `c1` is also listed
- **THEN** the hook is not called with ✔️

#### Scenario: A later wrapup-done chat becomes the present

- **WHEN** chat `c2` already reported `wrapup-done` and is titled `🎁 demo2`, and `wrapup-done` is recorded for chat `c3`
- **THEN** the hook is called with `c3` and 🎁
- **AND** the hook is called with `c2` and ✔️
