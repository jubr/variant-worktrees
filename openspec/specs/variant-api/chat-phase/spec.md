# variant-api/chat-phase Specification

## Purpose

Records how far the spec workflow has got on a variant and in which Cursor chats, and decides when a chat title gets the emoji of that progress, so views and chat lists show it without opening the chats.

## Requirements

### Requirement: Phases are ordered and each has an emoji

The library SHALL know eight phases of the spec workflow, in this order from lowest to highest, each with one emoji:

| Phase           | Emoji | Meaning                      |
| --------------- | ----- | ---------------------------- |
| `start`         | ▶️    | `vw-spec-start` has started  |
| `start-done`    | ⏯️    | `vw-spec-start` is done      |
| `iterate`       | 🔨    | `vw-spec-iterate` has started |
| `iterate-done`  | 🧪    | local gates pass             |
| `pipeline`      | 🚦    | `vw-spec-pipeline` has started |
| `pipeline-done` | 🟢    | the pull request checks pass |
| `wrapup`        | 📦    | `vw-spec-wrapup` has started |
| `wrapup-done`   | 🎁    | `vw-spec-wrapup` is done     |

The highest of several phases SHALL be the one later in that order. The table SHALL be exported so that views and the editor read the same emoji.

#### Scenario: Order decides the highest

- **WHEN** the phases `iterate` and `start-done` are compared
- **THEN** `iterate` is the highest

#### Scenario: Emoji lookup

- **WHEN** the emoji of `pipeline` is looked up
- **THEN** it is 🚦

### Requirement: Recording a phase

`chatPhase` with a phase SHALL record it in the runtime state of the variant it resolves, in the `.cache/variant/state.yaml` of that variant's worktree. `runtime.phase` SHALL become the highest of its current value and the phase and SHALL NOT go down. With a chat id, `runtime.chats.cursor` SHALL hold an entry `{id, phase}` for that chat, whose `phase` is the highest of its own and the phase, and that entry SHALL move to the front of the list: the list is ordered most recently reported first, and a chat appears once. Without a chat id the chat at the front of `runtime.chats.cursor`, the most recently reported one, SHALL be used as if its id had been given; when that list is empty or absent, only `runtime.phase` changes. The result SHALL name the slug, the phase reported (`reported`), `runtime.phase` before (`previous`) and after (`phase`), whether `runtime.phase` changed, and the emoji of `phase`. It SHALL fail naming the slug when the variant has no worktree, and when the phase is not one of the eight.

#### Scenario: First phase

- **WHEN** `demo` has no recorded phase and `start` is recorded for chat `c1`
- **THEN** `runtime.phase` is `start` and `runtime.chats.cursor` is `[{id: c1, phase: start}]`
- **AND** the result says the phase changed

#### Scenario: A lower phase does not lower runtime.phase

- **WHEN** `runtime.phase` is `iterate-done` and `start` is recorded for chat `c2`
- **THEN** `runtime.phase` is still `iterate-done` and the result says it did not change
- **AND** chat `c2` is the first entry of `runtime.chats.cursor` with phase `start`

#### Scenario: The most recent chat comes first

- **WHEN** `c1` reports a phase, then `c2`, then `c1` again
- **THEN** `runtime.chats.cursor` lists `c1` then `c2`, each once

#### Scenario: No chat id falls back to the most recent chat

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and a phase is recorded without a chat id
- **THEN** the phase is recorded for chat `c2`, which stays the first entry
- **AND** the result names chat `c2`

#### Scenario: No chat id and no chats

- **WHEN** `runtime.chats` is empty and a phase is recorded without a chat id
- **THEN** `runtime.phase` is updated and `runtime.chats` is unchanged
- **AND** the result names no chat

#### Scenario: Unknown variant directory

- **WHEN** the slug has no worktree
- **THEN** the call fails naming the slug and writes nothing

### Requirement: The phase outlives the watches

`down`, and every other operation that rewrites the runtime state of a variant, SHALL keep `phase` and `chats`. `implode` removes them with the worktree.

#### Scenario: Down keeps the phase

- **WHEN** `runtime.phase` is `pipeline` and `down` stops the watches of `demo`
- **THEN** `runtime.phase` is still `pipeline` and `runtime.chats` is unchanged

#### Scenario: Watch keeps the phase

- **WHEN** `runtime.phase` is `iterate` and `watch` starts for `demo`
- **THEN** `runtime.phase` is still `iterate`

### Requirement: Records carry the phase

Every variant record SHALL carry `phase` and `phaseEmoji` when `runtime.phase` is recorded, and neither otherwise. `runtime.chats` SHALL be part of the meta information `status` and `list` with `verbose` return. A change of the phase SHALL be delivered to subscribers as a change of the record.

#### Scenario: Record with a phase

- **WHEN** `runtime.phase` of `demo` is `iterate-done`
- **THEN** the record of `demo` from `list` has `phase: iterate-done` and `phaseEmoji: 🧪`

#### Scenario: Record without a phase

- **WHEN** no phase was ever recorded for `demo`
- **THEN** its record has neither `phase` nor `phaseEmoji`

