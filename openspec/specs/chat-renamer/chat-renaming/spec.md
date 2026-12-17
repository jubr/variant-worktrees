# chat-renamer Specification

## Purpose

Defines when the chat renamer extension renames a Cursor chat: its triggers, that it acts only on chats created while the editor runs, that only one instance acts, and how a host extension embeds it. Experimental; relies on private Cursor internals.

## Requirements

### Requirement: Title event trigger

With setting `trigger` equal to `titleEvent` (the default), the renamer SHALL listen for Cursor's chat catalog title change event when the host provides it. On the first title event of a chat it SHALL read that chat's first prompt from Cursor's on-disk store and rename the chat when the prompt holds a rename request. Later title events of the same chat SHALL be ignored. A malformed request SHALL be logged and SHALL NOT rename. When the host does not provide that event and is not Cursor (such as VS Code), the renamer SHALL NOT fail its trigger setup, SHALL NOT show a warning, SHALL log one `info` line that the Cursor title event is not available, and SHALL leave the Cursor trigger off; the Claude Code source (`chat-renamer/claude-code-renaming`) SHALL NOT be affected. A Cursor build that lacks the event is a failure: the setup SHALL log an `error` and show a warning message, as before, and the Claude Code source SHALL still run.

#### Scenario: Pattern prompt renames a new chat

- **WHEN** a chat is created with the first prompt `/vw-spec-start abc` and Cursor reports its title
- **THEN** the chat is renamed `abc`

#### Scenario: Later title change is ignored

- **WHEN** the same chat reports a second title
- **THEN** no rename happens

#### Scenario: Host without the event

- **WHEN** the extension starts in VS Code, where `cursor.onDidChangeAgentHostSessionCatalogTitle` does not exist
- **THEN** no warning message is shown and nothing is logged above `info` for the missing event
- **AND** the setup resolves and the Claude Code source runs

#### Scenario: Cursor build without the event

- **WHEN** the extension starts in Cursor and `cursor.onDidChangeAgentHostSessionCatalogTitle` does not exist
- **THEN** one `error` line is logged and one warning message names the missing event

### Requirement: The title event trigger renames only chats created while the editor runs

The title event trigger SHALL rename a chat only when its first prompt carries a timestamp, the timestamp is later than the moment the renamer started listening, and it is no more than 30 seconds old. A chat whose first prompt cannot be read, or has no timestamp, SHALL be left alone. The renamer SHALL NOT parse the title text as a fallback. Chats that existed before startup are handled only by the existing-chats requirement below.

#### Scenario: Existing chats reported at load

- **WHEN** Cursor reports title events for chats whose first prompts were submitted before the renamer started
- **THEN** none of them is renamed

#### Scenario: Prompt too old

- **WHEN** a chat's first prompt was submitted more than 30 seconds ago and later reports its first title event
- **THEN** it is not renamed

#### Scenario: Unreadable first prompt

- **WHEN** the first prompt of a reported chat cannot be read
- **THEN** it is not renamed

#### Scenario: Fresh chat inside the window

- **WHEN** a chat's first prompt was submitted after the renamer started and 5 seconds ago
- **THEN** it is renamed when the prompt holds a rename request

### Requirement: Hook trigger

With `trigger` equal to `hook`, the renamer SHALL install a `beforeSubmitPrompt` hook script and a `hooks.json` entry in `.cursor` of the first workspace folder (`hookScope` `workspace`) or the user home (`user`), merging with existing hooks. An unparsable `hooks.json` SHALL NOT be overwritten. The script SHALL open the extension URI for a prompt line that is a slash command or matches an activation pattern, SHALL block a prompt that is only a slash command, and SHALL let every other prompt through. Leaving `hook` mode SHALL remove the entry and script the renamer wrote and no others.

#### Scenario: Lone slash command

- **WHEN** the submitted prompt is `/chat-rename "two words"`
- **THEN** the extension URI is opened and the prompt is blocked

#### Scenario: Pattern prompt

- **WHEN** the submitted prompt is `/vw-spec-start my-slug`
- **THEN** the extension URI is opened and the prompt continues to the model

#### Scenario: Ordinary prompt

- **WHEN** the submitted prompt is `fix the build`
- **THEN** nothing is opened and the prompt continues

### Requirement: One active instance

When several extensions in one extension host embed the renamer, exactly one SHALL run the triggers. The first to start SHALL claim ownership through a host-wide registry. Any other SHALL NOT listen for title events, install a hook, or register the URI handler, SHALL remove any hook script it wrote earlier, and SHALL log which extension owns renaming. Ownership SHALL be released when the owner is disposed. Rename commands SHALL stay registered in every instance.

#### Scenario: Standalone and Variant both loaded

- **WHEN** Variant activates first and Chat Renamer activates second in the same host
- **THEN** only Variant listens for title events
- **AND** a new chat is renamed once

