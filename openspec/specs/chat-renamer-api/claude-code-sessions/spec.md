# chat-renamer-api/claude-code-sessions Specification

## Purpose
Reads the state the Claude Code extension and its CLI leave on disk, and writes a session title the way the extension does, so a host learns of sessions, their prompts, titles and activity without hooks, without a Claude Code API and without Cursor's private API.

## Requirements

### Requirement: The Claude Code config home is resolved

The config home SHALL be the first of: the non-blank value `CLAUDE_CONFIG_DIR` of the `claudeCode.environmentVariables` editor setting (a list of `{name, value}`), the non-blank environment variable `CLAUDE_CONFIG_DIR`, and `.claude` in the user's home folder. A relative value SHALL be resolved against the home folder. The live session registry SHALL be the folder `sessions` and the transcripts SHALL be the folder `projects`, both below the config home.

#### Scenario: Default

- **WHEN** neither the setting nor the environment names a config home
- **THEN** the config home is `.claude` in the home folder

#### Scenario: Setting wins over the environment

- **WHEN** the setting `claudeCode.environmentVariables` holds `CLAUDE_CONFIG_DIR=/a` and the environment holds `/b`
- **THEN** the config home is `/a`

#### Scenario: Blank value

- **WHEN** the environment variable is set to white space
- **THEN** it is ignored

### Requirement: The live session registry lists running sessions

`readClaudeSessions` SHALL list the records `sessions/<pid>.json` of the config home whose file name is a canonical decimal pid, whose process is running, and whose content is JSON of at most 256 KiB with a non-empty string `sessionId`. Each record SHALL carry `pid`, `sessionId`, `cwd`, `entrypoint` (for example `claude-vscode` or `cli`), `kind`, `name`, `status`, `startedAt` and `updatedAt` when they are present and of the right type. `status` SHALL be one of `busy`, `shell`, `idle` and `waiting`; any other value SHALL leave it absent. A file that is unreadable, not JSON, too large or has no session id, a pid that is not running, and a missing or unreadable `sessions` folder SHALL be skipped without an error.

#### Scenario: Running session

- **WHEN** `sessions/4242.json` holds `{"pid":4242,"sessionId":"s1","cwd":"/w","entrypoint":"claude-vscode","status":"busy"}` and pid 4242 is running
- **THEN** the list holds one record with that session id, cwd, entrypoint and status `busy`

#### Scenario: Dead process

- **WHEN** the pid of a record is not running
- **THEN** the record is not listed

#### Scenario: Unknown status

- **WHEN** a record has the status `compacting`
- **THEN** it is listed with no status

#### Scenario: Missing folder

- **WHEN** the config home has no `sessions` folder
- **THEN** the list is empty and nothing is thrown

### Requirement: A transcript is found by session id

A session's transcript SHALL be `projects/<project>/<sessionId>.jsonl` below the config home, where `<project>` is the session's cwd with every character that is not a letter or digit replaced by `-`. When that file does not exist, the first file of that name in any other folder of `projects` SHALL be used. A session id that is not a plain id (letters, digits, `-`, `_`) SHALL have no transcript. A missing transcript SHALL give `undefined` and never throw.

#### Scenario: Project folder of the cwd

- **WHEN** the cwd is `/Users/me/app` and `projects/-Users-me-app/s1.jsonl` exists
- **THEN** that file is the transcript of `s1`

#### Scenario: Relocated session

- **WHEN** the file is in another folder of `projects`
- **THEN** that file is the transcript

#### Scenario: Unsafe id

- **WHEN** the session id is `../x`
- **THEN** there is no transcript and no file outside `projects` is read

### Requirement: Prompts and titles are read from the transcript

A transcript line is a JSON object; a line that is not JSON SHALL be skipped. A user prompt SHALL be a line of `type` `user` that is not meta (`isMeta`) and not a sidechain (`isSidechain`), whose `message.content` is a string or a list of `text` blocks, and whose text is not empty after the removal of `<system-reminder>` blocks. A slash command typed by the user, stored as `<command-name>/name</command-name>` with an optional `<command-args>…</command-args>` (and a `<command-message>` that is ignored), SHALL read as `/name` followed by a space and the arguments, or `/name` alone. The first prompt SHALL be the first user prompt, with `submittedAtMs` from its `timestamp` when that parses. The title of a session SHALL be the last `customTitle` of a line of `type` `custom-title`, else the last `aiTitle` of a line of `type` `ai-title`, else none. An unreadable transcript SHALL give no prompt, no prompts and no title, and never throw.

