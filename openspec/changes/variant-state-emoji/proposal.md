## Why

A person runs several variants at once, each with one or more Cursor chats that work through the spec skills (`vw-spec-start`, `vw-spec-iterate`, `vw-spec-pipeline`, `vw-spec-wrapup`). Nothing in the Variant Worktrees view, the variants app or the chat list says how far a variant has got, so the person opens chats to find out which one is waiting for review or ready to wrap up.

## What Changes

- A variant gains a **spec phase**: the highest phase of the spec skills that has run on it. The phases are ordered `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`. A lookup table gives each phase one emoji. The phase never goes down.
- A new command `variant chat phase <phase>` records a phase. The skills call it as an early numbered step for the phase and as a `Done when` bullet for the done phase. The chat is found from `--chat-id`, else `CURSOR_CONVERSATION_ID`, else the chat that reported last on that variant. The command records the chat in `runtime.chats.cursor[]` (most recently used first, each `{id, title, phase}`) and the phase in `runtime.phase`.
- When a phase raises `runtime.phase`, the command asks the editor, over the extension socket, to put the phase's emoji in front of that chat's title.
- The Variant Worktrees view and the variants app show the phase emoji and a space before each variant's name.
- chat-renamer gains a command **Set chat emoji** (`chatId`, `emoji`) that replaces the leading emoji of a chat title, or puts one in front. `variant-vscode` embeds it like the other rename commands.
- The four spec skills report their phase through the new command.
- A setting `variant.phase.emoji` in `variants.yaml` overrides the emoji of any phase. The default table stays, the setting names only the phases it changes, and every view and the chat title read the resolved emoji.
- Two settings switch the display off: `variant.phase.treeEmoji` (`show` or `hide`) for the emoji in the views, and `variant.phase.titleEmoji` (`update` or `ignore`) for every edit of a chat title.
- When the editor starts, chats that the editor reports through its title events and whose title has no emoji get their phase back from what they said: the highest spec skill in their user prompts, read from Cursor's store or, failing that, from the agent transcripts. The chat that is titled with the slug of an active variant gets the phase emoji, an entry in `runtime.chats.cursor`, and raises `runtime.phase`; nothing already recorded is removed or reordered.
- Non-goals: detecting phases of live chats without the skills (hooks, git side effects), inferring that a skill finished, an MCP tool for the command, emoji for chats of other agents than Cursor, keeping the emoji when the chat is renamed later, and a Cursor-URI fallback when the editor extension is not running.

## Capabilities

### New Capabilities

- `variant-api/chat-phase`: the phases, their order and emoji, the recorded `phase` and `chats.cursor[]`, the record fields the views read, and the rule that decides when a chat gets an emoji.
- `variant-cli/chat-phase`: `variant chat phase <phase>`, its chat id resolution, output and exit codes.
- `chat-renamer-api/chat-emoji`: how an emoji is put in a chat title, and the editor-independent call that sets it.
- `chat-renamer/chat-emoji`: the **Set chat emoji** command of Chat Renamer and of Variant Worktrees.
- `chat-renamer-api/chat-prompts`: reading what the user said in a chat, from Cursor's store or the agent transcripts.
- `variant-vscode/chat-phase-harvest`: the phase of chats that predate the recording, found when the editor starts.
- `meta/spec-skills`: the spec skills report their phase with `variant chat phase`.

### Modified Capabilities

- `variant-config/cfg-settings`: the `variant.phase.emoji`, `variant.phase.treeEmoji` and `variant.phase.titleEmoji` settings.
- `variant-config/core`: the runtime state records `phase` and `chats`.
- `variant-vscode/ipc-endpoint`: a `setChatEmoji` request that the extension runs through the embedded renamer.
- `variant-vscode/variants-tree`: the phase emoji leads the label of a row.
- `variant-ui/variants-view`: the phase emoji leads the slug of a row.

## Impact

- `packages/variant-config`: `phase` and `chats` in the runtime and state file schemas, the phase table, `variants.local.yaml.schema.json`, the `variant.phase.emoji` setting and `variants.yaml.schema.json`.
- `packages/variant-api`: a `chatPhase` operation and client method, `phase` and `phaseEmoji` on variant records and `chats` in the verbose runtime, the editor request helper.
- `packages/variant-cli`: the `chat` command, completions, help.
- `packages/variant-ipc`, `packages/variant-vscode`: the `setChatEmoji` request handler, the tree label, `variant.setChatEmoji` in the manifest.
- `packages/chat-renamer-api`, `packages/chat-renamer-vscode`: title function, `setChatEmoji`, command id and manifest entry.
- `packages/chat-renamer-api/src/cursor`, `packages/chat-renamer-vscode`: reading the user prompts of a chat, and a title-event callback for the host. `packages/variant-vscode/src/cursor`: the harvest on title events.
- `packages/variant-ui`, `packages/variant-server`: the `Variant` model and the row.
- `.agents/skills/vw-spec-{start,iterate,pipeline,wrapup}/SKILL.md` and a script test that guards them.
- `README.md`, `docs/`, the changelogs of the root, `variant-vscode` and `chat-renamer`.