#### Scenario: Subscriber sees the change

- **WHEN** a phase is recorded for `demo` while a subscriber listens
- **THEN** the subscriber receives a set whose `demo` record has the new `phase`

#### Scenario: Verbose runtime lists the chats

- **WHEN** `status` is called for a variant whose chat `c1` reported `start`
- **THEN** `runtime.chats.cursor` holds `{id: c1, phase: start}`

### Requirement: A raised phase asks the editor to set the chat emoji

When a chat is known (given, or found by the fallback above) and the reported phase is that chat's phase after the call, `chatPhase` SHALL call the editor hook the caller supplied once with the chat id and the emoji of that chat's phase, also when `runtime.phase` did not change. It SHALL NOT call it when the reported phase is below the chat's phase, when no chat is known, or when the caller supplied no hook. A hook that answers a `title` SHALL have that title stored in the chat's entry. A hook that fails or is unavailable SHALL NOT fail the call and SHALL NOT undo the recorded phase: the result reports the emoji as `set`, `skipped` (not asked) or `failed` (with the reason). A caller-supplied `title` SHALL be stored in the chat's entry when the hook gives none.

#### Scenario: Raise sets the emoji

- **WHEN** `runtime.phase` rises from `start` to `start-done` for chat `c1` and the hook answers `{title: "⏯️ demo"}`
- **THEN** the hook was called once with `c1` and ⏯️
- **AND** the entry of `c1` has title `⏯️ demo` and the result reports the emoji as `set`

#### Scenario: Same phase asks nothing

- **WHEN** chat `c1` is at `iterate` and records `start`
- **THEN** the hook is not called and the result reports the emoji as `skipped`

#### Scenario: The chat's phase lands without raising the variant

- **WHEN** `runtime.phase` is `pipeline`, chat `c2` is at `iterate` titled `🔨 variant-bootstrap`, and `pipeline` is recorded for `c2`
- **THEN** the hook is called once with `c2` and 🚦
- **AND** the entry of `c2` has title the hook answered and `runtime.phase` is still `pipeline`

#### Scenario: Unavailable editor

- **WHEN** the phase rises and the hook rejects
- **THEN** the phase and the chat entry are recorded, the call succeeds, and the result reports the emoji as `failed` with the reason

#### Scenario: Title given by the caller

- **WHEN** a phase is recorded with title `demo` and no hook
- **THEN** the entry of the chat has title `demo`

### Requirement: The emoji of a phase follows the configuration

The emoji of a phase SHALL be the one of the resolved `variant.phase.emoji` of the configuration the call runs with (`variant-config/cfg-settings`), which is the default table above for every phase the configuration does not override. That emoji SHALL be the `phaseEmoji` of every variant record, the `phaseEmoji` of the `chatPhase` result, and the emoji the editor hook is called with.

#### Scenario: Record uses the override

- **WHEN** `variant.phase.emoji` is `{iterate-done: "✅"}` and `runtime.phase` of `demo` is `iterate-done`
- **THEN** the record of `demo` from `list` has `phaseEmoji: ✅`

#### Scenario: Hook and result use the override

- **WHEN** `variant.phase.emoji` is `{iterate: "🛠️"}` and `iterate` raises `runtime.phase` for chat `c1`
- **THEN** the hook was called once with `c1` and 🛠️
- **AND** the result has `phaseEmoji: 🛠️`

#### Scenario: Not overridden

- **WHEN** `variant.phase.emoji` overrides only `iterate` and `pipeline` is recorded
- **THEN** the emoji is 🚦

### Requirement: The display settings gate the emoji

When the resolved `variant.phase.treeEmoji` is `hide`, a variant record SHALL carry `phase` and SHALL NOT carry `phaseEmoji`. When the resolved `variant.phase.titleEmoji` is `ignore`, `chatPhase` SHALL NOT call the editor hook, SHALL still record the phase and the chat, and SHALL report the emoji as `skipped`. The phase and the chats SHALL be recorded in both cases.

#### Scenario: Tree emoji hidden

- **WHEN** `variant.phase.treeEmoji` is `hide` and `runtime.phase` of `demo` is `iterate-done`
- **THEN** the record of `demo` from `list` has `phase: iterate-done` and no `phaseEmoji`

#### Scenario: Title emoji ignored

- **WHEN** `variant.phase.titleEmoji` is `ignore` and `iterate` raises `runtime.phase` for chat `c1`
- **THEN** the hook is not called, the result reports the emoji as `skipped`, and `runtime.phase` and chat `c1` are recorded

### Requirement: Backfilling a chat

`chatPhase` SHALL accept the option `backfill`, for a chat whose phase is learned after the fact. With it, a chat that is already listed SHALL keep its position and a chat that is not listed SHALL be appended after the others, so the order of most recently reported chats SHALL NOT change. With it, a chat that is known SHALL have the editor hook called once with the emoji of its own highest phase, also when `runtime.phase` did not change, unless `variant.phase.titleEmoji` is `ignore`. `runtime.phase` SHALL still become the highest of its value and the phase. Nothing already recorded SHALL be removed.

