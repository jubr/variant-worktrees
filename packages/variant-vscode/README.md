# Variant Worktrees

**Isolated work+db for agents+yourself :: watches, seed, implode :: cli, mcp & vscode**

📖 **[Read the documentation](https://jubr.github.io/variant-worktrees/)**

## Why

Three agents, one repository, one database. Each agent wants its own branch, its own dev servers, and its own data. Git worktrees give every agent its own checkout, but the database stays shared: one agent's migration breaks the others, a seed script wipes your test data, and two dev servers fight over port 3000.

A **variant** closes that gap. It is a git worktree that comes with its own database schema (PostgreSQL, MySQL, or a SQLite file), its own storage directory, and its own free ports. You get a place where an agent, or you, can change anything without touching anyone else's work. When the work is merged, the variant disappears completely.

## How it works

You describe your project once in `variants.yaml`. Then these commands control lifecycle of a variant:

```bash
variant watch -s feature-forty-two     # create the worktree and database, seed it, start the dev servers
cd ../_v-feature-forty-two
# ... work, browse, commit ...
variant implode                        # detect slug from dir, stop everything, drop the database, remove clean worktree
```

- `variant create -s $slug [--from {branch}] [--pull-ff] [--mise-install=bg|sync|no]` creates the feature worktree and its state. Omit `--from` to start at `variant.baseBranch`. `--pull-ff` fast-forwards that start branch before a new variant branch is created. `--mise-install` defaults to `bg`: when the worktree has a Mise config, `create` runs `mise trust --all` and `mise install` in the background. Schema creation is `provision`.
- `variant provision` creates the schema and runs install, env, up, and seed. Creates the worktree when it is missing.
- `variant watch [--detach] [--reprovision]` runs the watches on the host when UI or tests need them. Creates and provisions when those are missing. `--reprovision` drops the schemas before provisioning again.
- `variant down` stops the watches and containers and leaves schemas, data, and the worktree.
- `variant deprovision` stops the watches and drops that slug's schemas. The worktree stays.
- `variant implode [--force] [--branch-rm=yes|no]` deprovisions, drops storage, and removes the worktree when the branch is merged, then removes the local branch. `--branch-rm=no` keeps it. The default is `yes`.

Ports, pids, URLs are in `{worktree}/.cache/variant/state.yaml`. Logs in `{worktree}/.cache/variant/watch.log`, each line prefixed `[name]`. A watch with `output.mode: tty` is given a terminal, so the log keeps its color. Otherwise the watch runs with pipes and a warning. A colored line ends with an ANSI reset, and the log starts with one line `[watch] {args} mode=tty # set to 'no-tty' likely suppresses ansi escape sequences`, where `{args}` is the invocation flags such as `--detach`. Omit `output.mode` and the extension uses `tty` when an enabled extension's description contains both `log` and `ansi`, otherwise `no-tty`.
When you work inside a variant worktree yourself, the slug comes from the branch, so you can leave out `-s`.

Install the `variant` CLI into a project with [mise](https://mise.jdx.dev):

```bash
mise use packslip:jubr/variant-worktrees
```

## Describe your project once

```yaml
variant:
  abbr: vw
  steps:
    seed:
      cmd: npm run db:seed
  watches:
    fe:
      kind: vite
      dir: fe
      watch: npm run dev
      url: http://${slug}.${abbr}.localhost:${port}
    be:
      kind: nestjs
      dir: be
      up: npm run db:migrate
      watch: npm run start:dev
```

Vite and NestJS apps are detected automatically, so a small project may need no watches at all. Database settings are read from the environment (as `mise env` prints it), then explicit `db` values override them. `variant init` writes a first `variants.yaml` from what it detects. Every option, including templates, steps, and the `implode` safety rules, is in the [configuration guide](https://jubr.github.io/variant-worktrees/guide/configuration).

When `variants.yaml` is tracked by git without uncommitted changes (or untracked, with the old text saved as `variants.yaml~`), the extension rewrites it and shows a warning with the actions **Open file** and **Undo**; the change is a plain `git diff`, or the backup. `VARIANT_MIGRATE=0` turns the rewrite off.

## Let your agents drive

The Variant Worktrees extension auto-registers the `variant` MCP server for the open workspace in Cursor and VS Code. The `mcp.json` snippet stays the setup for other clients. The same operations are available there, so Cursor, Claude, or any MCP client can create, watch, and implode variants itself. Configure the client to run `variant mcp`, the same executable as the command line; there is no separate MCP executable:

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

The tools are `variant_init`, `variant_config`, `variant_list`, `variant_create`, `variant_switch`, `variant_provision`, `variant_up`, `variant_down`, `variant_watch`, and `variant_implode`. See the [MCP guide](https://jubr.github.io/variant-worktrees/vscode/mcp).

## See your variants

A **Variant Worktrees** section in the Explorer lists every variant of the first workspace folder. It starts collapsed. The same rows are an activity-bar tree titled **Variant Worktrees**. The activity-bar container is titled **Variant**, so its focus command is **Variant: Focus on Variant Worktrees View**. Its icon is `vw-mini-icon.svg`. When the workspace already uses variants or looks ready for them, and `variant.autoExpand` is not `false`, the section expands and the editor keeps focus. A focused file inside the main checkout or a variant worktree highlights that row in a visible Variant Worktrees tree and does not take editor focus. The one-time onboarding notification focuses that section. Without a config file the section says `Variant Worktrees is not initialized in this workspace.` and offers **Onboard**. That welcome, and the empty-list welcome `Variant Worktrees is not initialized, but no worktrees have been created yet.`, stay `viewsWelcome` text with no icon. `main` stays pinned first, above the other variants and under the UI server item.

**Create variant** sits immediately left of **Sort**, which is immediately left of **Open in external browser**. A click opens the UI server in the external browser. While Option (Alt) is held, the second tooltip line is **Open Variants panel** and the click opens the Variants panel. The gear at the right, **Variant Worktrees settings**, opens Settings filtered to this extension. While Option (Alt) is held, the gear is the output icon and the click runs **Variant: Show Logs**, which shows the **Variant Worktrees** log channel in the Output panel (it is also in the command palette). When no UI server is running, opening the page starts one in the editor. The palette commands stay **Variant: Open Variants Panel** and **Variant: Open Variants in Browser**. Sort labels are `Name (A→Z)`, `Name (Z→A)`, `Created (old→new)`, `Created (new→old)`, `Changed (old→new)`, and `Changed (new→old)`. The same choice is the setting `variant.sort` (default `name-asc`). Created order uses `runtime.createdAt` (`YYYY-MM-DD_HH:MM:SS`), read as local time, or the directory creation time when that stamp is missing. Changed is the later modification time of the variant directory and `.cache/variant/state.yaml`. A missing time sorts as older.

Each row's icon is the phase emoji at 50% saturation, or `vw-mini-icon.svg` when the variant has none, centered in a gray square that is dark gray in a dark theme and a darker light gray in a light theme with no outline. A running row shows a green circle after the slug and does not recolor the slug. A down row shows no circle. The label is the slug. The uptime is the description, and the tooltip names the state, mode, URL, worktree and whether implode would succeed. The variants app still leads with the emoji. A variant that exists only in the database has a space and a superscript d after the slug (a superscript 2 when that glyph cannot be shown).

- Inline: when the row has a URL, **Open url** sits immediately left of the run control, with the same external-link icon as **Open Variants in Browser**. A click opens that URL in the external browser (tooltip `Open url in external browser`). While Alt is held the tooltip is `Open url in Cursor browser` and the click opens a Cursor browser tab. The play icon is **variant watch** and starts a detached `watch` when the variant is down and that directory has a watch play would start. A down row with no watches shows no play control. After this view starts it, the row stays on a loading icon until every watch that has both a URL and a `ready` path has a live pid and a GET of that URL joined with `ready` returns 200. The extension log records `[watch] {name} URL try {url}` on the first check and `[watch] {name} URL 200 {url}` on the first 200, and does not repeat them. The external browser opens the row URL once when the last 200 arrives. A watch with no URL, or no `ready` path, is not fetched and is not opened. A square **Stop** brings a watching or up variant down. The explosion control sits at the right of every row except `main` and removes the variant after a confirmation. It is muted when implode would fail. Activating the muted explosion writes the colored implode report (added hunk lines green, removed hunk lines red) to the extension output, then asks whether to pass `--force`, with **Cancel** and **Force**. **Force** implodes with `--force` and does not open the clean confirmation. A failed watch, down, or implode shows that error in a notification, and the extension log records it. While an action runs the item shows a progress icon.
- Context menu: show the watch output (the `.cache/variant/watch.log` file), open the URL, open the panel, open the web page.

## Set up a project

**Variant: Initialize in this Repo** shows a dialog titled **Initialize into workspace** in place of the variants tree. The icon at the top right is 40×40. The intro names Variant Worktrees and says `database` and `watches` only when those would be written, without naming the type or the watch keys, and always ports. The first checkbox is unchecked and labelled **Migrate to workspace layout**. When the folder has other git checkouts, linked git worktrees move next to the checkout and keep their names. The word workspace links to the Workspace guide and opens outside the webview. Checking it reveals indented rows: Symlinks, main-dir, and Mise radios, with don't trust selected. Then **Write variants.yaml with autodetected values**, **Add variant-cli to mise.toml**, and **Add _v-* to .gitignore**. A collapsed **Detected values** list of the preview sits under the variants.yaml checkbox, a collapsed **Advanced** disclosure has **Prefix** and its input on one row (default `_v-`), and `Cancel` and **Initialize** sit aligned to the right. The prefix line in **Detected values** follows the field. Opening the dialog previews `variants.yaml` and does not write it. **Initialize** with the box unchecked omits the migration. **Initialize** runs `variant init` inside the extension host, opens the written `variants.yaml` and confirms each step; a step that fails keeps the dialog open with its message. In a workspace that already has a `variants.yaml` that checkbox is off. **Onboard** in the section opens the same dialog.

After a local commit in a workspace without `variants.yaml` where a database and an application (Vite, NestJS or a package with a `watch` script) are detected, a notification such as `Detected postgres+vite, want to bootstrap Variant Worktrees in this repo?` offers `Bootstrap Variant Worktrees` once per workspace.

The environment comes from Mise. When Mise fails, a notification names the directory and Mise's message, and for an untrusted configuration offers **Trust**, which runs `mise -C <dir> trust --all` and repeats the action. `variant.mise.binPath` names the Mise executable when it is not on the `PATH` of the editor; a change applies without a reload.

## Chat Renamer

Every agent chat deserves a name that says which variant it works on. This extension renames a Cursor chat from its first prompt:

- `/chat-rename my-title` sets that title.
- `/vw-spec-start my-slug` becomes `my-slug`, using the activation patterns in your settings.
- A worktree folder dragged into the chat, such as `@/path/to/_v-my-slug`, becomes `my-slug`.
- Chats with the same name are auto-numbered: `my-slug`, `my-slug2`, `my-slug3`.

It also renames the chats you already have from the last seven days. The palette commands are **Variant: Rename active chat** and **Variant: Rename Existing Chats**. Options live in the `chatRenamer` section of `variants.yaml` or in the `variant.*` editor settings; see the [chat renamer guide](https://jubr.github.io/variant-worktrees/chat-renamer/). Renaming is experimental, since it relies on Cursor internals that can change in any release.

## Learn more

- [Getting started](https://jubr.github.io/variant-worktrees/)
- [Every `variant` command](https://jubr.github.io/variant-worktrees/guide/commands)
- [Configuration](https://jubr.github.io/variant-worktrees/guide/configuration)
- [MCP server](https://jubr.github.io/variant-worktrees/vscode/mcp)
- [Chat renamer](https://jubr.github.io/variant-worktrees/chat-renamer/)
- [Source and issues](https://github.com/jubr/variant-worktrees)

MIT licensed.
