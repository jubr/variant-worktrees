# Chat Renamer Extension

Renames the Cursor chat, and the Claude Code session in VS Code and Cursor, from its first prompt.
`variant-vscode` embeds it.
If the standalone Chat Renamer extension is installed in the same window, `variant-vscode` owns renaming and the standalone copy stays idle.

## Slash command

`/chat-rename my-title` sets that title. `/chat-rename "two words"` and `/rename-chat` do the same.
A slash-command title is literal and is not numbered.

## Activation patterns

Each line of the first prompt is tested against [`chatRenamer.activationPatterns`](./configuration#chatrenamer-activationpatterns).
A match renames the chat to the first capture group, or to the whole match when there is no group.
An empty list turns patterns off.

With the defaults:

- `/vw-spec-start my-slug` becomes `my-slug`
- `/vw-spec-start @_work-my-slug` becomes `my-slug`
- `/vw-spec-iterate @/path/_v-my-slug` (a worktree folder dragged into the chat) becomes `my-slug`

[`variant.prefix`](../guide/configuration#variant-prefix) (default `_v-`) is the worktree-folder prefix those paths use.
Set [`chatRenamer.worktreePrefixes`](./configuration#chatrenamer-worktreeprefixes) to replace it.
An empty list turns that path derivation off; `/vw-spec-start @_work-my-slug` still becomes `my-slug`.

A pattern title with no trailing digits is numbered against the other open chats that share its base: `abc` becomes `abc2` when `abc` is already open.
A title you type with trailing digits, such as `abc7`, stays `abc7`.
A chat whose current title already has that base is left as it is.

## Claude Code

The renamer also follows the sessions of the Claude Code extension in this window, in VS Code and in Cursor.
It uses no hook and no private API: it reads what Claude Code writes under its config home (`~/.claude`, or the folder in `CLAUDE_CONFIG_DIR`, also when the `claudeCode.environmentVariables` setting sets it).

- **Rename.**
  A session of this window (started by the Claude Code extension, in a folder you have open) that starts after the renamer is renamed from its first prompt, with the same rules as a Cursor chat: a slash command or an activation pattern, at most 30 seconds old, numbered against the other sessions and open tabs.
  The title is written as a `custom-title` line at the end of the session's transcript, the way the Claude Code extension renames a session.
  A tab that is already open can keep its old title until it is reopened.
- **Existing sessions.**
  [`chatRenamer.renameExistingDays`](./configuration#chatrenamer-renameexistingdays) covers Claude Code sessions in the same window as Cursor chats.
- **Awake.**
  While a session of this window is working or running a shell command, the process of [Awake](#awake) is held, as for a Cursor turn.
  A permission prompt and an idle session do not hold it.
- **Providers.**
  [`chatRenamer.providers.enabled`](./configuration#chatrenamer-providers-enabled) switches `Claude Code Extension` and `Cursor/Grok Build IDE` on or off, each by name, without a reload.
  Both are on by default.

What each provider does, category by category, is in [Providers](/vscode/providers).

In an editor that is not Cursor and has no Cursor agent-host API, such as VS Code, the Cursor part stays off and the log says so once at info level.
A Cursor build without that API is an error: the log and a warning message name the missing event.

## Existing chats

[`chatRenamer.renameExistingDays`](./configuration#chatrenamer-renameexistingdays) (default `7`, `0` turns it off) also renames chats created in that window before the editor started.
Numbering follows creation order.
Each chat is examined once, so a title you change by hand later stays.
**Variant: Rename Existing Chats** runs that pass again and ignores the memory, still inside the day window.

## Awake

[`chatRenamer.awake.when`](./configuration#chatrenamer-awake-when) is `chatsActive` by default.
Awake follows this window's turn events and also polls the first 20 last-focused composers every 5 seconds.
While one of those turns is in progress, including tool work of that turn, one `caffeinate` process holds the Mac awake.
A chat in another workspace does not count. An open, selected, or idle chat does not start it.
A row that Cursor left behind after a turn does not count either: a leftover chat-generation marker alone, or an unfinished-run time older than 30 minutes.
A turn the watcher still has open keeps the process however long it runs. `never` does not run it.
The command is [`chatRenamer.awake.cmd`](./configuration#chatrenamer-awake-cmd), by default `/usr/bin/caffeinate -disu -w ${extensionHostPid}`.
It is split on spaces and run without a shell, so it must stay in the foreground.
`${extensionHostPid}` is replaced with this extension host's pid.
A command that waits on that pid, like the default, exits when that host exits; any other command can outlive a host that is killed.
Any `awake.cmd` is tried, once at startup for up to 1 second with no chat running, so a command that cannot be executed logs one `[awake]` warning right after the startup line and is not warned about again.
After this host's last turn, [`chatRenamer.awake.graceDelaySecs`](./configuration#chatrenamer-awake-gracedelaysecs) (default `180`, `0` stops at once) keeps that process.
The startup line names the sources that run: `agentHost`, `poll` and `claudeCode`, joined with `+`, or `none`.
At Trace level the poll writes one `[awake] activity` line when its result flips, naming the composer ids that hold the process, so a process that does not stop can be traced to a chat.
`variant.log.highVolumeCategories` is an opt-in checkbox list whose first entry is `awake.agentHostEvents`.
`variant.enable` does not turn this off.

## Triggers

[`chatRenamer.trigger`](./configuration#chatrenamer-trigger) is `titleEvent` by default: the first title Cursor assigns while the editor is running is checked, and the prompt must be at most 30 seconds old.
Only its first [`chatRenamer.titleEventPromptLines`](./configuration#chatrenamer-titleeventpromptlines) lines (default `10`) are tested for a request; the other triggers and the palette commands read the whole prompt.
`hook` writes a `beforeSubmitPrompt` hook ([`chatRenamer.hookScope`](./configuration#chatrenamer-hookscope): `workspace` or `user`) so a lone slash command is blocked and the title is taken literally.
A prompt that only matches a pattern still goes to the model.

Options live in [Configuration](./configuration#options).
Editor settings you set explicitly win over `variants.yaml`.

## Palette Commands

The standalone extension has two commands.

- **Chat Renamer: Rename active chat**: Renames the selected chat that Cursor lists as most recently updated, or the most recently updated chat when none is selected, from its first prompt.
  It applies the [activation patterns](./configuration#chatrenamer-activationpatterns), numbers the title against the other open chats, and reads the whole prompt.
- **Chat Renamer: Rename Existing Chats**: Runs the pass for the chats of the last [`chatRenamer.renameExistingDays`](./configuration#chatrenamer-renameexistingdays) days again.
  It ignores the memory of chats that were examined before, so a title you changed by hand is renamed too, still inside the day window.

Both commands take Claude Code sessions as well, while `Claude Code Extension` is [enabled](/vscode/providers#opt-out-in-settings).
**Rename active chat** takes the Cursor chat first and, in VS Code or when Cursor lists no chat, the Claude Code session of this window that was updated last.
**Rename Existing Chats** runs the pass of each enabled provider and adds up the counts.

In `variant-vscode` the same two commands are titled **Variant: Rename active chat** and **Variant: Rename Existing Chats**.

### Set chat emoji

`chat-renamer.setChatEmoji(chatId, emoji)` (`variant.setChatEmoji` in `variant-vscode`) puts one emoji in front of the title of a chat and returns the new title.
It is not in the palette: it is for other extensions, scripts and the [extension socket](/vscode/socket-ipc#set-chat-emoji), which [`variant chat`](/guide/cli#variant-chat) uses to mark a chat with the phase of its variant.
An emoji at the start of the title is replaced, with or without a space after it, and a title that already reads `<emoji> <title>` is not renamed again.
A leading emoji does not count when titles are compared or numbered, so `🔨 demo` and `demo2` share the base `demo`.
The command returns `false` and shows a warning when `enable` is `false`.
It fails when the chat is not in Cursor's session catalog or has no title yet.
An id that is a Claude Code session, while `Claude Code Extension` is enabled, is marked the same way by a `custom-title` line in its transcript.
`renameChat` and `renameChatFromPrompt` take such an id too.

## Logging

Activity is logged to the **Variant Worktrees** log channel, which **Developer: Show Logs…** lists.
The first prompt lines the title event read appear at Trace level, and each new chat gets one `[title-event] decision` line (matched or not, which pattern, rename/keep/ignore, and why).
A rename that fails shows a notification with the cause.
**Rename active chat** takes the selected chat that Cursor lists as most recently updated, or the most recently updated chat when none is selected; at Trace level its `[active-chat]` entries show the selection Cursor returned, the catalog entries considered and the chat chosen, and a run that renames nothing logs an `[active-chat] not renamed` warning with the reason.
