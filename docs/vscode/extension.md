# Extension

The **Variant Worktrees** extension brings variants into VS Code and Cursor: a view of every variant, onboarding for a project that has none yet, the MCP server for your agents, and the chat renamer.
It is tested with Cursor and needs VS Code 1.101 or a host with Node.js 22.13 or newer.
How to install it is in [Installation](/guide/installation#_2a-extension-for-vscode-and-cursor).

The extension runs the lifecycle in-process, the same code as the CLI.

## Onboarding

Without a `variants.yaml` the Explorer and the activity-bar tree say `Variant Worktrees is not initialized in this workspace.` and offer **Onboard**.
Those welcomes stay the editor's `viewsWelcome` text, with no icon.
When the file exists but no worktrees have been created, both say `Variant Worktrees is not initialized, but no worktrees have been created yet.` and **Onboard** runs **Create variant**.
A one-time notification points at the Explorer section too.

**Variant: Initialize in this Repo** (and **Onboard**) shows a dialog titled **Initialize into workspace** in place of the variants tree.
The icon at the top right is 40×40.
The intro names Variant Worktrees and says `database` and `watches` only when those would be written, without naming the type or the watch keys.
A database or the watches are left out when none were detected.
The second sentence stays `This sets up this workspace from what it detects.`

- three checkboxes: write `variants.yaml` with autodetected values, add `<prefix>*` to `.gitignore`, and add variant-cli to `mise.toml`.
  In a workspace that already has a `variants.yaml` the first one is off.
  Under that checkbox, after the note about an existing file, a collapsed **Detected values** list shows the preview: abbreviation, prefix, branch when one was detected, database when one would be written, and each watch with its kind;
- a collapsed **Advanced** disclosure with **Prefix** and its input on one row (default `_v-`).
  The prefix line in **Detected values** follows the field;
- **Cancel** and **Initialize**, aligned to the right.

**Initialize** runs `variant init` inside the extension host, opens the written `variants.yaml` and confirms each step.
A step that fails keeps the dialog open with its message.
The steps are those of [`variant init`](/guide/commands#variant-init).
Opening the dialog previews that file and does not write it.

After a local commit in a workspace without `variants.yaml`, where a database and an application (Vite, NestJS or a package with a `watch` script) are detected, a notification such as `Detected postgres+vite, want to bootstrap Variant Worktrees in this repo?` offers **Bootstrap Variant Worktrees** once per workspace.

When `variants.yaml` uses names of an earlier version, the extension rewrites it and shows a warning with the actions **Open file** and **Undo**; see [Unknown keys and migration](/guide/configuration#unknown-keys-and-migration).

## Variants view

A **Variant Worktrees** section in the Explorer lists every variant of the first workspace folder.
The same rows are an activity-bar tree titled **Variant Worktrees**.
The activity-bar container is titled **Variant**, so the command palette shows **Variant: Focus on Variant Worktrees View**.
The section starts collapsed.
When the workspace already uses variants or looks ready for them, and `variant.autoExpand` is not `false`, it expands and the editor keeps focus.
A focused file inside the main checkout or a variant worktree highlights its row, without taking editor focus.
The view follows changes made by the CLI, an agent over MCP or another window within seconds.
`main` stays pinned first, under the UI server item.
A variant whose spec skills reported a phase uses that emoji as its row icon, drawn at 50% saturation and centered in a gray square that is dark gray in a dark theme and a darker light gray in a light theme, and the tooltip names the phase.
The label is the slug. The variants app still shows the emoji before the slug.
The emoji comes from [`variant chat`](/guide/cli#variant-chat); sorting still uses the slug.
[`variant.phase.treeEmoji`](/guide/configuration#variant-phase-treeemoji) set to `hide` takes the emoji out of the view, and the row then uses the monochrome mark `vw-mini-icon.svg`.

### Chats from before the phases

When Cursor reports the title of a chat that has no emoji, and that title is the slug of an active variant (trailing digits such as the `2` of `demo2` do not count), the extension reads what you said in that chat.
The highest spec skill command in it (`/vw-spec-start`, `-iterate`, `-pipeline`, `-wrapup` or `-archive`) gives the phase the chat started.
The chat then gets that phase's emoji, an entry in `runtime.chats.cursor` after the chats already listed, and raises the phase of the variant when it is ahead.
What the variant already recorded stays.
The prompts come from Cursor's chat store, or from the agent transcripts when the store has nothing of the chat.
Cursor reports a title only for chats it loads, so older chats are also found in the window of `variant.renameExistingDays`: at startup and whenever that setting changes, the chats whose first prompt came within that many days get the same treatment.
A chat is read once per session; a chat older than the window waits for a wider one.
[`variant.phase.titleEmoji`](/guide/configuration#variant-phase-titleemoji) set to `ignore` turns this off.

The harvest logs under `[harvest]`.
The recording that follows a `setChatEmoji` request logs under `[phase]`.
At the trace level of the **Variant Worktrees** log, `[harvest] harvested` gives the `title`, the `chatId`, the number of spec skill prompts (`skillRefs`), the `highestSkill` and its `phase`, `[harvest] window` gives the `trigger`, the `days`, the `notBefore` time and the number of `chats` of a window run, and `[harvest] chatBackfill` gives the `phase`, the `titlePhase` that the emoji of the title already shows, and the `action`, `none` or `updateTitle` with the `setTitleEmoji` it sets.
A title with an emoji, a title with no text, and a title that names no active variant are not logged.
When the window run finishes, a debug line `[harvest] done` gives the counts (`emoji`, `unmatched`, `outside`, `noskill`, `recorded`, `failed`, `ignored`) and `ms`.
The variants are listed once for that run.
`variant list` is not logged, from the CLI, from MCP, or from the extension.

The title bar has one launch control, **Open in external browser**, immediately right of Sort.
A click opens the UI server in the external browser.
While Option (Alt) is held, the second tooltip line is **Open Variants panel** and the click opens the Variants panel.
The gear at the right, **Variant Worktrees settings**, opens Settings filtered to this extension.
While Option (Alt) is held, the gear becomes the output icon, **Variant: Show Logs**, and the click shows the **Variant Worktrees** log in the Output panel.
When no UI server is running, opening the page starts one in the editor.
**Variant: Open Variants Panel** and **Variant: Open Variants in Browser** stay in the command palette and on the row context menu.
The panel shows the same list, in the same order, in an editor panel.
The panel has a variants list, a content frame and a watch log.
A variant URL is shown only while that watch is running.
The extension keeps an output channel `Variant Worktrees - <slug>` for a variant's watch log, including a watch started from the CLI, and the channel is removed when that variant is imploded.
A UI action's channel line ends with `@ui`.
The browser command opens the same page, and starts the server in the editor when none is running.

### Rows

Each row's icon is the phase emoji at 50% saturation, or `vw-mini-icon.svg` when the variant has none, centered in a gray square that is dark gray in a dark theme and a darker light gray in a light theme, with no outline.
A running row (`watching` or `up`) shows a green circle after the slug and does not recolor the slug.
A down row, including a stale one, shows no circle.
The label is the slug, the description is the uptime, and the tooltip names the state, mode, URL, worktree and whether `implode` would succeed.
A variant that exists only in the database has a small `d` after the slug.

| Control | What it does |
| --- | --- |
| Play | **variant watch**, detached, when the variant is down and that directory has a watch play would start. A down row with no watches shows no play control. The row shows a loading icon until every watch with a URL and a `ready` path has a live pid and answers 200 |
| Stop | brings a watching or up variant down |
| Open url | opens the URL of the row in the external browser, or in a Cursor browser tab while Alt is held. The browser opens once, when the last watch answers 200 |
| Explosion | `implode`, on every row except `main`, after a confirmation. It is muted when `implode` would fail: activating it writes the colored implode report to the extension output and asks whether to pass `--force` |
| Create variant | sits left of Sort; creates a variant |
| Sort | `Name (A→Z)`, `Name (Z→A)`, `Created (old→new)`, `Created (new→old)`, `Changed (old→new)` or `Changed (new→old)`; the setting is `variant.sort`. Sits immediately left of **Open in external browser** |
| Open in external browser | opens the UI server in the external browser, starting one in the editor when none is running. Option (Alt) opens the Variants panel |
| Variant Worktrees settings | the gear at the right of the title bar; opens Settings filtered to this extension. Option (Alt) turns it into **Variant: Show Logs** |
| Variant: Show Logs | shows the Output panel with the **Variant Worktrees** log channel selected; in the command palette, and the target of the Alt gear |

A failed watch, down or implode shows that error in a notification and in the extension log.
The context menu shows the watch output (`.cache/variant/watch.log`), opens the URL, the panel and the web page.
What a watch does while it starts is in [Runtime](/guide/runtime#starting), and the keys, reattaching and exit status of an attached watch are under [Watching](/guide/runtime#watching).

## Environment and Mise

The environment comes from Mise.
When Mise fails, a notification names the directory and Mise's message, and for an untrusted configuration offers **Trust**, which runs `mise -C <dir> trust --all` and repeats the action.
The setting [`variant.mise.binPath`](/guide/configuration#variant-mise-binpath) names the Mise executable when it is not on the `PATH` of the editor; a change applies without a reload.
The lookup order is in [Runtime](/guide/runtime#environment-through-mise), and the matching key of `variants.yaml` is [`variant.mise`](/guide/configuration#variant-mise).

## MCP server

The extension registers the `variant` MCP server for the open workspace in Cursor and VS Code, so an agent can create, watch and implode variants itself.
The tools and the client configuration for other editors are in [MCP Server](./mcp).

## Chat renamer

The extension embeds the full [Chat Renamer Extension](/chat-renamer/) functionality: it names a Cursor chat or a Claude Code session after the variant it works on, from the first prompt (`/chat-rename my-title`, `/vw-spec-start my-slug`, or a dragged worktree folder), numbers chats of the same name, and keeps the host awake while chats are active.
See [configuration](/chat-renamer/configuration).

### Claude Code

What each provider does, and how to opt out, is in [Providers](./providers).

Claude Code sessions work in VS Code and in Cursor, with no hook and no private API.
The extension reads the registry (`sessions/<pid>.json`) and the transcripts that Claude Code keeps under its config home, and writes a new title as a `custom-title` line in a transcript.

- A new session of this window is renamed from its first prompt, and gets its phase, the emoji of that phase on its title and an entry in `runtime.chats.claudeCode` of the variant, the way a Cursor chat does.
  [`variant.renameExistingDays`](/chat-renamer/configuration#chatrenamer-renameexistingdays) covers older sessions of the last days.
- The machine stays awake while a session of this window is working or running a shell command.
- The setting `variant.providers.enabled` (or [`chatRenamer.providers.enabled`](/chat-renamer/configuration#chatrenamer-providers-enabled) in `variants.yaml`) switches `Claude Code Extension` and `Cursor/Grok Build IDE` on or off by name.
- A Claude Code tab that is already open can keep its old title until it is reopened, because Claude Code does not watch its transcript for a new title.

## Palette Commands

Open the palette with `Cmd+Shift+P` (`Ctrl+Shift+P`).
The commands marked *needs a folder* appear only when a workspace folder is open.
The row actions of the Variants view (play, stop, open url, show output, implode) act on one variant and are not in the palette.

- **Variant: Initialize in this Repo** (needs a folder): Shows the [onboarding](#onboarding) dialog that runs [`variant init`](/guide/commands#variant-init).
- **Variant: Open Variants Panel** (needs a folder): Shows the list of variants in an editor panel, in the same order as the view.
- **Variant: Open Variants in Browser** (needs a folder): Opens the web page of the UI server in the browser, and starts that server in the editor when none is running.
- **Variant: Rename active chat**: Renames the active Cursor chat, or in VS Code and when Cursor lists no chat the Claude Code session of this window that was updated last, from its first prompt.
- **Variant: Rename Existing Chats**: Renames the Cursor chats and the Claude Code sessions of the last seven days again, ignoring which ones were examined before.
- **Create variant** (needs a folder): Asks for a slug in an input box, then runs [`variant create`](/guide/commands#variant-create) for it and refreshes the view.
  The schema is not created; that is `provision`.
