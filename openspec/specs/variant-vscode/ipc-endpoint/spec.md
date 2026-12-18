# variant-vscode Specification

## Purpose

The extension hosts the project Unix socket for requests that need the editor. Lifecycle commands stay in `variant-api`.

## Requirements

### Requirement: Activation binds the resolved socket

When the extension activates, it SHALL listen for the workspace folder on the first path of its socket path list that binds: `{resolveMainVscodeDir}/vw.sock`, else the fallback paths of that list in order. Distinct socket path lists SHALL each get a listener. Repeated resolutions of one list SHALL share one listener. When no workspace folder is open, it SHALL NOT create a socket. A path that was skipped SHALL be visible in the Variant Worktrees log channel as a warning, and a list where no path binds SHALL be visible there as an error; a bind failure SHALL NOT pass silently.

#### Scenario: Worktree workspace in a symlink container

- **WHEN** the extension activates with workspace folder `/work/vw/_v-lib-ipc` in the linked checkout layout
- **THEN** a listener accepts connections on `/work/vw/variant-worktrees/.vscode/vw.sock`
- **AND** `/work/vw/_v-lib-ipc/.vscode/vw.sock` is absent

#### Scenario: Main checkout workspace

- **WHEN** the extension activates with workspace folder `/work/vw/variant-worktrees` in the linked checkout layout
- **THEN** a listener accepts connections on `/work/vw/variant-worktrees/.vscode/vw.sock`

#### Scenario: Single-repo workspace

- **WHEN** the extension activates with workspace folder `/work/_v-lib-ipc` in the single-repo layout
- **THEN** a listener accepts connections on `/work/.vscode/vw.sock`

#### Scenario: Two folders, one socket path

- **WHEN** the extension activates with workspace folders `/work/vw` and `/work/vw/variant-worktrees` and both resolve to `/work/vw/variant-worktrees/.vscode/vw.sock`
- **THEN** one listener accepts connections on that path

#### Scenario: Path too long for the operating system

- **WHEN** the extension activates for a workspace whose `{resolveMainVscodeDir}/vw.sock` is longer than the operating system allows for a socket path
- **THEN** a listener accepts connections on the first fallback path of the list that binds
- **AND** the Variant Worktrees log channel has one warning that names the skipped path and the path tried next

#### Scenario: No path binds

- **WHEN** the extension activates and no path of the list can be bound
- **THEN** the Variant Worktrees log channel has one error that names every path tried
- **AND** the activation still completes

#### Scenario: No workspace folder

- **WHEN** the extension activates with no workspace folder
- **THEN** it does not create `.vscode/vw.sock`

### Requirement: Lifecycle commands are not handled here

The extension's socket SHALL NOT execute `config`, `create`, `list`, `provision`, `up`, `down`, `watch`, or `implode`. A socket request with one of those names SHALL fail and SHALL NOT call `variant-api`. This restriction applies to requests that arrive on the socket only: the extension's own views MAY call `variant-api` in-process for `list`, `watch`, `down` and `implode`, and those calls SHALL NOT be reachable from the socket.

#### Scenario: Create is refused

- **WHEN** a client sends `{"name":"create","args":{"slug":"test-feature"}}` to the extension socket
- **THEN** the response line has a non-empty `error.message`
- **AND** `variant-api` create does not run

#### Scenario: List is refused

- **WHEN** a client sends `{"name":"list","args":{}}` to the extension socket
- **THEN** the response line has a non-empty `error.message`
- **AND** `variant-api` list does not run

#### Scenario: Implode is refused

- **WHEN** a client sends `{"name":"implode","args":{"slug":"test-feature"}}` to the extension socket
- **THEN** the response line has a non-empty `error.message`
- **AND** `variant-api` implode does not run

#### Scenario: Watch is refused

- **WHEN** a client sends `{"name":"watch","args":{}}` to the extension socket
- **THEN** the response line has a non-empty `error.message`
- **AND** `variant-api` watch does not run

#### Scenario: View actions do not use the socket

- **WHEN** a person presses play on a variant in the Variants view
- **THEN** the extension runs the watch in-process and the socket is not involved
- **AND** a socket request named `watch` still fails

### Requirement: Deactivation removes sockets this activation bound

When the extension deactivates, it SHALL remove each socket file bound during that activation, at whichever path of the list it bound, and deactivation SHALL complete even when a client still holds an open connection to that socket. It SHALL leave a socket that this activation failed to bind because another listener already owns it.

#### Scenario: Deactivate unlinks the socket

- **WHEN** the extension activated for `/work/vw/variant-worktrees` and then deactivates
- **THEN** `/work/vw/variant-worktrees/.vscode/vw.sock` is gone

#### Scenario: Deactivate unlinks the fallback socket

- **WHEN** the extension activated and bound a fallback path of its list and then deactivates
- **THEN** that file is gone

#### Scenario: Deactivate with a connected client

- **WHEN** the extension activated for `/work/vw/variant-worktrees`, a client holds a connection open to its socket, and the extension then deactivates
- **THEN** deactivation completes
- **AND** `/work/vw/variant-worktrees/.vscode/vw.sock` is gone

#### Scenario: Live foreign socket survives deactivation

- **WHEN** another listener already owns `/work/.vscode/vw.sock`, this activation does not take it over, and the extension then deactivates
- **THEN** that socket file remains and still accepts connections

### Requirement: Log request writes the channel

