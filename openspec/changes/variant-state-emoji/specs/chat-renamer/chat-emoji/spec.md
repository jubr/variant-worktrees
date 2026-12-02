## Purpose

The editor command **Set chat emoji** that puts an emoji in front of a chat title, in Chat Renamer and in Variant Worktrees, so other extensions and the variant extension socket can mark chats through one command.

## ADDED Requirements

### Requirement: Set chat emoji command

Each host of the renamer SHALL register a command `setChatEmoji` under its command prefix (`chat-renamer.setChatEmoji`, `variant.setChatEmoji`) that takes a chat id and an emoji, puts the emoji on the title of that chat as the renamer's title rule says, and returns the resulting title. Like the other rename commands it SHALL be registered in every instance, return `false` with a warning when `enable` is off, and write one `info` log line with its arguments and result, or one `error` line when it fails. A failure SHALL reject the command with the message.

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
