# chat-renamer/chat-emoji Specification

## Purpose

The editor command **Set chat emoji** that puts an emoji in front of a chat title, in Chat Renamer and in Variant Worktrees, so other extensions and the variant extension socket can mark chats through one command.


## Requirements

### Requirement: Set chat emoji command

Each host of the renamer SHALL register a command `setChatEmoji` under its command prefix (`chat-renamer.setChatEmoji`, `variant.setChatEmoji`) that takes a chat id and an emoji, puts the emoji on the title of that chat as the renamer's title rule says, and returns the resulting title. Like the other rename commands it SHALL be registered in every instance, return `false` with a warning when `enable` is off, and write one log line with its arguments and result, at `debug` when the editor socket runs it for the CLI and at `trace` otherwise, or one `error` line when it fails. A failure SHALL reject the command with the message. The line SHALL NOT name the caller.

#### Scenario: Marked

- **WHEN** `chat-renamer.setChatEmoji` runs with `c1` and 🧪 and chat `c1` is titled `demo`
- **THEN** the chat is titled `🧪 demo` and the command returns that title

#### Scenario: Replaced

- **WHEN** it runs with `c1` and 🔨 and the chat is titled `▶️ demo`
- **THEN** the chat is titled `🔨 demo`

#### Scenario: Renaming off

- **WHEN** the setting `enable` is `false`
- **THEN** the command returns `false`, shows a warning that chat renaming is off, and renames nothing

#### Scenario: Both hosts

- **WHEN** Chat Renamer and Variant Worktrees are loaded in one editor
- **THEN** `chat-renamer.setChatEmoji` and `variant.setChatEmoji` are both registered

#### Scenario: Trace from the palette

- **WHEN** the command runs from the palette
- **THEN** one `trace` line names the arguments and the result

#### Scenario: Debug from the CLI

- **WHEN** the editor socket runs it for the CLI
- **THEN** one `debug` line names the arguments and the result, and no `trace` line does

#### Scenario: Failure

- **WHEN** the chat is not listed
- **THEN** the command rejects with a message naming the chat and one `error` line is logged

### Requirement: The host follows title events

`registerChatRenamer` SHALL accept a callback `onTitleEvent` that the renamer calls with `{sessionId, title}` for every chat title event it receives, including the events Cursor sends for chats it loads at startup, whatever the renamer decided about the chat, and only for the instance that owns the trigger while renaming is on and the trigger is `titleEvent`, the one that listens to title events. A callback that throws or rejects SHALL be logged and SHALL NOT affect renaming or other callbacks.

#### Scenario: Callback called

- **WHEN** the renamer owns the trigger and Cursor reports the title `demo` of chat `c1`
- **THEN** `onTitleEvent` is called with `{sessionId: "c1", title: "demo"}`

#### Scenario: Idle instance

- **WHEN** this instance stays idle because another extension owns renaming
- **THEN** `onTitleEvent` is never called

#### Scenario: Failing callback

- **WHEN** `onTitleEvent` rejects
- **THEN** one `error` line is logged and the chat is still handled as before

### Requirement: The host follows the existing-chats window

`registerChatRenamer` SHALL accept a callback `onExistingChats`. Every run of the existing-chats feature (at startup, when `renameExistingDays` changes, and by command) that is not off SHALL, after its renames, list Cursor's session catalog again and call the callback once with the listed chats `{sessionId, title?}` and the window of that run: `notBeforeMs` and `startedAtMs`, the same values the run renames by, the `days` of the setting, and the `trigger`. A run with `renameExistingDays` 0 SHALL NOT call it. A failure of the callback or of the listing SHALL be logged as one `error` line and SHALL NOT change the outcome of the run.

#### Scenario: Startup run

- **WHEN** the renamer starts with `renameExistingDays` 3 and the catalog lists two chats
- **THEN** `onExistingChats` is called once with both chats, `days` 3, `trigger` `startup` and `notBeforeMs` three days before `startedAtMs`

#### Scenario: Setting changed

- **WHEN** `renameExistingDays` changes from 3 to 7 while the editor runs
- **THEN** `onExistingChats` is called again with `days` 7 and `trigger` `setting changed`

#### Scenario: Off

- **WHEN** `renameExistingDays` is 0
- **THEN** `onExistingChats` is not called

#### Scenario: Chats are listed after the renames

- **WHEN** the run renames chat `c1` from `AI 1` to `abc`
- **THEN** the chat the callback receives for `c1` is titled `abc`