#### Scenario: Idle instance cleans up

- **WHEN** an idle instance previously installed a hook script
- **THEN** that script and its `hooks.json` entry are removed

#### Scenario: Single instance

- **WHEN** only one extension embeds the renamer
- **THEN** it owns renaming

### Requirement: Settings and embedding

The renamer SHALL read settings `trigger` (`titleEvent` or `hook`), `hookScope` (`workspace` or `user`), `activationPatterns` (string array), `worktreePrefixes` (string array of prefixes including their connector, default empty), `renameExistingDays` (non-negative integer, default 7, 0 = off) and `titleEventPromptLines` (integer of at least 1, default 10) from a configurable section, falling back to defaults for unknown values; an empty `activationPatterns` array SHALL turn patterns off. A host extension SHALL be able to supply the same options, for example from `variants.yaml` (`chatRenamer`). When embedded in Variant, `worktreePrefixes` SHALL default to the workspace's `variant.prefix`, so the prefix is defined once; an explicit `chatRenamer.worktreePrefixes` replaces that default rather than adding to it. An option the user set explicitly in the editor settings SHALL win over the host-supplied value, which SHALL win over the default. A host extension SHALL be able to choose the command prefix and settings section, and SHALL contribute the settings in its own manifest. Changing the settings SHALL reconfigure the trigger without a reload. When `worktreePrefixes` is empty, the default path pattern SHALL derive a title from a dragged-in path. When `worktreePrefixes` is non-empty, only those prefixes SHALL match `@` paths. When embedded in Variant, those settings SHALL be read from section `variant` (`variant.trigger`, `variant.hookScope`, `variant.activationPatterns`, `variant.worktreePrefixes`, `variant.renameExistingDays`, `variant.titleEventPromptLines`). That section SHALL also contribute `variant.enable`, a boolean that defaults to true and is not a `variants.yaml` field. When `variant.enable` is false, the embedded renamer SHALL NOT rename: it SHALL NOT listen for title events, SHALL NOT install a hook, SHALL uninstall a hook it wrote earlier, and SHALL NOT rename existing chats. Palette commands SHALL stay registered and, when `variant.enable` is false, SHALL NOT rename and SHALL tell the user that `variant.enable` is false. A settings section with no `enable` key SHALL leave renaming on. Changing `variant.enable` SHALL apply without a reload.

#### Scenario: Standalone defaults

- **WHEN** the standalone extension activates
- **THEN** commands `chat-renamer.renameChat`, `chat-renamer.renameChatFromPrompt` and `chat-renamer.renameActiveChat` are registered and settings are read from `chat-renamer.*`

#### Scenario: Embedded in Variant

- **WHEN** `variant-vscode` activates
- **THEN** commands `variant.renameChat`, `variant.renameChatFromPrompt` and `variant.renameActiveChat` are registered and settings are read from `variant.*`

#### Scenario: Variant prefix is recognised without repeating it

- **WHEN** `variant-vscode` activates in a workspace whose `variants.yaml` sets `variant.prefix: _work-` and no `chatRenamer.worktreePrefixes`
- **THEN** a prompt line `/vw-spec-iterate @/path/_work-my-slug` renames the chat `my-slug`, and `_v-my-slug` does not

#### Scenario: Explicit prefixes replace the derived one

- **WHEN** `variants.yaml` sets `variant.prefix: _work-` and `chatRenamer.worktreePrefixes: [_wt-]`
- **THEN** `_wt-my-slug` is recognised and `_work-my-slug` is not

#### Scenario: Standalone has no prefixes by default

- **WHEN** the standalone extension runs with no `worktreePrefixes` set and a prompt line is `/vw-spec-iterate @/Users/me/_v-outer/_v-inner`
- **THEN** the chat is renamed `inner`

#### Scenario: Value from variants.yaml

- **WHEN** the host supplies `renameExistingDays: 30` from `variants.yaml` and the user set nothing in the editor
- **THEN** the renamer uses 30

#### Scenario: Prompt-line limit from variants.yaml

- **WHEN** the host supplies `titleEventPromptLines: 20` from `variants.yaml` and the user set nothing in the editor
- **THEN** the title event reads 20 lines

#### Scenario: Editor setting wins

- **WHEN** the host supplies `renameExistingDays: 30` and the user set `0` in the editor settings
- **THEN** the renamer uses 0

#### Scenario: Manifest copy stays in step

- **WHEN** the standalone manifest contributes a setting
- **THEN** the embedding host manifest contributes the same setting under `variant.*`

#### Scenario: Variant enable defaults on

- **WHEN** `variant-vscode` activates and `variant.enable` is unset
- **THEN** chat renaming runs

#### Scenario: Variant enable switches renaming off

- **WHEN** `variant.enable` is false
- **THEN** a title event does not rename, existing chats are not renamed, no hook is installed, and `variant.renameActiveChat` does not rename
- **AND** the user is told that `variant.enable` is false