A socket request named `log` SHALL NOT be refused as a lifecycle command or as an unsupported editor request. `args.level` SHALL be `trace`, `debug`, `info`, `warn`, or `error`, and `args.message` SHALL be a string. The extension SHALL write that event to the Variant Worktrees log channel at that level, using the same channel text as an in-process event with that message, step, and slug. When `args.origin` is `cli`, `mcp`, or `ui`, the channel text SHALL end with ` @cli`, ` @mcp`, or ` @ui`. Any other origin SHALL be ignored and SHALL add no suffix. The channel text SHALL NOT contain `cmd=`, ` [cli]`, ` [mcp]`, or ` [ui]`. The response SHALL NOT have an error. `step`, `slug`, and `origin` MAY be omitted. A request whose level or message is missing or invalid SHALL respond with a non-empty `error.message` and SHALL NOT write a channel line for that request.

#### Scenario: Info event is written

- **WHEN** a client sends `{"name":"log","args":{"level":"info","message":"+\"mise install\"","step":"create","slug":"add-auth"}}` to the extension socket
- **THEN** the Variant Worktrees channel receives that event at info as `<add-auth> [create] +"mise install"`
- **AND** the line does not contain `cmd=`
- **AND** the response line has no `error`

#### Scenario: CLI and MCP origins are marked

- **WHEN** a client sends a log request whose origin is `cli` or `mcp` and whose message is `ready`
- **THEN** the channel line is `ready @cli` or `ready @mcp`
- **AND** the line does not end with ` [cli]` or ` [mcp]`

#### Scenario: UI origin is marked

- **WHEN** a client sends a log request whose origin is `ui` and whose message is `watch`
- **THEN** the channel line is `watch @ui`
- **AND** the line does not contain ` [ui]`

#### Scenario: Invalid log is refused

- **WHEN** a client sends `{"name":"log","args":{}}` to the extension socket
- **THEN** the response line has a non-empty `error.message`
- **AND** the Variant Worktrees channel gains no line for that request

### Requirement: Activation lists the long version

The first info line on the Variant Worktrees channel SHALL still be `activating variant-worktrees (<host> <editor version>)`. The next info entry SHALL be the same long text `variant --version` prints on a terminal: the version token, the parenthetical, the cursive banner, a blank line, and the platform and repository URL. That entry SHALL contain no ANSI color. A package version that already ends with the variant suffix SHALL NOT be suffixed twice.

#### Scenario: Activation log

- **WHEN** the extension activates
- **THEN** the first info line is `activating variant-worktrees (Cursor <editor version>)`
- **AND** the next info entry starts with the package version, contains the cursive drawing and the GitHub URL, and contains no ANSI escape

### Requirement: Set chat emoji request

The socket SHALL answer the request `setChatEmoji` with `args` `chatId` and `emoji`, both strings, by running the embedded renamer's `setChatEmoji` command with them and answering `{"title":"<resulting title>"}`. Missing or non-string arguments, a renamer that is switched off, and a failure of the command SHALL produce an error response with a non-empty message. After the title is written, the extension SHALL record the chat like the harvest of `variant-vscode/chat-phase-harvest` does: when the emoji is the emoji of a phase in the resolved `variant.phase.emoji` table and the resulting title, without its emoji and trailing digits, is the slug of an active variant, `chatPhase` of that variant SHALL run with that phase and `backfill` and no editor hook, so the chat is upserted into `runtime.chats.cursor` and `runtime.phase` becomes the highest. An emoji that is no phase emoji, or a title that names no active variant, SHALL record nothing. A failure of the recording SHALL be logged and SHALL NOT change the response. `setChatEmoji` is not a lifecycle command: it SHALL NOT start or stop a variant.

#### Scenario: Request marks the chat

- **WHEN** a client sends `{"name":"setChatEmoji","args":{"chatId":"c1","emoji":"🔨"}}` and chat `c1` is titled `demo`
- **THEN** the chat is titled `🔨 demo` and the response line is `{"title":"🔨 demo"}`

#### Scenario: Missing argument

- **WHEN** the request has no `emoji`
- **THEN** the response has a non-empty `error.message` and no chat is renamed

#### Scenario: Renamer off

- **WHEN** chat renaming is switched off and the request arrives
- **THEN** the response has an `error.message` that says chat renaming is off

#### Scenario: Request records the chat

- **WHEN** the request `{"chatId":"c1","emoji":"🔨"}` is answered with the title `🔨 demo2`, `🔨` is the emoji of `iterate` and `demo` is an active variant
- **THEN** `runtime.chats.cursor` of `demo` holds `c1` at phase `iterate`, and `runtime.phase` is at least `iterate`
- **AND** no second title edit is made

#### Scenario: Not a phase emoji

- **WHEN** the emoji is `🎉`, which no phase uses
- **THEN** the chat is titled and nothing is recorded

#### Scenario: Recording fails

- **WHEN** the state file cannot be written
- **THEN** the response still carries the title and one `[phase]` error line is logged

#### Scenario: Not a lifecycle command

- **WHEN** the request `setChatEmoji` is handled
- **THEN** no `variant-api` lifecycle operation runs

#### Scenario: Title emoji ignored

- **WHEN** `variant.phase.titleEmoji` is `ignore` in the `variants.yaml` of the project and the request `setChatEmoji` arrives
- **THEN** the response has an `error.message` that says title emoji edits are ignored by `variant.phase.titleEmoji`
- **AND** no chat is renamed

### Requirement: A list invocation is not written

The Variant Worktrees channel SHALL NOT write a log event whose message is `list` or starts with `list `, from the CLI, from MCP, or with no origin. Other messages, including `listed variants`, SHALL still be written.

#### Scenario: Hidden from either origin

- **WHEN** a log request carries the message `list` or `list --verbose` and the origin `cli` or `mcp`
- **THEN** the channel has no line for that message
- **AND** a log request whose message is `listed variants` is still written
