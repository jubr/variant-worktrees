## Context

See proposal.md for why. What exists today:

- Per-variant operational state lives in `<worktree>/.cache/variant/state.yaml` (`StateFileSchema`, strict). `readRuntime` and `writeRuntime` in `variant-config` convert it to a `Runtime`; `clearRuntime` removes `mode`, `log` and `watches` and keeps identity fields. `list`, `status` and `subscribe` in `variant-api` build `VariantRecord`s from it, and the Variant Worktrees tree and the `variant-ui` app only render records.
- Lifecycle logic runs in `variant-api`; the CLI and the MCP server call it in-process. Only requests that need the editor cross the Unix socket that `variant-vscode` hosts (`variant-ipc`). The CLI already connects to it for log events (`ipc-vscode.ts`).
- chat-renamer renames through Cursor's private agent-host API (`renameChat`, `listChatCatalog`) and registers its commands per host (`ChatRenamerNames`). `variant-vscode` embeds it with the prefix `variant`.
- Inside a Cursor agent shell, `CURSOR_CONVERSATION_ID` holds the id of the chat. The renamer's hook script reads the same id as `conversation_id`.

## Goals / Non-Goals

**Goals:**

- One recorded value per variant, the highest phase, that every view reads from the record.
- A detection mechanism that expresses both "started" and "done", is testable, and needs no editor to record.
- The chat title shows the phase without any view being open.

**Non-Goals:**

- Detecting phases from outside the skills (see Decision 1).
- An MCP tool, other agents than Cursor, or a Cursor-URI fallback when the extension socket is not there.
- Keeping an emoji when a later rename replaces the whole title (a `/chat-rename` after the emoji wins).

## Decisions

### 1. The skills report their phase with `variant chat phase`

How a phase is detected was the open question. The options:

| Option | Start | Done | Verdict |
| --- | --- | --- | --- |
| **A. Skill-invoked CLI** (`variant chat phase <phase>` as numbered steps of each skill) | exact | exact: the skill calls it where it knows the gate passed | **chosen** |
| B. Cursor hooks (`beforeReadFile` on a `SKILL.md`, `afterShellExecution` on `task check:full`, `gh run watch`, `variant implode`) | exact when the agent reads the file | a heuristic: "a command exited 0" is not "the skill is done", and the commands differ per project | complement later, not now |
| C. Parse the agent transcripts | late and indirect | guessing from prose | no |
| D. The renamer sees `/vw-spec-start slug` as a first prompt | only for a chat that starts with the slash command | none | no |

A is the only option that can say "done" with intent: each skill already knows its gate (`task check:full` green, the pull request checks green, the commit of the artifacts made). It is also what the repository owns: the skills are the contract, and a script test (`meta/spec-skills`) fails when a step disappears. The failure mode is a lagging phase (a missing `-done`), never a wrong high one, because the done step is placed after its gate. The call is idempotent and monotone, so repeating or re-ordering calls is safe.

Placement matters: `start` needs a worktree, so it follows `variant create`; `wrapup-done` goes before `variant implode`, which removes the phase with the worktree (the chat keeps its 🎁).

Hooks (B) stay a possible later addition for the start of a phase, calling the same command. They are not needed to ship, and they would be per-user installs.

### 2. The phase table lives in `variant-config`

The strict schema of the state file needs the eight values, and the library, the CLI, the editor and the app all need the emoji. `variant-config` is their common dependency. It exports the ordered list, a `rank`, and a lookup `emoji`. The app reads `phaseEmoji` from the record instead of importing the table, so it stays free of the library.

The proposed emoji for the two phases the request left open are 🔨 → 🧪 for iterate (building, then tests green) and 🚦 → 🟢 for pipeline (CI running, CI green). They are one table to change.

### 3. Phase and chats live in the existing state file

`runtime.phase` and `runtime.chats.cursor[]` are two optional keys of `state.yaml`, beside `mode` and `watches`. `clearRuntime` only drops operation keys, so they survive `down` and `deprovision`. `implode` removes the worktree and so them. The writer is `writeRuntime`, which skips an unchanged text, so recording the same phase twice does not touch the file (no spurious subscription delivery). Alternatives: a second file (`chats.yaml`), which would need its own watcher and cleanup; or the variant's state file in `.cache/variants/<slug>.yaml`, which holds creation facts and is not what the views read.

`chats.cursor` is a list ordered most recently reported first, with one entry per chat id. A chat's own `phase` is the highest phase it reported. There is no cap: one entry per chat that ever touched the variant.

### 4. The library records and decides; the CLI carries the socket