#### Scenario: Variant enable applies without a reload

- **WHEN** `variant.enable` changes from false to true
- **THEN** chat renaming starts without a reload

### Requirement: Existing chats are renamed within a day window

With setting `renameExistingDays` greater than 0 (default 7) the active instance SHALL rename existing chats: chats listed by Cursor whose first prompt was submitted before the renamer started and no more than `renameExistingDays` days before it, whose first prompt can be read, and which holds a rename request. The names SHALL follow the creation-order numbering of the request capability. The run SHALL happen shortly after startup, when the setting changes, and when the command `<prefix>.renameExistingChats` runs. A title event SHALL NOT start it. Each chat examined inside the window with a readable, timestamped first prompt SHALL be recorded in the extension's persistent state, and a recorded chat SHALL NOT be examined again by an automatic run, so a title the user later changes by hand stays. The command SHALL ignore the record but SHALL obey the window. A chat whose first prompt cannot be read, and a chat outside the window, SHALL NOT be recorded. With the setting 0 none of this SHALL run, and changing the setting SHALL take effect without a reload.

#### Scenario: Backfill orders by creation time

- **WHEN** three existing chats created at 1, 2 and 3 all hold `/vw-spec-start abc`
- **THEN** they are renamed `abc`, `abc2` and `abc3` in creation order

#### Scenario: Chats created after startup are left to the realtime path

- **WHEN** a listed chat's first prompt was submitted after the renamer started
- **THEN** the existing-chats run does not rename it

#### Scenario: Chats older than the window are left alone

- **WHEN** `renameExistingDays` is 7 and a listed chat's first prompt is 8 days older than the start
- **THEN** it is neither renamed nor recorded

#### Scenario: Window is widened later

- **WHEN** a chat was outside the window in an earlier run and `renameExistingDays` is then raised to cover it
- **THEN** the next run renames it

#### Scenario: Recorded chats are not touched again

- **WHEN** a chat was examined by an earlier run and the user renamed it by hand
- **THEN** an automatic run leaves its title alone

#### Scenario: Command re-runs everything in the window

- **WHEN** the user runs `<prefix>.renameExistingChats`
- **THEN** recorded chats inside the window are examined again

#### Scenario: Unreadable prompt is retried later

- **WHEN** a listed chat's first prompt cannot be read
- **THEN** it is not renamed and not recorded

#### Scenario: Switched off

- **WHEN** `renameExistingDays` is 0
- **THEN** no existing chat is renamed at startup or when the setting stays 0

#### Scenario: Command while switched off

- **WHEN** `renameExistingDays` is 0 and the user runs `<prefix>.renameExistingChats`
- **THEN** no chat is renamed and the user is told that `<section>.renameExistingDays` is 0

### Requirement: Existing-chats activity is clearly logged

Every log line about renaming existing chats SHALL start with `[existing-chats]` and SHALL be `debug`, except a chat that could not be renamed (`warning`) and a failed run (`error`). A run SHALL log what triggered it (`startup`, `setting changed`, or `command`) together with the setting it obeys, written as `<section>.renameExistingDays=<value>`, and the start of the window. When the setting is 0 the log SHALL say the feature is off and name the setting. Each rename SHALL log the chat id, old title, new title and creation time, and the run SHALL end with a summary of listed, examined, renamed and failed chats.

#### Scenario: Startup run

- **WHEN** the startup run begins with `renameExistingDays` 7 in section `variant`
- **THEN** the log has a `[existing-chats]` line naming trigger `startup` and `variant.renameExistingDays=7`

#### Scenario: Off is explained

- **WHEN** the renamer starts with `renameExistingDays` 0
- **THEN** the log has a `[existing-chats]` line saying existing chats are off because `<section>.renameExistingDays=0`

### Requirement: Rename the active chat on command

The standalone extension SHALL contribute command `chat-renamer.renameActiveChat` with palette title `Chat Renamer: Rename active chat`. When embedded in Variant, the command SHALL be `variant.renameActiveChat` with palette title `Variant: Rename active chat`. Running it SHALL rename the active chat, using that chat's first prompt and the same request, numbering, and same-base rules as a title event. It SHALL NOT apply the limit that a chat must have been created while the editor runs, it SHALL NOT apply the 30-second age limit, and it SHALL NOT apply `titleEventPromptLines`. It SHALL run when `renameExistingDays` is 0. When no chat can be found, or the first prompt holds no rename request, the command SHALL NOT rename and SHALL tell the user, naming the reason as the requirement "Rename failures tell the user why" says. The command SHALL stay registered while the instance is idle.

