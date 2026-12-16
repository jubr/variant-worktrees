# chat-renamer/claude-code-commands Specification

## Purpose
Makes the rename commands and the chat emoji of the renamer work on Claude Code sessions, in VS Code and in Cursor, so a session can be renamed and marked by hand and by the variant tools the way a Cursor chat is.

## Requirements

### Requirement: The rename commands take Claude Code sessions

The commands `renameChat`, `renameChatFromPrompt` and `setChatEmoji` of every host (`chat-renamer.*`, `variant.*`) SHALL act on a Claude Code session when the provider `Claude Code Extension` is enabled (`chat-renamer/providers`) and the id they are given is the id of a session with a transcript in the Claude Code config home (`chat-renamer-api/claude-code-sessions`). Any other id SHALL be handled as a Cursor chat, as before. For a session:

- `renameChat(id, title)` SHALL append the title as a `custom-title` line, unnumbered, as for a Cursor chat.
- `renameChatFromPrompt(id, prompt)` SHALL apply the activation patterns and the numbering of `chat-renamer-api/chat-rename-requests`, numbered against the other sessions of this window listed in the registry and the open Claude Code tabs (`chat-renamer/claude-code-renaming`), and write the title as a `custom-title` line.
- `setChatEmoji(id, emoji)` SHALL put the emoji in front of the session's title as the title rule of `chat-renamer/chat-emoji` says, by appending a `custom-title` line, and SHALL return the resulting title. A session without a title SHALL fail with a message naming the session; a title that already has the emoji SHALL write nothing and return the title.

The session SHALL NOT have to belong to this window, so that the command can name any session of the config home. The commands SHALL return `false` with the warning of `chat-renamer/chat-emoji` when `enable` is off, SHALL log as they do for Cursor chats, and SHALL reject with a message naming the session when the write fails. With the provider not enabled the id SHALL be handled as a Cursor chat, and fail there when Cursor does not list it.

#### Scenario: Set chat emoji on a session

- **WHEN** `setChatEmoji` runs with the id of a Claude Code session titled `demo` and 🔨
- **THEN** its transcript gets a `custom-title` line `🔨 demo` and the command returns `🔨 demo`

#### Scenario: Emoji replaced

- **WHEN** the session is titled `▶️ demo` and `setChatEmoji` runs with 🧪
- **THEN** the title becomes `🧪 demo`

#### Scenario: Explicit title

- **WHEN** `renameChat` runs with the id of a session and `abc` while another session is titled `abc`
- **THEN** the session is titled `abc`

#### Scenario: Title from a prompt

- **WHEN** `renameChatFromPrompt` runs with the id of a session and `/vw-spec-start abc` while another session is titled `abc`
- **THEN** the session is titled `abc2`

#### Scenario: Not a session

- **WHEN** `setChatEmoji` runs with an id that has no transcript
- **THEN** it is handled as a Cursor chat, and fails as one that Cursor does not list does

#### Scenario: Provider cleared

- **WHEN** `Claude Code Extension` is not in `providers.enabled` and `setChatEmoji` runs with the id of a session
- **THEN** no transcript is written

#### Scenario: Renaming off

- **WHEN** `enable` is `false`
- **THEN** each command returns `false`, shows the warning that renaming is off, and writes nothing

### Requirement: Rename active chat finds a Claude Code session

`renameActiveChat` SHALL rename the active Claude Code session when the provider `Claude Code Extension` is enabled and either the host has no Cursor session catalog (VS Code) or Cursor reports no chat to rename (no selected chat and an empty catalog). The active session SHALL be the session of the registry that belongs to this window (`chat-renamer/claude-code-renaming`) and has the newest `updatedAt`, the first listed winning a tie. The command SHALL read its first prompt from the transcript and decide as for a Cursor chat: the same request, numbering and same-base rules, no 30-second limit, no `titleEventPromptLines` limit, and it SHALL run when `renameExistingDays` is 0. When no session can be found or its first prompt holds no rename request, the command SHALL NOT rename and SHALL tell the user why, as `chat-renamer/chat-renaming` requires. In Cursor, a Cursor chat that is found SHALL win over a Claude Code session.

#### Scenario: VS Code

- **WHEN** the editor is VS Code, one session of this window has the first prompt `/vw-spec-start abc` and no title of that base, and the command runs
- **THEN** the session is titled `abc`

#### Scenario: Newest session

- **WHEN** two sessions of this window are listed and the second was updated later
- **THEN** the second is examined

#### Scenario: No session

- **WHEN** the registry lists no session of this window
- **THEN** nothing is renamed and the user is told that no chat was found

#### Scenario: No rename request

- **WHEN** the first prompt of the session is `fix the build`
- **THEN** nothing is written and the user is told `no rename request`

#### Scenario: Cursor chat wins

- **WHEN** the editor is Cursor and Cursor reports a selected chat
- **THEN** that chat is renamed and no transcript is written

### Requirement: Rename Existing Chats includes Claude Code sessions

The command `renameExistingChats` SHALL also run the existing-sessions pass of `chat-renamer/claude-code-renaming` when the provider `Claude Code Extension` is enabled, ignoring the record of examined sessions and obeying `renameExistingDays`, and SHALL add the sessions it renamed, examined and failed to the counts it shows the user. With the setting 0 it SHALL tell the user as it does for Cursor chats. With only one provider enabled it SHALL run only that provider's pass.

#### Scenario: Command in VS Code

- **WHEN** the editor is VS Code, a session of this window from two days ago holds `/vw-spec-start abc`, it was examined before, and the command runs
- **THEN** the session is examined again and titled `abc`
- **AND** the message counts it as renamed

#### Scenario: Setting 0

- **WHEN** `renameExistingDays` is 0
- **THEN** no transcript is read and the user is told that `<section>.renameExistingDays` is 0

#### Scenario: Provider cleared

- **WHEN** `Claude Code Extension` is cleared
- **THEN** the command runs the Cursor pass only