#### Scenario: First prompt of a plain message

- **WHEN** the first user line holds the text `fix the build` at `2026-12-14T10:00:00Z`
- **THEN** the first prompt is `fix the build` submitted at that time

#### Scenario: Slash command

- **WHEN** the first user line holds `<command-message>vw-spec-start</command-message><command-name>/vw-spec-start</command-name><command-args>abc</command-args>`
- **THEN** the first prompt is `/vw-spec-start abc`

#### Scenario: Meta and sidechain lines are skipped

- **WHEN** a meta line, a sidechain line and a line holding only a system reminder come before a user line holding `hello`
- **THEN** the first prompt is `hello`

#### Scenario: Custom title wins

- **WHEN** the transcript holds an `ai-title` `A`, then a `custom-title` `B`, then an `ai-title` `C`
- **THEN** the title is `B`

#### Scenario: Unreadable transcript

- **WHEN** the file cannot be read
- **THEN** there is no prompt and no title and nothing is thrown

### Requirement: A title is written as a custom-title line

`writeClaudeTitle` SHALL append to the end of the session's transcript one line `{"type":"custom-title","sessionId":<id>,"customTitle":<title>}` followed by a newline, the same entry the Claude Code extension writes when the user renames a session. It SHALL trim the title, SHALL refuse an empty title and a title that holds a line break, SHALL NOT change any existing line, and SHALL NOT create a transcript. It SHALL answer `skipped` when the session has no transcript.

#### Scenario: Append

- **WHEN** the title `abc` is written for a session with a transcript of three lines
- **THEN** the file has a fourth line, the `custom-title` entry for `abc`, and the first three lines are unchanged
- **AND** the title of the session is `abc`

#### Scenario: No transcript

- **WHEN** the session has no transcript
- **THEN** the answer is `skipped` and no file is created

#### Scenario: Empty title

- **WHEN** the title is white space
- **THEN** the write fails and the file is unchanged

### Requirement: Session changes are delivered as events

`watchClaudeSessions` SHALL deliver four events for the sessions of the registry: `started` when a session id appears that was not listed before, `prompt` when the first prompt of a listed session becomes readable (with the prompt), `status` when the status of a listed session changes (with the old and the new status), and `title` when the title of a listed session changes or appears (with the title). It SHALL watch the registry folder and the transcripts of the listed sessions with file system events, SHALL also poll every 5 seconds so that a missed event is delivered at the next poll, and SHALL coalesce a burst of file events into one read. It SHALL NOT deliver the sessions that exist when it starts as `started`; it SHALL deliver them as a snapshot, and their titles and statuses SHALL only be reported when they later change, and `prompt` SHALL be delivered only for a session whose first prompt was not readable when the watch first saw it. A read error SHALL be reported to the caller's error callback and SHALL NOT stop the watch. Disposing it SHALL stop every watcher and timer.

#### Scenario: New session

- **WHEN** a record with session id `s2` appears in the registry
- **THEN** one `started` event names `s2` with its cwd and entrypoint

#### Scenario: First prompt appears

- **WHEN** `s2` is listed and its transcript gets its first user line `/vw-spec-start abc`
- **THEN** one `prompt` event names `s2`, the text `/vw-spec-start abc` and its submission time

#### Scenario: Status change

- **WHEN** the record of `s1` changes from `idle` to `busy`
- **THEN** one `status` event names `s1`, `idle` and `busy`

#### Scenario: Title appears

- **WHEN** a line `{"type":"ai-title","aiTitle":"Fix the build"}` is appended to the transcript of `s1`
- **THEN** one `title` event names `s1` and `Fix the build`

#### Scenario: Existing sessions are a snapshot

- **WHEN** the watch starts while `s1` is listed and titled
- **THEN** no `started`, `prompt` or `title` event names `s1`, and the snapshot lists it

#### Scenario: Missed file event

- **WHEN** the file system reports nothing and the registry changes
- **THEN** the change is delivered within the next poll

#### Scenario: Dispose

- **WHEN** the watch is disposed
- **THEN** no watcher or timer remains and no later event is delivered