The active chat SHALL be chosen from the chats Cursor reports as selected. Ids that are plain strings, and objects that carry the id in a `composerId`, `sessionId` or `id` field, SHALL count; anything else SHALL be ignored. When several chats are selected, the one that Cursor's session catalog lists with the newest `updatedAt` SHALL be the active chat; the first selected id SHALL win a tie and SHALL be used when the catalog lists none of them. When Cursor reports no selected chat, the chat the catalog lists with the newest `updatedAt` SHALL be the active chat. Only when there is no selected chat and the catalog lists no chats SHALL the command report that no chat was found.

#### Scenario: Active chat with an old pattern prompt

- **WHEN** the selected chat's first prompt is `/vw-spec-start abc` and that prompt is older than 30 seconds
- **THEN** the chat is renamed `abc`

#### Scenario: Pattern beyond the title-event line limit

- **WHEN** the selected chat's first prompt has `/vw-spec-start abc` on line 11 and `titleEventPromptLines` is 10
- **THEN** the chat is renamed `abc`

#### Scenario: No rename request

- **WHEN** the selected chat's first prompt is `fix the build`
- **THEN** the chat is not renamed and the user is told, with the reason `no rename request`

#### Scenario: Several selected chats

- **WHEN** Cursor reports selected chats `pane-chat` and `editor-chat`, and the catalog lists `editor-chat` as updated more recently than `pane-chat`
- **THEN** `editor-chat` is the active chat and is examined for a rename request

#### Scenario: Selected chat the catalog does not list

- **WHEN** Cursor reports selected chats `first` and `second`, and the catalog lists neither
- **THEN** `first` is the active chat

#### Scenario: Selected ids as objects

- **WHEN** Cursor reports a selected chat as an object `{ composerId: "chat-1" }`
- **THEN** `chat-1` is the active chat

#### Scenario: No selected chat falls back to the newest chat

- **WHEN** Cursor reports no selected chat and the catalog lists `old` updated earlier than `recent`
- **THEN** `recent` is the active chat and is examined for a rename request

#### Scenario: No selected chat

- **WHEN** no chat is selected and the catalog lists no chats
- **THEN** no chat is renamed and the user is told

#### Scenario: Palette titles

- **WHEN** the standalone extension and Variant each contribute the command
- **THEN** the palette shows `Chat Renamer: Rename active chat` and `Variant: Rename active chat`

### Requirement: Rename active chat explains itself in the log

Running the active-chat command SHALL write log entries in category `active-chat`. At `trace` level it SHALL log, in this order: the selection Cursor returned (message `selection`, fields `type` naming the shape of the value, `count`, and `ids` with the ids that counted), the catalog (message `catalog`, fields `count` with the number of chats the catalog lists, and `chats` listing `id`, `title` and `updatedAt` for each chat that took part in the choice: the selected chats the catalog lists, or the newest chat when nothing is selected), and the choice (message `chosen`, fields `session` and `rule`, where `rule` is `newest selected`, `first selected`, `newest in catalog` or `none`). The first prompt lookup and decision SHALL be logged the way a title event does. When the command renames nothing it SHALL also write one `warn` entry, message `not renamed`, with the field `reason` holding the text shown to the user (`no chat found`, or the decision `reason` with its `detail`), so the log explains a command that returned `false`. A successful rename SHALL keep its `rename <chat id>: <reason>; title <json title>` line. A catalog that cannot be read SHALL NOT stop the command: the entry `catalog` SHALL then have `count=0` and a `warn` entry SHALL carry the failure.

#### Scenario: Trace shows how the chat was found

- **WHEN** the command runs at trace level with selected ids `a` and `b` and the catalog lists `b` as the newer
- **THEN** the log has `[active-chat] selection` with `count=2`, a `[active-chat] catalog` entry listing both chats, and `[active-chat] chosen session="b" rule="newest selected"`

#### Scenario: Nothing selected

- **WHEN** Cursor returns an empty list and the catalog lists no chats
- **THEN** the log has `[active-chat] selection` with `count=0`, `[active-chat] chosen rule="none"`, and a `warn` entry `[active-chat] not renamed reason="no chat found"`

#### Scenario: Prompt holds no request

- **WHEN** the active chat's first prompt is `fix the build`
- **THEN** the log has a `warn` entry `[active-chat] not renamed reason="no rename request"`

#### Scenario: Catalog fails

- **WHEN** reading the catalog throws while two chats are selected
- **THEN** the first selected chat is the active chat, `[active-chat] catalog` has `count=0`, and a `warn` entry names the failure

#### Scenario: Default log level

- **WHEN** the log channel level is `info`
- **THEN** no `[active-chat] selection`, `catalog` or `chosen` entry is shown

### Requirement: Rename actions are logged with a reason and the final title

