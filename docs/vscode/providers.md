# Providers

A provider is a source of chat events: the editor or extension whose chats and sessions the [chat renamer](/chat-renamer/) follows.
Two providers exist, and both are on by default.

| Provider | Follows | Runs in |
| --- | --- | --- |
| `Cursor/Grok Build IDE` | the chats of Cursor's own agent | Cursor and Grok Build |
| `Claude Code Extension` | the sessions of the Claude Code extension (`anthropic.claude-code`) | VS Code and Cursor |

In Cursor both run side by side, each for its own chats.
In VS Code only the Claude Code provider has anything to follow; the Cursor part stays off and the log says so once at info level.

What a provider does falls into these categories:

| Category | `Cursor/Grok Build IDE` | `Claude Code Extension` |
| --- | --- | --- |
| [Title events](#title-events) | Cursor's chat title event | a new first prompt, then the title in the transcript |
| [Existing chats](#existing-chats) | chats of the last `renameExistingDays` days | sessions of the last `renameExistingDays` days |
| [Harvest](#harvest) | phase and emoji from Cursor's prompts | phase and emoji from the transcript |
| [Awake](#awake) | turn watcher and a poll of the composers | the session registry |
| [Commands](#commands) | the rename commands and `setChatEmoji` | the same commands |
| [Logging](#logging) | the renamer's own categories | the category `claude-code` |

## Opt out in Settings

Open Settings (`Cmd+,`, `Ctrl+,`) and search for `providers.enabled`.
The setting is a table of checkboxes, one per provider, in alphabetical order, all checked.
Clear a box to turn that provider off. A change applies without a reload.

| Where | Setting |
| --- | --- |
| Variant Worktrees extension | `variant.providers.enabled` |
| standalone Chat Renamer extension | `chat-renamer.providers.enabled` |
| `variants.yaml` | [`chatRenamer.providers.enabled`](/chat-renamer/configuration#chatrenamer-providers-enabled) |

In `settings.json`:

```json
{
  "variant.providers.enabled": {
    "Claude Code Extension": false,
    "Cursor/Grok Build IDE": true
  }
}
```

- A provider is on unless its value is `false`.
  A name that is missing from the saved value is on, so a provider added by a later version starts without you doing anything.
- A name you set in the editor wins over `variants.yaml`, which wins over the default.
- A property that is not a provider name is ignored with a warning in the log, and so is a value that is not a boolean (it reads as on).
- Clearing a provider stops its watchers, hook, timers and awake input at once.
  Clearing both leaves nothing running.
- `variant.enable` (`chat-renamer.enable`) is the master switch: `false` turns renaming off for every provider.
  It does not turn [awake](#awake) off.

## Cursor / Grok Build IDE

The provider uses Cursor's private agent-host API and its on-disk chat store, so it works only in Cursor and Grok Build.
A Cursor build without `cursor.onDidChangeAgentHostSessionCatalogTitle` is an error: the log and a warning message name the missing event.

Clearing `Cursor/Grok Build IDE` turns off everything below except the rename commands, and removes a hook the renamer wrote.

### Title events

Cursor reports a title for a new chat at once.
On the first title event of a chat, the renamer reads the chat's first prompt from Cursor's store and renames the chat when it holds a rename request: `/chat-rename my-title`, or one of the [activation patterns](/chat-renamer/#activation-patterns) such as `/vw-spec-start my-slug`.

- The prompt must be at most 30 seconds old, and only its first [`titleEventPromptLines`](/chat-renamer/configuration#chatrenamer-titleeventpromptlines) lines are tested.
- Later title events of the same chat are ignored.
- A pattern title is [numbered](/chat-renamer/#activation-patterns) against the other open chats: `abc` becomes `abc2` when `abc` is open.
- [`chatRenamer.trigger`](/chat-renamer/configuration#chatrenamer-trigger) `hook` uses a `beforeSubmitPrompt` hook instead, written to `.cursor/hooks.json` or the user's `hooks.json`.

### Existing chats

[`renameExistingDays`](/chat-renamer/configuration#chatrenamer-renameexistingdays) (default `7`) renames chats created in that many days before the editor started, numbered by creation order.
Each chat is examined once.

### Harvest

A chat that predates the recording still gets its phase.
When the editor reports a chat title, a chat that works on an active variant (one that [`variant list`](/guide/commands#variant-list) shows with a worktree) is harvested once per editor session:

1. A title that starts with an emoji is skipped, and so is every chat when [`variant.phase.titleEmoji`](/guide/configuration#variant-phase-titleemoji) is `ignore`.
2. The title, without its trailing digits, must equal the slug of an active variant.
3. The chat's user prompts are read from Cursor's store, and the highest spec skill in them (`/…-spec-start`, `-iterate`, `-pipeline`, `-wrapup`, `-archive`) is the phase.
4. The phase is recorded in `runtime.chats.cursor` of the variant (`.cache/variant/state.yaml`), and the emoji of the phase goes in front of the chat title.

The harvest runs in the Variant Worktrees extension, not in the standalone Chat Renamer.
It also covers the existing-chats window at startup.

### Awake

With [`awake.when`](/chat-renamer/configuration#chatrenamer-awake-when) `chatsActive` (default), one `caffeinate` process holds the Mac awake while a chat of this window is in a turn.
Two inputs feed it: the agent-host turn watcher, and a poll of the first 20 last-focused composers every 5 seconds.
The startup line names them `agentHost` and `poll`.
See [Awake](/chat-renamer/#awake) for the grace delay and the command.

### Commands

- **Rename active chat** and **Rename Existing Chats** (`Chat Renamer: …` or `Variant: …`).
- `renameChat`, `renameChatFromPrompt` and `setChatEmoji(chatId, emoji)`, the last used by [`variant chat`](/guide/cli#variant-chat) and the [extension socket](/vscode/socket-ipc#set-chat-emoji).

An id that is not a Claude Code session is a Cursor chat.
**Rename active chat** takes the selected Cursor chat first.
**Rename Existing Chats** runs the pass of each enabled provider.
The commands stay registered when the provider is cleared.

### Logging

The title decisions, the awake poll and the harvest log to the **Variant Worktrees** channel with the renamer's own categories (`[title-event]`, `[awake]`, `[harvest]`, `[phase]`).

## Claude Code Extension

The Claude Code extension offers no API, and the project does not use its hooks, which are user configuration.
The provider reads what Claude Code leaves on disk under its config home, so it works in VS Code and in Cursor without Cursor's API:

- the session registry `sessions/<pid>.json` of the running processes (`sessionId`, `cwd`, `entrypoint`, `status`);
- the transcript `projects/<project>/<sessionId>.jsonl` with the user prompts and the title entries.

The config home is `CLAUDE_CONFIG_DIR` (also when the `claudeCode.environmentVariables` setting sets it), else `~/.claude`.
A session belongs to this window when it was started by the extension (`entrypoint` `claude-vscode`) and its folder is, or lies below, an open workspace folder.
Terminal sessions, other windows and remote sessions are not followed.

The provider writes nothing but one title line to a transcript.
It installs no hook, no wrapper and no `settings.json` entry.

Clearing `Claude Code Extension` stops all of it: no session is followed, renamed, harvested or counted for awake, and no transcript is written.

### Title events

A Claude Code session has no title until after its first turn, which is too late for a rename.
So the rename decision is made on the **first prompt** that appears in the transcript, and the title events that follow serve the harvest.

- **Rename.**
  A session that starts after the renamer, with a first prompt at most 30 seconds old that holds a slash command or an activation pattern, gets its title as a `custom-title` line at the end of its transcript, the same entry the Claude Code extension writes when you rename a session.
- **Numbering.**
  The title is numbered against the other sessions in the registry and the Claude Code tabs open in this window (read best effort and read-only from the editor's workspace database), so `abc` becomes `abc2`.
- **Title.**
  When a session's title appears or changes (`ai-title` after the first turn, or `custom-title`), the [harvest](#harvest-1) examines it.
- A session that already has the requested title is not written again, and later prompts are ignored.

A tab that is already open can keep its old title until it is reopened: Claude Code does not watch its transcript for a new title.
The session list shows the new title at once.

### Existing chats

`renameExistingDays` covers the transcripts of this window's folders whose first prompt is that many days old or less, with the same rules as for Cursor chats, without the 30-second rule.
`0` turns it off.

### Harvest

Same decision order as for Cursor, with the user prompts read from the transcript:

- the session's title must name an active variant (trailing digits removed);
- the highest spec skill in its prompts is the phase, and a typed slash command is read from its stored form too;
- the phase goes to `runtime.chats.claudeCode` of the variant, a list apart from `runtime.chats.cursor`; `runtime.phase` is shared, and the highest phase wins;
- the emoji of the phase is put in front of the title by writing a `custom-title` line.

The harvest runs in the Variant Worktrees extension, once per session and editor session, and at startup also covers the existing-chats window.
Its `[harvest]` and `[phase]` log lines carry `editor="claudeCode"` and the session id as `chatId`.

### Awake

The registry's `status` is the signal: `busy` and `shell` hold the Mac awake through the same `caffeinate` process, grace delay and command as Cursor chats.
`idle` does not, and neither does `waiting`: a session that waits for your answer to a permission request does not hold the machine.
A session of another window, a terminal session and a session whose process has died do not count.
The registry is read when it changes and every 5 seconds; a missing folder leaves the source idle.
The startup line names the source `claudeCode`.

### Commands

The commands take Claude Code sessions while the provider is on, so a session can be renamed and marked by hand and by the variant tools:

- `renameChat(id, title)` writes the title, `renameChatFromPrompt(id, prompt)` reads a rename request from the prompt and numbers the title against the other sessions and open tabs, and `setChatEmoji(id, emoji)` puts the emoji in front of the title with a `custom-title` line.
  The id can be any session of the config home.
- **Rename active chat** renames the session of this window that was updated last, from its whole first prompt, with no age limit.
  In Cursor it applies only when Cursor lists no chat.
  Claude Code does not say which tab has focus, so it cannot pick that one.
- **Rename Existing Chats** runs the existing-sessions pass again, ignoring the record, and adds its counts to the message.
- `variant chat phase` and the `variant_chat_phase` tool report a session's phase: the id is `CLAUDE_CODE_SESSION_ID` or a session id given as `--chat-id` or `chatId`, whose transcript tells the session from a Cursor chat, and the session is recorded in `runtime.chats.claudeCode` and marked through the [extension socket](/vscode/socket-ipc#set-chat-emoji).
  A session marked over the socket is recorded only while the provider is on.

### Logging

The provider logs under the child category `claude-code`: that it started, with the config home, one info line per rename (session, reason, title), one when no `sessions` folder exists, and a debug summary per existing-sessions run.
The `[harvest]` and `[phase]` lines are the shared ones above.