`chatPhase(slug, {phase, chatId?, title?, setEmoji?})` in `variant-api` does the whole job: resolve the variant, read the runtime, apply the max rules, write, and call the supplied `setEmoji(chatId, emoji) → {title?}` only when `runtime.phase` changed. The library never opens the socket; the CLI passes a `setEmoji` that sends `setChatEmoji` over it (with the five-second limit the log writes already use). This keeps "the library has no editor dependency" and lets the library test the decision with a fake hook. The editor's answer carries the resulting title, which the library stores in the chat entry, so the entry has a title without the CLI knowing one.

Only the chat that raised the phase gets the emoji. A second chat that reports a lower or equal phase leaves its title alone, so titles do not flap between emojis when chats work on one variant. The cost is that such a chat shows no emoji until it raises the phase.

### 5. The chat id comes from the flag, the environment, or the variant's last chat

The CLI reads `--chat-id`, else `CURSOR_CONVERSATION_ID`, and passes what it found (or nothing) to `chatPhase`. The last fallback lives in the library: with no id, `chatPhase` takes `runtime.chats.cursor[0]`, the chat that reported most recently. The library owns it because it is the one that already reads the runtime to apply the max rule, and the MCP server or another caller then gets the same behavior. The skills pass nothing.

The fallback covers a shell where the variable is missing (a sandbox that unsets it, a terminal outside Cursor, a later tool call without the variable): the chat that started the variant's spec work is, in practice, the one still working on it. When the variant has no chats either, the phase is still recorded for the variant, so a shell outside Cursor still moves the emoji of the views.

### 6. The editor side reuses the renamer

`setChatEmoji(deps, id, emoji)` in `chat-renamer-api` reads the title from the catalog, applies `withLeadingEmoji` and calls `renameChat` only if the title changes. The command is registered like `renameChat`, per host prefix, and `variant-vscode`'s socket handler runs the embedded command and answers `{title}`. The leading-emoji rule uses `Intl.Segmenter` for the first grapheme and `\p{Extended_Pictographic}` to recognise an emoji, so skin tones, ZWJ sequences and flags are one unit and an existing leading emoji is replaced, not stacked.

`titleBase` and `hasSameBase` strip a leading emoji first. Without that, `🔨 demo` and `demo` would stop being "the same chat" for numbering and for the existing-chats rename decision, and a marked chat could be renamed back.

### 7. Views read `phaseEmoji` from the record

`VariantRecord` gains `phase` and `phaseEmoji` (absent when never recorded). `subscribe` already redelivers on any field change except `uptimeSeconds`, so the tree and the app update from the state file watch with no new plumbing. The tree label is `<emoji> <slug>` (`dbOnly` suffix after the slug), the app row puts the emoji in its own span before the slug with the phase as a tooltip. Sorting and the `main`-first rule keep using the slug.

### 8. The table is overridable through `variant.phase.emoji` in `variants.yaml`

A person who dislikes an emoji, or whose chat list already uses it, can replace it. The setting is a partial map from phase to emoji at `variant.phase.emoji`. The extra level is deliberate: `variant.phase` is a strict object whose only key today is `emoji`, so a later setting about phases (a label, a switch) joins it without a new top-level key, and an unknown key under it warns like everywhere else. `resolveVariant` merges it over the default table, so the resolved config always carries all eight. It lives in `variants.yaml` and not in an editor setting because the emoji is read by the CLI (the hook and the result), the library (records) and, through the records, the tree and the app: one file in the project reaches all of them, and a team can commit its table. `variant-api` replaces its direct use of the default table with `config.variant.phase.emoji`; the default table stays exported from `variant-config` as the source of the defaults. Nothing about the order changes: only the emoji is configurable, the phase names and ranks are not.

Validation reuses the rule of Decision 6 (one grapheme, pictographic or a flag), so a value that the config accepts is one that `setChatEmoji` accepts and no chat rename fails later. `variant-config` cannot import `chat-renamer-api`, so the small check is repeated there, with its tests as the guard. A changed table affects only later recordings and later reads: the title of a chat that already has an emoji keeps it until its phase is raised again, and records show the new emoji at once. Alternatives: an editor (VS Code) setting, which the CLI and the browser app could not see; an environment variable per phase, which is noisy for eight values.

### 9. Two settings switch the display off

`variant.phase.treeEmoji` (`show` | `hide`) and `variant.phase.titleEmoji` (`update` | `ignore`) sit beside `variant.phase.emoji`, the room that Decision 8 left. `treeEmoji: hide` is applied where the record is built, so the Variants view and the app, which only render records, both lose the emoji and still know the `phase`. `titleEmoji: ignore` gates every edit of a chat title that a phase causes: the library does not call the hook (the result says `skipped`), the extension answers a `setChatEmoji` request with an error, and the harvest does nothing. The palette command **Set chat emoji** stays, because a person runs it on purpose. Defaults keep today's behavior.

### 10. Chats that predate the recording are harvested on title events