Whenever the renamer renames a chat, the log SHALL include the chat id, the reason the title was chosen, and the final title. The line SHALL be `rename <chat id>: <reason>; title <json title>`. The reason SHALL be `slash command` for a slash-command title, `all digits` for a title that is only digits, `typed trailing number kept` when the pattern title already ends in digits, `numbered against open chats` when peer numbering changes the title, `no shared base` when a pattern title is used as typed, and `explicit title` when the caller passes the title to the rename command. When a pattern request is not applied because the chat's current title already shares that base, the log SHALL use the same line with reason `current title shares the base` and the current title, and the chat SHALL NOT be renamed. An existing-chats rename SHALL keep the `[existing-chats]` prefix and SHALL include the reason `existing chats plan` and the final title.

#### Scenario: Numbered pattern title

- **WHEN** a pattern title `abc` is applied and another open chat is titled `abc`
- **THEN** the log contains the chat id, `numbered against open chats`, and the title `abc2`

#### Scenario: Typed trailing number

- **WHEN** a chat titled `New Chat` has pattern title `abc7` and another open chat is titled `abc`
- **THEN** the log contains `typed trailing number kept` and the title `abc7`

#### Scenario: No shared base

- **WHEN** a chat titled `New Chat` has pattern title `abc` and the other open chats are titled `abcd` and `other`
- **THEN** the log contains `no shared base` and the title `abc`

#### Scenario: Current title already shares the base

- **WHEN** a chat titled `abc7` has pattern title `abc7` and another open chat is titled `abc`
- **THEN** the log contains `current title shares the base` and the title `abc7`
- **AND** the chat is not renamed

#### Scenario: Slash command

- **WHEN** the prompt is `/chat-rename abc` and another open chat is titled `abc`
- **THEN** the log contains `slash command` and the title `abc`

#### Scenario: Existing chats

- **WHEN** the existing-chats run renames a chat to `abc`
- **THEN** the log has a `[existing-chats]` line that contains `existing chats plan` and the title `abc`

### Requirement: Every title event is logged on arrival

When the title event trigger is active, the renamer SHALL write one log entry for each catalog title event Cursor delivers, in category `title-event`, with message `event` and the fields `session` (the chat id) and `title` (the new title, left out when the event carries none). The level SHALL be `trace` when the chat's first prompt was submitted before the renamer started listening, and `debug` for every other event: a chat created after startup, a chat whose first prompt cannot be read or has no timestamp, and a later event of a chat whose first event was already handled. The `trace` entry SHALL be the only `event` entry for that startup chat, written once the prompt time is known and before any rename. Every other `event` entry SHALL be written when the event arrives, before the renamer decides anything. Writing the entry SHALL NOT change whether a chat is renamed and SHALL NOT add an entry at a level above `debug`.

#### Scenario: First event of a chat

- **WHEN** Cursor delivers a title event for chat `fresh` with title `Some AI title` and that chat's first prompt was submitted after the renamer started listening
- **THEN** the log has a `debug` entry `[title-event] event session="fresh" title="Some AI title"`

#### Scenario: Existing chat at editor load

- **WHEN** Cursor delivers a title event for chat `old` with title `Variant worktrees setup` and that chat's first prompt was submitted before the renamer started listening
- **THEN** the log has a `trace` entry `[title-event] event session="old" title="Variant worktrees setup"`
- **AND** it has no `debug` entry for that event

#### Scenario: Later event of the same chat

- **WHEN** Cursor delivers a second title event for chat `fresh` with title `Renamed by hand`
- **THEN** the log has a `debug` entry `[title-event] event session="fresh" title="Renamed by hand"`
- **AND** the chat is not examined for a rename request again

#### Scenario: Event without a title

- **WHEN** Cursor delivers a title event for chat `other` with no title and that chat was created after the renamer started listening
- **THEN** the log has a `debug` entry `[title-event] event session="other"`

#### Scenario: Default log level

- **WHEN** the log channel level is `info`
- **THEN** no `[title-event] event` entry is shown

#### Scenario: Debug hides the startup event

- **WHEN** the log channel level is `debug` and Cursor delivers a title event for a chat that existed before the renamer started listening
- **THEN** that `event` entry is not shown
- **AND** a `debug` `event` entry for a chat created after startup is shown

### Requirement: A before-startup decision is logged at trace

When the title event trigger ignores a chat because its first prompt was submitted before the renamer started listening, the renamer SHALL write that decision at `trace` level, in category `title-event`, with message `decision`, `decision="ignore"` and `reason="before startup"`. It SHALL NOT write that decision at `debug` or at `info`. A decision for any other reason SHALL keep its level: `no first prompt`, `too old`, and `rename request` at `debug`, `current title shares the base`, `no rename request`, and `malformed request` at `info`, and `title event failed` at `error`. Later title events of the same chat SHALL log no decision.

#### Scenario: Existing chat at editor load

- **WHEN** a title event reports a chat whose first prompt was submitted before the renamer started
- **THEN** a `trace` entry in `[title-event]` has `decision="ignore"` and `reason="before startup"`
- **AND** no `debug` or `info` decision entry is written for that chat

#### Scenario: Unreadable prompt stays at debug

