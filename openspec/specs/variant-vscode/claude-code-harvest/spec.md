# variant-vscode/claude-code-harvest Specification

## Purpose
Gives a Claude Code session that works on an active variant its phase, the emoji of that phase on its title and an entry in the variant's chats, the way the harvest does for Cursor chats.

## Requirements

### Requirement: Harvesting the phase of a Claude Code session

For every title of a followed Claude Code session (`chat-renamer/claude-code-renaming`) that the source reports, when it first appears or changes, once per session and editor session, the extension SHALL decide in the order of `variant-vscode/chat-phase-harvest`: skip a session whose title starts with an emoji; skip every session when `variant.phase.titleEmoji` is `ignore`; find the active variant whose slug equals the title with its trailing digits removed, and skip the session when there is none; read the user prompts of the session from its transcript (`chat-renamer-api/claude-code-sessions`) and find the highest spec phase in them, skipping the session when there is none; then call `chatPhase` of that variant with that phase, the session id, the title, the option `backfill` and the editor `claudeCode`, with a hook that puts the phase emoji in front of the title by writing a `custom-title` line. A prompt names a phase as in `chat-phase-harvest`: a slash command `/<name>-spec-start`, `-spec-iterate`, `-spec-pipeline`, `-spec-wrapup` or `-spec-archive`, read from the stored `<command-name>` form too. State that is already recorded SHALL stay. A failure SHALL be logged and SHALL NOT stop later sessions or the renamer. The source for Cursor chats and this one SHALL share the queue that writes the variant state, so two writes never overlap.

#### Scenario: Session titled with the slug

- **WHEN** the title of session `s1` becomes `demo2`, the variant `demo` is active and the prompts of `s1` hold `/vw-spec-start demo` and later `/vw-spec-iterate`
- **THEN** the title of `s1` becomes `🔨 demo2`
- **AND** `runtime.chats.claudeCode` of `demo` has an entry for `s1` with phase `iterate`, and `runtime.phase` is at least `iterate`

#### Scenario: Title with an emoji

- **WHEN** the title is `🧪 demo`
- **THEN** the transcript is not read for prompts and nothing changes

#### Scenario: No active variant of that name

- **WHEN** the title is `notes` and no active variant has that slug
- **THEN** nothing changes

#### Scenario: No spec skill

- **WHEN** the prompts hold no spec skill command
- **THEN** nothing changes

#### Scenario: Once per session

- **WHEN** a second title event arrives for a session that was examined in this editor session
- **THEN** the prompts are not read again

#### Scenario: Cursor chats are unaffected

- **WHEN** a Cursor chat is harvested
- **THEN** it is recorded in `runtime.chats.cursor` as before

### Requirement: Harvesting the Claude Code sessions of the existing-chats window

At startup and whenever `variant.renameExistingDays` changes, the extension SHALL also harvest the followed Claude Code sessions whose first prompt was sent at or after the start of that window, with the same decision order, the cutoff after the variant is found and before the prompts are read. A session skipped for age SHALL be examined again by a later, wider window; a session that was harvested or has an emoji SHALL NOT be read again in the same session. The run SHALL log under `[harvest]` as the Cursor window does, with the field `editor` set to `claudeCode`.

#### Scenario: Old session inside the window

- **WHEN** the window is 3 days, session `s9` is titled `demo`, `demo` is active, its first prompt is 2 days old and its prompts hold `/vw-spec-start` and `/vw-spec-iterate`
- **THEN** `s9` is recorded at `iterate` in `runtime.chats.claudeCode` and titled `🔨 demo`

#### Scenario: Older than the window

- **WHEN** the first prompt of `s9` is 5 days old and the window is 3 days
- **THEN** nothing changes, and a window of 7 days later harvests it

### Requirement: Harvest lines carry the editor

Every `[harvest]` and `[phase]` line about a Claude Code session SHALL carry `editor="claudeCode"` and the session id as `chatId`; lines about Cursor chats SHALL be unchanged.

#### Scenario: Harvested line

- **WHEN** the prompts of session `s1`, titled `demo2`, hold `/vw-spec-start` and `/vw-spec-iterate`
- **THEN** the trace line is `[harvest] harvested title="demo2" chatId="s1" editor="claudeCode" skillRefs=2 highestSkill="vw-spec-iterate" phase="iterate"`

### Requirement: A setChatEmoji request for a Claude Code session is recorded

When the editor socket answers `setChatEmoji` (`variant-vscode/ipc-endpoint`) for the id of a Claude Code session (a session with a transcript in the config home), and the provider `Claude Code Extension` is enabled, the extension SHALL record the session as the request does for a Cursor chat: when the emoji is the emoji of a phase in the resolved `variant.phase.emoji` table and the resulting title, without its emoji and trailing digits, is the slug of an active variant, `chatPhase` of that variant SHALL run with that phase, `backfill`, no editor hook and the editor `claudeCode`, so the session is upserted into `runtime.chats.claudeCode`. A Cursor chat id SHALL still be recorded in `runtime.chats.cursor` and only while `Cursor/Grok Build IDE` is enabled. A failure of the recording SHALL be logged under `[phase]` and SHALL NOT change the response.

#### Scenario: Session marked by the CLI

- **WHEN** a client sends `setChatEmoji` with the id of session `s1` titled `demo` and 🔨, and the variant `demo` is active
- **THEN** the answer is `{"title":"🔨 demo"}` and `runtime.chats.claudeCode` of `demo` has `s1` at `iterate`

#### Scenario: Provider cleared

- **WHEN** `Claude Code Extension` is cleared and the request names a session
- **THEN** no transcript is written and nothing is recorded
