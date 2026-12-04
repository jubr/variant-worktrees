# variant-vscode/chat-phase-harvest Specification

## Purpose

Gives a chat that predates the recording its phase: when the editor reports a chat title, the chat that works on an active variant gets the emoji of the highest spec skill it used, an entry in the variant's chats, and its part in the variant's phase.


## Requirements

### Requirement: Harvesting the phase of a chat from its prompts

For every chat title event of the embedded renamer, once per chat and editor session, the extension SHALL decide in this order. It SHALL skip a chat whose title starts with an emoji. It SHALL skip every chat when `variant.phase.titleEmoji` is `ignore`. It SHALL find the active variant whose slug equals the title with its trailing digits removed, an exact match, and skip the chat when there is none; an active variant is a listed variant that has a worktree. It SHALL read the user prompts of the chat (`chat-renamer-api/chat-prompts`) and find the highest spec phase in them, and skip the chat when there is none. A user prompt names a phase when it starts, after an optional `<user_query>` tag and white space, with a slash command `/<name>-spec-start`, `-spec-iterate`, `-spec-pipeline`, `-spec-wrapup` or `-spec-archive`, which give `start`, `iterate`, `pipeline`, `wrapup` and `wrapup`. It SHALL then call `chatPhase` of that variant with that phase, the chat id, the title and the option `backfill`, with the editor's own set-chat-emoji command as the hook, so that the chat title gets the emoji of the phase, the chat is added to `runtime.chats.cursor` or updated in place, and `runtime.phase` becomes the highest of its value and the phase. State that is already recorded SHALL stay. A failure SHALL be logged and SHALL NOT stop later chats or the renamer.

#### Scenario: Chat titled with the slug

- **WHEN** the title event of chat `c1` has the title `demo2`, the variant `demo` is active, and the user prompts of `c1` begin with `/vw-spec-start demo` and later `/vw-spec-iterate`
- **THEN** the title of `c1` becomes `🔨 demo2`
- **AND** `runtime.chats.cursor` of `demo` has an entry for `c1` with phase `iterate`, and `runtime.phase` is at least `iterate`

#### Scenario: Title with an emoji

- **WHEN** the title is `🧪 demo`
- **THEN** the prompts are not read and nothing changes

#### Scenario: No active variant of that name

- **WHEN** the title is `notes` and no active variant has the slug `notes`
- **THEN** the prompts are not read and nothing changes

#### Scenario: No spec skill

- **WHEN** the prompts of the chat hold no slash command of a spec skill
- **THEN** nothing changes

#### Scenario: Highest skill wins

- **WHEN** the prompts use `/vw-spec-iterate`, then `/vw-spec-start`
- **THEN** the phase is `iterate`

#### Scenario: Once per chat

- **WHEN** a second title event arrives for a chat that was already examined in this session
- **THEN** the prompts are not read again

#### Scenario: Titles ignored

- **WHEN** `variant.phase.titleEmoji` is `ignore`
- **THEN** no title is edited and no prompt is read

#### Scenario: Existing state stays

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and the harvest finds chat `c3`
- **THEN** the list is `c2`, `c1`, `c3`, and the entries of `c2` and `c1` are unchanged

### Requirement: Harvesting the chats of the existing-chats window

Cursor reports a title event only for chats it loads, so the extension SHALL also harvest the chats of `onExistingChats` (`chat-renamer/chat-emoji`), at startup and whenever `variant.renameExistingDays` changes, with the same cutoff: only a chat whose first prompt was sent at or after `notBeforeMs` is harvested. It SHALL decide in the same order as for a title event, with the cutoff after the variant is found and before the prompts are read: a title with an emoji, `variant.phase.titleEmoji` `ignore`, and a title that names no active variant skip the chat; then a chat whose first prompt is unreadable or older than the cutoff SHALL be skipped; then the prompts are read and recorded as for a title event. A chat skipped for age SHALL be examined again by a later window, so a wider setting finds it. A chat that was harvested or has an emoji SHALL NOT be read again in the same session. A failure SHALL be logged and SHALL NOT stop the other chats. The variants SHALL be listed once for the window, and a title with an emoji or no title SHALL be dropped before that list. A trace line `[harvest] window` SHALL give `trigger`, `days`, `notBefore` (ISO time) and `chats` (the number listed). When the run finishes, a debug line `[harvest] done` SHALL give `trigger`, `days`, `chats`, `emoji` (no title or a title that has an emoji), `unmatched` (no active variant), `outside` (first prompt unreadable or older than the window), `noskill`, `recorded`, `failed`, `ignored` (title emoji updates are off) and `ms`.