- **WHEN** a title event reports a chat whose first prompt cannot be read
- **THEN** the decision entry is at `debug` with `reason="no first prompt"`
- **AND** it is not at `trace`

#### Scenario: New chat stays at info

- **WHEN** a new chat's first prompt matches a rename request and the chat is renamed
- **THEN** the decision entry is at `debug` with `reason="rename request"`
- **AND** it is not at `info`

### Requirement: The first prompt is read from either Cursor chat store layout

The renamer SHALL read a chat's first prompt, with its submit time, from Cursor's on-disk chat store in whichever layout the installed Cursor writes. In the newer layout the message headers of a chat sit in their own rows and the chat's record lists none. In the older layout the record lists them. The renamer SHALL try the newer layout first and SHALL always fall back to the older layout, the method that worked before: a newer-layout read that finds no human message, fails, or returns output the renamer cannot parse SHALL NOT end the read, and the older layout SHALL then be tried. A method that worked in an earlier version SHALL NOT be removed when another is added. The renamer SHALL take the first human message of the first layout that holds one as the first prompt. This SHALL hold for every trigger that reads a first prompt: the title event, the existing-chats run, and the command that renames the active chat. A chat whose store holds no human message in any layout SHALL still count as having an unreadable first prompt.

#### Scenario: Newer layout

- **WHEN** a chat's record lists no message headers and its header rows hold a human message with the text `/vw-spec-start abc`
- **THEN** its first prompt is `/vw-spec-start abc` with the submit time of that message

#### Scenario: Older layout

- **WHEN** a chat has no header rows and its record lists a human message with the text `/vw-spec-start abc`
- **THEN** its first prompt is `/vw-spec-start abc` with the submit time of that message

#### Scenario: Newer layout wins

- **WHEN** a chat has header rows with a human message and its record also lists a human message
- **THEN** its first prompt is the first human message of the header rows

#### Scenario: Newer layout fails

- **WHEN** reading the header rows of a chat fails, and its record lists a human message with the text `/vw-spec-start abc`
- **THEN** its first prompt is `/vw-spec-start abc`

#### Scenario: No human message

- **WHEN** no layout holds a human message for a chat
- **THEN** its first prompt is unreadable and the chat is not renamed

### Requirement: An unreadable first prompt of a new chat is diagnosed and announced

When the title event trigger ignores a chat because its first prompt cannot be read or has no timestamp (reason `no first prompt`), the renamer SHALL treat it as a problem with Cursor's internals. For each of the first 5 such chats since the extension started, the renamer SHALL write one entry at `trace` level, in category `title-event`, with message `unreadable` and the fields `session` (the chat id), `attempt` (1 to 5), `record` (the version of the chat's stored record, `missing` when there is none, `unknown` when reading it failed), `listedHeaders` (the number of message headers listed in that record), `headerRows` (the number of header rows of the newer layout), and `error` (the message of a failed read, left out when none failed). For the first such chat since the extension started, the renamer SHALL also show one warning notification that names the chat, says that Cursor's chat store could not be read and that Cursor may have changed it, and points to the log. Later chats SHALL NOT show a notification and the sixth and later SHALL NOT write the `unreadable` entry. Collecting this information SHALL NOT change whether a chat is renamed, SHALL NOT add an entry above `trace`, and a failure while collecting it SHALL NOT throw. A chat ignored for any other reason SHALL NOT count.

#### Scenario: First unreadable chat

- **WHEN** the first prompt of the first new chat since the extension started cannot be read
- **THEN** the log has a `trace` entry `[title-event] unreadable session="…" attempt=1` with the `record`, `listedHeaders` and `headerRows` fields
- **AND** one warning notification names the chat

#### Scenario: Second unreadable chat

- **WHEN** the first prompt of a second new chat cannot be read
- **THEN** the log has a `trace` entry with `attempt=2`
- **AND** no further notification is shown

#### Scenario: Sixth unreadable chat

- **WHEN** the first prompts of 6 new chats since the extension started cannot be read
- **THEN** the log has 5 `unreadable` entries, for the first 5 chats
- **AND** the sixth chat has only its `decision` entry

#### Scenario: Another reason to ignore

- **WHEN** a chat is ignored because its prompt holds no rename request
- **THEN** no `unreadable` entry is written and no notification is shown

#### Scenario: Readable chat after an unreadable one

- **WHEN** a chat's first prompt was unreadable and a later chat's is readable and holds a rename request
- **THEN** the later chat is renamed as usual

### Requirement: Packaged vsix is written to the repository out directory

Every extension package script that produces a `.vsix` SHALL write it into the repository-root `out/` directory. `chat-renamer` SHALL write `out/chat-renamer-<version>.vsix`. `variant-vscode` SHALL write `out/variant-worktrees-<version>.vsix`. The repository `.gitignore` SHALL ignore `out/`.

#### Scenario: Chat renamer package output is ignored

