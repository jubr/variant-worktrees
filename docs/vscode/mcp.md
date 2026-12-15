# MCP Server

`variant mcp` starts an MCP server that exposes database variant lifecycle operations to MCP clients.
It is part of the `variant` command: no second executable is installed.


Parameters marked <span class="mandatory">*</span> are mandatory.

## Setup

The [Variant Worktrees extension](./extension) registers the `variant` server for the open workspace in Cursor and VS Code.
[Installation](/guide/installation) covers installing the CLI and the extension.
The `mcp.json` snippet stays the setup for other clients.

Run the server with a workspace configuration:

```bash
variant mcp --config /workspace/variants.yaml
```

MCP client configuration:

```json
{
  "mcpServers": {
    "variant": {
      "command": "variant",
      "args": ["mcp", "--config", "/workspace/variants.yaml"]
    }
  }
}
```

## Basic commands

Every tool is the command of the same name in [Commands](/guide/commands), run in-process.
Each tool below says only what differs from that command, and lists the parameters it takes.
`slug` is optional for the operations that support git worktree detection, and an explicit slug always takes precedence.
Every result is returned as JSON text.

### `variant_bootstrap`

[`variant bootstrap`](/guide/commands#variant-bootstrap) in the working directory of the server.
It returns what each step did: the root, the checkout, each symlink with its status, the Mise file, the trust of the clone and the `init` result.
It acts in-process, not through the editor.

| Parameter | Type | Description |
| --- | --- | --- |
| `url` | string <span class="mandatory">*</span> | Git URL to clone |
| `branch` | string | Branch or tag to check out; default is the default branch of the remote |
| `root` | string | Root folder, relative to the working directory; default is the abbreviation of the checkout name |
| `mainDir` | string | Directory name of the checkout in the root; default is the last segment of the URL |
| `abbr` | string | Project abbreviation ([`variant.abbr`](/guide/configuration#variant-abbr)); default is derived from the checkout name |
| `symlinks` | string | Comma-separated names linked from the root into the checkout; default `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md` |
| `miseTrust` | `yes` or `no` | Run `mise trust --all` in the clone before the init steps, default `no` |
| `prefix` | string | Worktree directory prefix, default `_v-` |
| `variantsYaml` | `yes` or `no` | Write `variants.yaml`. Default `yes` |
| `gitignore` | `yes` or `no` | Add the worktree pattern to `.gitignore`. Default `yes` |
| `miseVariant` | `yes` or `no` | Add the variant CLI to the Mise configuration. Default `yes` |
| `force` | boolean | Replace the `variants.yaml` of the clone when it exists |

### `variant_init`

[`variant init`](/guide/commands#variant-init) runs in the server's working directory and returns what each step did, including the Bun check.
With `bootstrap` `yes` it also returns `layout`: the folder that stayed, the checkout, each symlink, the Mise file, the trust step, and the linked worktrees.
It acts in-process, not through the editor.

| Parameter | Type | Description |
| --- | --- | --- |
| `bootstrap` | `yes` or `no` | Move this checkout into a child directory and keep this directory, default `no` |
| `symlinks` | string | Comma-separated names linked from the root into the checkout; default `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md`. Applies when `bootstrap` is `yes` |
| `mainDir` | string | Directory name of the checkout in this directory; default is the last segment of the origin URL. Applies when `bootstrap` is `yes` |
| `miseTrust` | `yes` or `no` | Run `mise trust --all` in the checkout before the init steps, default `no`. Applies when `bootstrap` is `yes` |
| `prefix` | string | Worktree directory prefix, default `_v-` |
| `variantsYaml` | `yes` or `no` | Write `variants.yaml`. Default `yes` |
| `gitignore` | `yes` or `no` | Add the worktree pattern to `.gitignore`. Default `yes` |
| `miseVariant` | `yes` or `no` | Add the variant CLI to the Mise configuration. Default `yes` |
| `force` | boolean | Replace the `variants.yaml` of this directory when it exists |

### `variant_config`

[`variant config`](/guide/commands#variant-config): the resolved configuration.

| Parameter | Type | Description |
| --- | --- | --- |
| `verbose` | boolean | Full output of quiet steps |

### `variant_list`

[`variant list`](/guide/commands#variant-list): the state and the database variants with their mode, uptime and watch log file.
With `verbose` every item carries all meta information, the same as `variant_status`.
With [`db.multi`](/guide/configuration#db-multi) set, items carry `schemas`.

| Parameter | Type | Description |
| --- | --- | --- |
| `verbose` | boolean | All meta information of every variant |

### `variant_status`

[`variant status`](/guide/commands#variant-status): the facts of `variant_list` plus a `runtime` object with the runtime state: mode, directory, database settings with the password hidden, and per watch the port, pid, URL, liveness and uptime.
An unknown slug is an error.
With [`db.multi`](/guide/configuration#db-multi) set it carries `schemas`.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `verbose` | boolean | Full output of quiet steps |


## Lifecycle commands

### `variant_create`

[`variant create`](/guide/commands#variant-create). A failure includes the command to run again.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `from` | string | Commit, tag, or branch a new variant branch starts at. Omitted, it starts at [`variant.baseBranch`](/guide/configuration#variant-basebranch) |
| `pullFf` | boolean | Fast-forward the start branch before a new variant branch is created |
| `miseInstall` | string | `bg`, `sync` or `no`. Omitted, it is `bg`, and `bg` writes `{worktree}/.cache/variant/mise-install.log` |
| `verbose` | boolean | Full output of quiet steps |

### `variant_provision`

[`variant provision`](/guide/commands#variant-provision): install, env file, `up`, step and seed commands.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `from` | string | Commit, tag, or branch a new variant branch starts at |
| `pullFf` | boolean | Fast-forward the start branch before a new variant branch is created |
| `miseInstall` | string | `bg`, `sync` or `no`. Passed through to create; omitted, it is `sync` |
| `verbose` | boolean | Full output of quiet steps |

### `variant_up`

[`variant up`](/guide/commands#variant-up), after provision and seed.
It returns the mode, worktree, database target, and the port, URL and container name of each watch.
`up` does not take `miseInstall`.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `from` | string | Commit, tag, or branch a new variant branch starts at |
| `pullFf` | boolean | Fast-forward the start branch before a new variant branch is created |
| `verbose` | boolean | Full output of quiet steps |

### `variant_watch`

[`variant watch`](/guide/commands#variant-watch), always detached: a tool call cannot stay attached to a console, so `detach` is fixed and is not a parameter.
It returns the pids, ports and URLs.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `from` | string | Commit, tag, or branch a new variant branch starts at |
| `pullFf` | boolean | Fast-forward the start branch before a new variant branch is created |
| `miseInstall` | string | `bg`, `sync` or `no`. Passed through to create; omitted, it is `sync` |
| `reprovision` | boolean | Drop the schemas before provisioning again |
| `verbose` | boolean | Full output of quiet steps |

Each output line is prefixed `[name]` and appended to `.cache/variant/watch.log` in the worktree (see `log` of `variant_status`).
A detached watch writes no ready-probe line.
[`output.mode`](/guide/configuration#variant-watches-key-output-mode) `tty` gives a watch a terminal, so color is in that log, and an omitted mode stays `no-tty` here, because this server does not see editor extensions.

### `variant_down`

[`variant down`](/guide/commands#variant-down): stops the processes and containers of a variant and keeps its data.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `verbose` | boolean | Full output of quiet steps |

### `variant_deprovision`

[`variant deprovision`](/guide/commands#variant-deprovision): stops the watches and drops the schemas.
A `deprovision` step replaces the drop. It refuses `main` and leaves the worktree.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `verbose` | boolean | Full output of quiet steps |

### `variant_implode`

[`variant implode`](/guide/commands#variant-implode).
It refuses `main` and work that is not merged into [`variant.baseBranch`](/guide/configuration#variant-basebranch), including a branch started with `from`; the error names `force`, which overrides the gate.
There is no `variant_destroy`; `variant_implode` replaces it.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `force` | boolean | Implode work that is not merged and a worktree with local changes |
| `branchRm` | `yes` or `no` | `yes` or `no`. Omitted, it is `yes`, and `no` keeps the local branch |
| `verbose` | boolean | Full output of quiet steps |

## Chat

### `variant_chat_phase`

[`variant chat`](/guide/cli#variant-chat) records a spec phase.
The caller passes the chat id: the tool call does not include it, and the tool does not read `CURSOR_CONVERSATION_ID` or `CLAUDE_CODE_SESSION_ID`.

| Parameter | Type | Description |
| --- | --- | --- |
| `slug` | string | Variant slug; defaults to the current git worktree |
| `phase` | string <span class="mandatory">*</span> | `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, or `wrapup-done` |
| `chatId` | string <span class="mandatory">*</span> | Pass the unchanged output of `printenv CURSOR_CONVERSATION_ID` (`printenv CLAUDE_CODE_SESSION_ID` in Claude Code). The tool call does not include the chat id |
| `title` | string | Title of this chat to record. Omit when unknown |
| `editor` | string | `cursor` or `claudeCode`: where the chat lives. Omitted, it is `cursor`. Pass `claudeCode` for a Claude Code session |
