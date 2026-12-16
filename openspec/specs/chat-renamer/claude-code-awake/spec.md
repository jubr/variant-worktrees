# chat-renamer/claude-code-awake Specification

## Purpose
Holds the machine awake while a Claude Code session of this window is working, through the same `caffeinate` process and settings as Cursor chats, in VS Code and in Cursor.

## Requirements

### Requirement: A working Claude Code session counts as an active chat

With `awake.when` equal to `chatsActive`, the owning instance SHALL treat a Claude Code session as taking a turn while its live registry record (`chat-renamer-api/claude-code-sessions`) belongs to this window (entrypoint `claude-vscode`, cwd in or below an open workspace folder), its process is running, and its `status` is `busy` or `shell`. A session whose status is `idle`, `waiting` or absent SHALL NOT count: a session that waits for the user's answer to a permission request does not hold the machine. The registry SHALL be read when it changes (file events) and every 5 seconds. The result SHALL be combined with the other activity sources of the host as one signal: the machine is active when any source is active, and the grace delay, the single `caffeinate` process, `awake.cmd`, `awake.graceDelaySecs`, the startup probe and the logging requirements of `chat-renamer/awake` apply to it unchanged. An unreadable or missing registry SHALL leave this source idle and SHALL NOT throw. A session of another window, a terminal session and a session of a dead process SHALL NOT count. With the provider `Claude Code Extension` not enabled (`chat-renamer/providers`) this source SHALL be idle, and with `Cursor/Grok Build IDE` not enabled the Cursor activity inputs SHALL be idle. An instance that does not own renaming SHALL NOT start a process.

#### Scenario: Busy session holds the machine

- **WHEN** `awake.when` is `chatsActive`, `caffeinate` can be run, and a session of this window changes its status from `idle` to `busy`
- **THEN** one `caffeinate` process is running within one second of the registry write

#### Scenario: Shell counts

- **WHEN** the status of the only session is `shell`
- **THEN** the machine stays held

#### Scenario: Waiting for the user does not hold

- **WHEN** the status changes from `busy` to `waiting`
- **THEN** the source is idle and the grace delay starts

#### Scenario: Idle after the turn

- **WHEN** the status changes from `busy` to `idle` and `awake.graceDelaySecs` is 180
- **THEN** the process is killed 180 seconds later unless a session is active again

#### Scenario: Other window

- **WHEN** a session whose cwd is outside every open workspace folder is `busy`
- **THEN** the source is idle

#### Scenario: Dead process with a stale record

- **WHEN** a record says `busy` and its pid is not running
- **THEN** the source is idle

#### Scenario: Unreadable registry

- **WHEN** the `sessions` folder is missing
- **THEN** the source is idle and nothing is thrown

#### Scenario: Both sources

- **WHEN** a Cursor chat has finished its turn and a Claude Code session is `busy`
- **THEN** the machine is held

### Requirement: Hosts without Cursor's store do not poll it

When the host has neither Cursor's agent-host turn watcher nor Cursor's `state.vscdb` (an editor that is not Cursor), the owner SHALL NOT read Cursor's composer store and SHALL NOT log a read failure or a missing turn watcher above `trace`. The detection that the awake log reports SHALL name the sources that run (`claudeCode`, `agentHost`, `poll`).

#### Scenario: VS Code

- **WHEN** the extension starts in VS Code with `awake.when` `chatsActive`
- **THEN** no `read failed` line is written and the detection names `claudeCode` only

#### Scenario: Cursor

- **WHEN** the extension starts in Cursor with the Claude Code source on
- **THEN** the detection names `agentHost`, `poll` and `claudeCode`