- **WHEN** the `chat-renamer` package script runs for version `0.0.1`
- **THEN** the file `out/chat-renamer-0.0.1.vsix` exists at the repository root and git ignores `out/`

#### Scenario: Variant package output is ignored

- **WHEN** the `variant-vscode` package script runs for version `0.0.1`
- **THEN** the file `out/variant-worktrees-0.0.1.vsix` exists at the repository root and git ignores `out/`

### Requirement: The log channel is a log output channel

The renamer SHALL write its log to a log output channel named `Chat Renamer`, or `Variant Worktrees` when embedded in the Variant Worktrees extension, created when the extension activates. The channel SHALL be listed by the editor's **Developer: Show Logs…** command and SHALL honour the editor's log level for that channel. Both extension manifests SHALL activate on startup (`onStartupFinished`) so the channel is listed without first running a command. Outside an editor host the renamer SHALL log nothing and SHALL NOT fail.

#### Scenario: Standalone channel

- **WHEN** the standalone extension activates
- **THEN** a log output channel named `Chat Renamer` exists

#### Scenario: Embedded channel

- **WHEN** Variant Worktrees activates
- **THEN** a log output channel named `Variant Worktrees` exists and no `Chat Renamer` channel is created

#### Scenario: Activates on startup

- **WHEN** either extension manifest is read
- **THEN** its `activationEvents` contain `onStartupFinished`

### Requirement: Log lines are leveled and structured

A log entry SHALL have a level of `trace`, `debug`, `info`, `warn` or `error`, written through the channel's own level. A log entry MAY carry a category, rendered as a `[category]` prefix before the message, and MAY carry fields, rendered after the message as `key=value` pairs. A string, object or array field value SHALL be rendered as JSON, so a value with spaces stays one pair; other values SHALL be rendered with their plain text. The renamer SHALL NOT add a timestamp or level text to the message, since the channel supplies both. Entries about renaming existing chats SHALL keep their `[existing-chats]` prefix and message text.

#### Scenario: Category and fields

- **WHEN** the renamer logs `decision` at `info` in category `title-event` with fields `session` `abc-1` and `matched` `true`
- **THEN** the channel receives an `info` entry `[title-event] decision session="abc-1" matched=true`

#### Scenario: No category

- **WHEN** the renamer logs `activation patterns` with no category and no fields
- **THEN** the channel receives the message unchanged

#### Scenario: Existing-chats prefix unchanged

- **WHEN** the existing-chats run logs that it is off
- **THEN** the entry text starts with `[existing-chats] off` as before

### Requirement: The title event reads a configured number of prompt lines

The renamer SHALL read a setting `titleEventPromptLines` (integer of at least 1, default 10) from its configuration section. When the title event trigger looks for a rename request in a chat's first prompt, it SHALL test only the first `titleEventPromptLines` lines of that prompt, counting a line break as `\n` or `\r\n`. A slash command or activation pattern match beyond that line SHALL NOT rename the chat. The lines read SHALL be written to the log at `trace` level, in category `title-event`, together with the chat id, `lines` (how many were read) and `dropped` (how many were left out), before they are matched. Nothing of the prompt beyond the limit SHALL be logged. A value that is not an integer of at least 1 SHALL fall back to 10. Changing the setting SHALL apply without a reload. The limit applies to the title event trigger only. The setting SHALL be a manifest setting of both extensions (`chat-renamer.titleEventPromptLines`, `variant.titleEventPromptLines`) and an option of the `chatRenamer` section of `variants.yaml`.

#### Scenario: Default limit, match inside it

- **WHEN** a new chat's first prompt has 12 lines, `titleEventPromptLines` is unset and `/vw-spec-start abc` is line 10
- **THEN** the chat is renamed `abc`

#### Scenario: Default limit, match beyond it

- **WHEN** a new chat's first prompt has 12 lines, `titleEventPromptLines` is unset and `/vw-spec-start abc` is line 11
- **THEN** the chat is not renamed and the decision is `ignore` with reason `no rename request`

#### Scenario: Wider limit

- **WHEN** `titleEventPromptLines` is 20 and `/vw-spec-start abc` is line 11 of a new chat's first prompt
- **THEN** the chat is renamed `abc`

#### Scenario: Narrower limit

- **WHEN** `titleEventPromptLines` is 1 and `/vw-spec-start abc` is line 2 of a new chat's first prompt
- **THEN** the chat is not renamed

#### Scenario: Invalid value

- **WHEN** `titleEventPromptLines` is `0`, `-3`, `2.5` or `"many"`
- **THEN** the renamer reads 10 lines

#### Scenario: Prompt written at trace level

- **WHEN** a new chat's first prompt has 12 lines and the limit is 10
- **THEN** a `trace` entry in `[title-event]` holds lines 1 to 10, the chat id, `lines=10` and `dropped=2`, and no `debug`, `info`, `warn` or `error` entry holds the prompt text