#### Scenario: Old chat inside the window

- **WHEN** the window is 3 days, chat `c9` is titled `demo`, `demo` is an active variant, its first prompt is 2 days old and its prompts hold `/vw-spec-start` and `/vw-spec-iterate`
- **THEN** `c9` is recorded at `iterate` and titled `🔨 demo`, and `runtime.chats.cursor` of `demo` lists it

#### Scenario: Chat older than the window

- **WHEN** the first prompt of `c9` is 5 days old and the window is 3 days
- **THEN** its prompts are not read and nothing changes
- **AND** when the window is later 7 days, `c9` is harvested

#### Scenario: Window line

- **WHEN** a run lists 180 chats for a window of 3 days at startup
- **THEN** one trace line reads `[harvest] window trigger="startup" days=3 notBefore="<ISO time>" chats=180`
- **AND** one debug line `[harvest] done` follows, with `chats=180` and `ms`

#### Scenario: One list

- **WHEN** a window lists a chat with an emoji, a chat whose title is no variant, and one chat titled with an active variant
- **THEN** the variants are listed once

#### Scenario: Already harvested

- **WHEN** a chat was harvested at startup and the setting then changes
- **THEN** its prompts are not read again

### Requirement: The harvest is logged under `[harvest]`

Every log line of the harvest SHALL start with the category `[harvest]` and SHALL be at `trace`, except the `done` line, which is `debug`, and a failure, which stays at `error`. The recording done for `setChatEmoji` SHALL stay in `[phase]`. A title with no text or with an emoji SHALL NOT be logged. After the prompts of a chat are read, a trace line `[harvest] harvested` SHALL give `title`, `chatId`, `skillRefs` (the number of prompts that start a spec skill command), `highestSkill` (the command name without its slash, such as `vw-spec-iterate`, of the highest phase) and `phase` (the highest phase), with `none` for a value that does not exist. When a phase is known, a trace line `[harvest] chatBackfill` SHALL follow, before the state is written, with `title`, `chatId`, `phase`, `titlePhase` (the phase whose emoji starts the title in the resolved table, or `none`) and `action`. `action` SHALL be `updateTitle` and the line SHALL add `setTitleEmoji` with the emoji to set when `titlePhase` is not the phase and the title may be edited, and `none` otherwise. A chat whose title names no active variant SHALL NOT be logged.

#### Scenario: Harvested line

- **WHEN** the prompts of chat `c1`, titled `demo2`, hold `/vw-spec-start` and `/vw-spec-iterate`
- **THEN** the trace line is `[harvest] harvested title="demo2" chatId="c1" skillRefs=2 highestSkill="vw-spec-iterate" phase="iterate"`

#### Scenario: Nothing found

- **WHEN** the prompts hold no spec skill
- **THEN** the line reads `skillRefs=0 highestSkill="none" phase="none"` and no `chatBackfill` line follows

#### Scenario: Backfill line with a title update

- **WHEN** the phase is `iterate` and the title `demo2` has no emoji
- **THEN** the trace line is `[harvest] chatBackfill title="demo2" chatId="c1" phase="iterate" titlePhase="none" action="updateTitle" setTitleEmoji="🔨"`

#### Scenario: Backfill line without a change

- **WHEN** the title of the chat already starts with the emoji of the phase, as after a `setChatEmoji` request
- **THEN** the line has `titlePhase` equal to `phase` and `action="none"`, and no `setTitleEmoji`

#### Scenario: No active variant

- **WHEN** the title names no active variant
- **THEN** nothing is logged for that chat

#### Scenario: Category

- **WHEN** the harvest skips a chat or fails
- **THEN** the line starts with `[harvest]`
