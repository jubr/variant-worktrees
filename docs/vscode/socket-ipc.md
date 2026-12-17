# Socket IPC

`config`, `create`, `list`, `provision`, `up`, `down`, `watch`, and `implode` run in `variant-api`.
The CLI and the MCP server call that logic in-process.
Those commands are not sent to the VS Code extension. The socket itself is `variant-ipc`.

The socket belongs to the [Extension](./extension); install it as described in [Installation](/guide/installation).

The extension's own views, the Variants view and the panel, call `variant-api` in-process inside the extension host for `list`, `watch`, `down` and `implode`.
Those calls do not use the socket, and a socket request with one of the lifecycle names above still fails.
What each of those commands does is in [Commands](/guide/commands), and what a watch does at run time is in [Runtime](/guide/runtime#watching).

Requests that need the editor are the socket traffic.
Each request line is one JSON object, `{"name":"<command>","args":{...}}`.
The success response line is the handler's return value, with no extra envelope.

## Socket file

`resolveMainVscodeDir` returns the absolute path of the main checkout `.vscode` directory.
It does not create that directory and it does not append a file name.
The socket file is `vw.sock` inside the directory `resolveMainVscodeDir` returns.
That is the first of up to three socket paths; see [Fallback paths](#fallback-paths).

A `.vscode` directory inside a `_v-*` worktree is never that directory.
A package `.vscode` that has no `settings.json` loses to the main checkout `.vscode` when that directory contains `settings.json`.

## Fallback paths

A Unix socket path holds at most 103 characters on macOS, and the Node of the editor refuses a longer one.
A start directory therefore maps to an ordered list of socket paths, and the same list for every process of one user:

1. `{resolveMainVscodeDir}/vw.sock`
2. `$TMPDIR/variant-worktrees/vw-<hash>.sock`, only when `$TMPDIR` is set and names another location than the third path.
   It is a late candidate and not one to rely on: `$TMPDIR` differs between CI jobs, sandboxes and shells, so a process with another `$TMPDIR` does not find a socket bound here.
3. `vw-<hash>.sock` in the directory `variant-worktrees` of the platform's temporary location: `/tmp` on macOS and Linux, `AppData\Local\Temp` of the home directory on Windows.
   It does not depend on any environment variable.

`<hash>` is the first 12 hexadecimal digits of the SHA-256 of the `resolveMainVscodeDir` result.

The extension binds the first path that works and tries the next one when a bind fails, for example because the path is too long.
Each skipped path is a warning in the Variant Worktrees log channel, naming the path, the reason and the next candidate.
When no path binds, the channel has one error naming all of them, and the activation goes on without a socket.
A path where another listener already accepts connections is not skipped; the start fails there.
A directory outside `.vscode` is created for its owner only, and an existing one is used only when it belongs to you and allows no access to group or others.
The CLI and the MCP server connect to the first path of the list that accepts a connection; an editor that is not running is not a warning.

An extension that binds `vw.sock` or a fallback path is not found by a `variant` command from before this change, which looks for the older file name.
The extension warns when the `variant` command that Mise provides for the workspace is older than the first release that knows the new paths, with a `mise upgrade` button.

## Linked checkout

The container's `AGENTS.md` is a symlink to the main checkout, and the container `.vscode` entry is a symlink to the same `.vscode` directory.
For a worktree such as `_v-lib-ipc`, a nested path inside that worktree, the container root, or the main checkout, `resolveMainVscodeDir` is the main checkout's `.vscode`.
The socket path is `variant-worktrees/.vscode/vw.sock`.
A `settings.json` file inside the worktree does not move the socket.

## Single repo

The directory that contains the real `AGENTS.md` also contains the `_v-*` worktrees.
`resolveMainVscodeDir` is that directory's `.vscode`, whether resolution starts at a worktree, a nested path inside the worktree, or the repo root.
The socket path is `.vscode/vw.sock` on that directory.
A worktree `.vscode`, including one that contains `settings.json`, is not the endpoint.

## Set chat emoji

`variant chat phase` sends `{"name":"setChatEmoji","args":{"chatId":"<id>","emoji":"<emoji>"}}` when a phase rises.
The extension runs the `variant.setChatEmoji` command of the embedded [chat renamer](/chat-renamer/#palette-commands) with both values and answers `{"title":"<title>"}`, the title the chat now has.
A missing or non-string argument, a renamer that is switched off with `variant.enable`, a project that sets [`variant.phase.titleEmoji`](/guide/configuration#variant-phase-titleemoji) to `ignore`, and a chat that Cursor does not list answer an error response with a message.
After the title is written, the extension records the chat: when the emoji is the emoji of a spec phase and the title names an active variant (its slug, trailing digits ignored), the chat is added to `runtime.chats.cursor` and the phase of the variant becomes the highest of its value and the phase of the emoji.
A failing recording is logged and does not change the response.
The request is an editor request, not a lifecycle command: it starts and stops no variant.