#### Scenario: Change applies without a reload

- **WHEN** `titleEventPromptLines` changes from 10 to 20 while the editor runs
- **THEN** the next new chat is read up to line 20

#### Scenario: Other triggers are not limited

- **WHEN** the existing-chats run or the `renameActiveChat` command reads a prompt whose pattern match is on line 11
- **THEN** the chat is renamed as before

### Requirement: The title event decision is logged

For the first title event of every chat, the renamer SHALL log exactly one decision entry in category `title-event`. The entry SHALL carry the chat id (`session`), `matched` (whether a slash command or an activation pattern matched), `decision`, and `reason`. For `malformed request` and `title event failed` it SHALL also carry `detail`, the parse reason or the error message. When an activation pattern matched it SHALL carry `pattern`, the zero-based index of the pattern in the compiled list. `decision` SHALL be `rename` when the chat is renamed, `keep` when the chat already has the requested base, and `ignore` otherwise, with a rename request written as `title`. `reason` SHALL be `rename request` for `rename`, `current title shares the base` for `keep`, and for `ignore` one of `no first prompt`, `before startup`, `too old`, `no rename request`, `malformed request`, or `title event failed`. The entry SHALL be logged at `info` level, except: a `rename` with reason `rename request`, and an `ignore` for `no first prompt` or `too old`, SHALL be logged at `debug` level; an `ignore` for `before startup` SHALL be logged at `trace` level, so the burst of title events at editor load does not fill the `info` log; and an `ignore` for `title event failed` SHALL be logged at `error` level with the failure text. Later title events of the same chat SHALL log no decision.

#### Scenario: Pattern matched and renamed

- **WHEN** a new chat's first prompt is `/vw-spec-start abc` and the default patterns are in use, so the third pattern (index 2) matches
- **THEN** the log has a `debug` entry in `[title-event]` with `matched=true`, `pattern=2`, `decision="rename"`, `reason="rename request"` and `title="abc"`

#### Scenario: Slash command renamed

- **WHEN** a new chat's first prompt is `/chat-rename "two words"`
- **THEN** the entry has `matched=true`, `decision="rename"` and no `pattern`

#### Scenario: No pattern matched

- **WHEN** a new chat's first prompt is `hello there`
- **THEN** the entry has `matched=false`, `decision="ignore"` and `reason="no rename request"`

#### Scenario: Malformed slash command

- **WHEN** a new chat's first prompt is `/chat-rename two words`
- **THEN** the entry has `matched=true`, `decision="ignore"`, `reason="malformed request"` and a `detail` with the parse reason, and the chat is not renamed

#### Scenario: Current title already shares the base

- **WHEN** a pattern matches and the chat's current title already has the requested base
- **THEN** the entry has `decision="keep"` and `reason="current title shares the base"`

#### Scenario: Existing chat at editor load

- **WHEN** a title event reports a chat whose first prompt was submitted before the renamer started
- **THEN** a `trace` entry in `[title-event]` has `decision="ignore"` and `reason="before startup"`, and no `info` decision entry is written

#### Scenario: Later title event

- **WHEN** a chat reports a second title
- **THEN** no decision entry is logged for it

### Requirement: Rename failures tell the user why

When the renamer tries to rename a chat and fails, it SHALL show the user a notification that names the cause. A title event rename that throws SHALL show a warning `Chat rename failed for <chat id>: <error message>`. When the `renameActiveChat` command does not rename because the decision is `ignore`, its notification SHALL include the decision reason (`no first prompt`, `no rename request`, or `malformed request` followed by the parse detail). When `renameActiveChat` throws, the notification SHALL include the error message. A title event that is ignored because the prompt holds no rename request SHALL NOT show a notification. Each notification SHALL be accompanied by the log entry that already records the cause.

#### Scenario: Title event rename throws

- **WHEN** the first prompt of a new chat is `/vw-spec-start abc` and the rename call rejects with `gate closed`
- **THEN** a warning `Chat rename failed for <chat id>: gate closed` is shown and the `error` decision entry carries `detail="gate closed"`

#### Scenario: Active chat without a rename request

- **WHEN** the selected chat's first prompt is `fix the build` and the user runs `renameActiveChat`
- **THEN** the notification says the chat was not renamed and gives the reason `no rename request`

#### Scenario: Active chat with a malformed request

- **WHEN** the selected chat's first prompt is `/chat-rename two words` and the user runs `renameActiveChat`
- **THEN** the notification gives the reason `malformed request` and the parse detail

#### Scenario: Active chat rename throws

- **WHEN** the rename call rejects with `gate closed` while the user runs `renameActiveChat`
- **THEN** the notification includes `gate closed`

#### Scenario: Ordinary title event stays quiet

- **WHEN** a new chat's first prompt is `hello there`
- **THEN** no notification is shown