#### Scenario: Chat appended

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and `start` is backfilled for chat `c3`
- **THEN** the list is `c2`, `c1`, `c3`

#### Scenario: Chat keeps its place

- **WHEN** the list is `c2` then `c1` and `iterate` is backfilled for chat `c1`
- **THEN** the list is still `c2` then `c1`, with `c1` at phase `iterate`

#### Scenario: Lower chat phase still gets its emoji

- **WHEN** `runtime.phase` is `pipeline` and `start` is backfilled for chat `c3` that has no emoji yet
- **THEN** the hook is called once with `c3` and the emoji of `start`
- **AND** `runtime.phase` is still `pipeline`

### Requirement: Recording a phase for a Claude Code session

`chatPhase` SHALL accept the option `editor`, `cursor` or `claudeCode`, and SHALL detect the editor when it is omitted ("The editor is detected"). With `claudeCode`, every rule of "Recording a phase" and "Backfilling a chat" SHALL apply to the list `runtime.chats.claudeCode` instead of `runtime.chats.cursor`: the entry `{id, title, phase}`, the order of most recently reported first, the fallback to the front entry when no chat id is given, the one-per-chat rule, and the call of the editor hook with the id and the emoji. `runtime.phase` SHALL be shared: it becomes the highest of its value and the phase whichever editor reports. The other list SHALL NOT be changed by the call. A list SHALL be written only when it holds at least one entry; an empty list SHALL be omitted. Both lists SHALL be part of the meta information of `status` and `list` with `verbose`.

#### Scenario: First Claude Code session

- **WHEN** `demo` has no recorded phase and `start` is recorded for session `s1` with editor `claudeCode`
- **THEN** `runtime.chats.claudeCode` is `[{id: s1, phase: start}]` and `runtime.chats.cursor` is absent
- **AND** `runtime.phase` is `start`

#### Scenario: Lists stay apart

- **WHEN** `runtime.chats.cursor` lists `c1` and `iterate` is recorded for session `s1` with editor `claudeCode`
- **THEN** `runtime.chats.cursor` is still `c1` and `runtime.chats.claudeCode` lists `s1`
- **AND** `runtime.phase` is at least `iterate`

#### Scenario: No chat id falls back inside the editor's list

- **WHEN** `runtime.chats.claudeCode` lists `s2` then `s1`, `runtime.chats.cursor` lists `c1`, and a phase is recorded without a chat id with editor `claudeCode`
- **THEN** the phase is recorded for `s2`

#### Scenario: Backfill appends

- **WHEN** `runtime.chats.claudeCode` lists `s2` then `s1` and `start` is backfilled for `s3` with editor `claudeCode`
- **THEN** the list is `s2`, `s1`, `s3`

#### Scenario: Explicit editor wins

- **WHEN** `editor` is `claudeCode` and the id is listed in `runtime.chats.cursor`
- **THEN** the chat is recorded in `runtime.chats.claudeCode`

### Requirement: The editor is detected

An id of one editor SHALL never resolve in the other, so callers SHALL NOT have to name the editor. With `editor` omitted, `chatPhase` SHALL take the editor of the first rule that applies: the list of `runtime.chats` that holds the chat id (`claudeCode` before `cursor`); `claudeCode` when a transcript `projects/<project>/<chatId>.jsonl` exists below the Claude Code config home (the option `claudeConfigHome`, else `CLAUDE_CONFIG_DIR` of the environment, else `.claude` in the home folder; an id with a path separator never matches); `cursor`. With no chat id, the editor SHALL be `cursor` when `runtime.chats.cursor` is not empty, else `claudeCode` when `runtime.chats.claudeCode` is not empty, else `cursor`. The detection SHALL be logged at `debug` as `editor=<editor> from <rule>`.

#### Scenario: Listed id

- **WHEN** `runtime.chats.claudeCode` lists `s1` and `iterate` is recorded for `s1` without an editor
- **THEN** `s1` stays in `runtime.chats.claudeCode` and `runtime.chats.cursor` is absent

#### Scenario: Transcript

- **WHEN** no list holds `s1` and the config home has `projects/-work/s1.jsonl`
- **THEN** `s1` is recorded in `runtime.chats.claudeCode`

#### Scenario: Unknown id

- **WHEN** no list holds `c1` and no transcript has that id
- **THEN** `c1` is recorded in `runtime.chats.cursor`

#### Scenario: Path-like id

- **WHEN** the id is `../sessions/x`
- **THEN** no transcript is read and the chat is recorded in `runtime.chats.cursor`

#### Scenario: No id and only Claude Code sessions listed

- **WHEN** no chat id is given, `runtime.chats.cursor` is empty and `runtime.chats.claudeCode` lists `s2` then `s1`
- **THEN** the phase is recorded for `s2`

#### Scenario: Default editor

- **WHEN** no `editor` is given, the id is listed nowhere and no transcript exists
- **THEN** the chat is recorded in `runtime.chats.cursor` as before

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
