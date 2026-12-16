# chat-renamer/claude-code-renaming Specification

## Purpose
Renames Claude Code sessions from their first prompt in VS Code and in Cursor, with the same rename requests, numbering and emoji as Cursor chats, without hooks and without Cursor's agent-host API.

## Requirements

### Requirement: The Claude Code source runs without Cursor's API

When the owning instance has the provider `Claude Code Extension` enabled (`chat-renamer/providers`) and renaming enabled (`enable` is not false), it SHALL follow the Claude Code sessions of this window (`chat-renamer-api/claude-code-sessions`). A session belongs to this window when its registry `entrypoint` is `claude-vscode` and its `cwd` is, or lies below, one of the open workspace folders. The source SHALL NOT need Cursor's private API, SHALL NOT need the Claude Code extension to be listed by the editor, SHALL NOT install a hook or write a `hooks.json`, a Claude `settings.json` or any file except the transcript title line, and SHALL run in addition to the Cursor trigger when the host has that API. A host without workspace folders SHALL follow no session. The source SHALL log under the category `claude-code` that it started, with the config home, and SHALL log once at `info` when no `sessions` folder exists there.

#### Scenario: VS Code without Cursor

- **WHEN** the editor is VS Code, `Claude Code Extension` is enabled and a Claude Code session of the workspace starts
- **THEN** the session is followed and no warning about Cursor's API is shown or logged above `info`

#### Scenario: Cursor with both

- **WHEN** the editor is Cursor and both a Cursor chat and a Claude Code session of the workspace start with rename requests
- **THEN** both are renamed, each by its own source

#### Scenario: Other workspace

- **WHEN** a session's `cwd` is outside every open workspace folder
- **THEN** the session is not followed

#### Scenario: Terminal session

- **WHEN** a session's `entrypoint` is `cli`
- **THEN** the session is not followed

#### Scenario: Switched off

- **WHEN** `Claude Code Extension` is not in `providers.enabled`
- **THEN** no session is followed and nothing is written to a transcript

### Requirement: The first prompt of a new session renames it

On the first prompt of a followed session, the renamer SHALL decide as for a Cursor chat (`chat-renamer/chat-renaming`): it SHALL rename only when the prompt carries a timestamp later than the moment the source started and not more than 30 seconds old, SHALL read at most `titleEventPromptLines` lines of the prompt, SHALL treat a slash command and an activation pattern as `chat-renamer-api/chat-rename-requests` does, and SHALL leave a malformed request alone with a logged reason. The title SHALL be numbered against the titles of the other followed sessions that are listed in the registry and of the sessions open in Claude Code panel tabs of this window, as Cursor titles are numbered against open chats. The tabs SHALL be read, best effort and read-only, from the workspace state the Claude Code extension keeps in the editor's workspace database (`panelTabSessions`); an unreadable database SHALL leave only the registry titles and SHALL NOT stop the rename. The title SHALL be written as the `custom-title` line of the transcript. A session whose title already has the requested base SHALL NOT be written again. Later prompts and title changes of the session SHALL be ignored. A failed write SHALL be logged at `error` and SHALL NOT stop the source.

#### Scenario: Pattern prompt renames a new session

- **WHEN** a session starts after the source and its first prompt is the slash command `/vw-spec-start abc`
- **THEN** its transcript gets a `custom-title` line `abc`
- **AND** one `info` line under `claude-code` names the session, the reason and the title

#### Scenario: Second session with the same base

- **WHEN** a session titled `abc` is listed and a new session's first prompt is `/vw-spec-start abc`
- **THEN** the new session is titled `abc2`

#### Scenario: Open tab without a process

- **WHEN** a Claude Code panel tab titled `abc` is open, its process is not listed, and a new session's first prompt is `/vw-spec-start abc`
- **THEN** the new session is titled `abc2`

#### Scenario: Workspace database unreadable

- **WHEN** the workspace database cannot be read
- **THEN** the title is numbered against the registry titles only and the rename still happens

#### Scenario: Session from before startup

- **WHEN** a session whose first prompt is older than the source's start gets its first title event
- **THEN** it is not renamed by this requirement

#### Scenario: Prompt too old

- **WHEN** the first prompt was submitted 40 seconds before it was read
- **THEN** the session is not renamed

#### Scenario: Ordinary prompt

- **WHEN** the first prompt is `fix the build`
- **THEN** nothing is written

#### Scenario: Already titled

- **WHEN** the session already has a `custom-title` `abc` and the requested title is `abc`
- **THEN** nothing is written

#### Scenario: Write fails

- **WHEN** the transcript cannot be appended to
- **THEN** one `error` line is logged and the next session is still handled

### Requirement: Existing Claude Code sessions are renamed within the day window

With `renameExistingDays` above 0, the source SHALL, at startup after the same delay as for Cursor chats and when that setting changes, consider the sessions of the transcripts below `projects` whose cwd is in this window's workspace folders and whose first prompt was submitted within that many days, and SHALL rename each as the first prompt of a new session does, without the 30-second rule, numbered by creation order as existing Cursor chats are (`chat-renamer-api/chat-rename-requests`). A session whose first prompt is unreadable or older than the window SHALL be left alone and examined again by a later, wider window. With `renameExistingDays` 0 nothing SHALL be scheduled. A run SHALL log one `debug` line under `claude-code` with the number of sessions listed, renamed and skipped, and the time it took.

#### Scenario: Old session inside the window

- **WHEN** the window is 7 days and a session of this workspace has the first prompt `/vw-spec-start abc` from 2 days ago and no title of that base
- **THEN** it is titled `abc`

#### Scenario: Outside the window

- **WHEN** the first prompt is 9 days old
- **THEN** nothing is written, and a window of 14 days later renames it

#### Scenario: Off

- **WHEN** `renameExistingDays` is 0
- **THEN** no run is scheduled and no transcript is read