The skills record a phase from now on, but chats that ran the skills before have no entry and no emoji. The renamer already receives a title event for each chat Cursor loads, so the harvest hangs on that event through a callback (`onTitleEvent`) instead of scanning the store on its own. The order is cheap first: a title that already starts with an emoji is done; the title with its trailing digits removed (the renamer numbers a second chat `demo2`) must equal the slug of an active variant, or the chat is not ours; only then the prompts are read. The prompts come from Cursor's store (the rows `bubbleId:<chat>:<bubble>`, read with the same read-only `sqlite3` runner and key-range habit as the first-prompt read), and, when the store cannot answer, from the agent transcripts. Both readers live in `chat-renamer-api/src/cursor`; the pure rule that turns prompts into a phase lives in `variant-vscode/src/cursor`, which knows the phases.

A prompt only shows that a skill started, so the harvest gives the started phase (`start`, `iterate`, `pipeline`, `wrapup`), never a `-done`; a later skill call of the real chat raises it. The result is written through `chatPhase` with `backfill`, so the entry, the chat title emoji and the highest `runtime.phase` come from the one place that already owns those rules, and the order of chats that reported live is not disturbed (a chat that was never listed goes last). `setChatEmoji` itself writes nothing to the state file; the state is written by `chatPhase`, which the harvest calls. A chat is examined once per editor session, so the emoji it receives (which raises a new title event) does not start a second read.

Alternatives: a scan of every chat of the last days at startup (reads thousands of chats; the title filter does not need it); a SQLite binding inside the extension (the repository already shells out to `sqlite3`); inferring `-done` from the assistant bubbles (a guess).

### 11. `setChatEmoji` records the chat it marks

The CLI records the chat before it asks the editor for the emoji, but anything else that calls `setChatEmoji` (a script, the socket) only renamed the chat. The handler therefore also records: the emoji gives the phase through the resolved table, the new title gives the variant (the same exact-slug rule as the harvest), and `chatPhase` with `backfill` and no hook writes the chat and the highest phase. For the CLI call it is a no-op beyond what was written, because `backfill` keeps the position and `runtime.phase` is already the highest. The harvest logs under `[harvest]` at `trace`, with `harvested` and `chatBackfill` as the trace of what was found and decided. The recording that follows `setChatEmoji` logs under `[phase]` at `trace`. A title with an emoji, a blank title, or a title that names no active variant is not logged. A failure stays at `error`.

### 12. The harvest also follows the existing-chats window

Cursor reports a title only for the chats it loads, so an older chat of a variant was never harvested. The existing-chats feature already lists the session catalog and has a cutoff (`renameExistingDays`, at startup and when it changes), so the renamer gets a second callback, `onExistingChats`, called after the renames of a run with the re-listed chats (their new titles) and the window. The harvest takes the cutoff from there rather than a setting of its own. The order stays cheap first (emoji, `ignore`, active variant), then the cutoff by the time of the first prompt (one small read, the same as the renamer's), then the prompts. A chat left for age or an unreadable first prompt is not marked as seen, so a wider window finds it; every other outcome is final for the session. A window lists the variants once. Titles with an emoji or no text are dropped before that list. When the run finishes, `[harvest] done` at debug gives the counts and the elapsed time.

## Risks / Trade-offs

- [A skill is interrupted before its `-done` call] → the phase stays at the started phase, which is true; the next run raises it.
- [The first-prompt rename of `/vw-spec-start slug` runs after `start` and replaces the whole title] → the rename fires on the first title event within seconds of the first prompt, long before the skill reaches `start`; if it ever races, the next raised phase sets the emoji again.
- [The extension is not running, so the title gets no emoji] → the phase is still recorded and the views (if open) show it; the result reports the emoji as `failed` or `skipped`. A Cursor-URI fallback is a non-goal.
- [`CURSOR_CONVERSATION_ID` is unset or unset by a sandbox] → the last chat of the variant is used; with none, the phase is recorded without a chat and a warning says why.
- [The fallback names the wrong chat, when a second chat reported last and the call comes from the first without the variable] → only a raised phase marks a chat, and the next call with the variable corrects the order; passing `--chat-id` avoids it.
- [Cursor's private agent-host API changes] → same exposure as `renameChat`; the new command shares its guard and failure messages.
- [Several chats on one variant] → only a raised phase marks a chat; documented above.
- [Emoji in a title read by the existing renamer paths] → covered by the base rule of Decision 6 and its tests.

## Migration Plan

Additive: state files without the new keys read as before. A `variant` older than this change rejects a `state.yaml` that holds the new keys (the schema is strict), so the skill steps ship in the same release as the command. Rollback: remove the skill steps first so nothing records, then revert the code; the keys that remain are dropped by `implode`, or by deleting the file.

## Open Questions

- Whether a later change should add hooks (Option B) for the start of a phase.
- Whether chats that report a lower phase should get the emoji of the variant's phase too.
