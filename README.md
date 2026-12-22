# variant-worktrees

![variant-worktrees](https://raw.githubusercontent.com/jubr/variant-worktrees/main/packages/variant-vscode/media/icon-256.png)

**Isolated work+db for agents+yourself :: watches, seed, implode :: cli, mcp & vscode**

📖 **[Read the documentation](https://jubr.github.io/variant-worktrees/)**

## Why

Three agents, one repository, one database. Each agent wants its own branch, its own dev servers, and its own data. Git worktrees give every agent its own checkout, but the database stays shared: one agent's migration breaks the others, a seed script wipes your test data, and two dev servers fight over port 3000.

A **variant** closes that gap. It is a git worktree that comes with its own database schema (PostgreSQL, MySQL, or a SQLite file), its own storage directory, and its own free ports. You get a place where an agent, or you, can change anything without touching anyone else's work. When the work is merged, the variant disappears completely.

It complements the agentic workflow: several agents work in their own variants while you watch the progress live.

## How it works

You describe your project once in [`variants.yaml`](https://jubr.github.io/variant-worktrees/guide/configuration#variant-options). Then three commands cover the whole life of a variant. `watch` creates it and runs the project there, you or an agent do the work inside it, and `implode` removes it.

### Agent

An agent names the variant and stays in its own directory:

```bash
variant watch -s feature-forty-two
# do the work
variant implode -s feature-forty-two
```

`watch` creates the worktree `_v-feature-forty-two` (next to the repository when a parent `AGENTS.md` symlinks into it, else inside it; see `variant.root`), starts the dev processes, and keeps them up so you can see the progress. `implode` stops them and removes the worktree.

### Human

You step into the worktree and work there yourself:

```bash
variant create -s feature-forty-two
cd _v-feature-forty-two
variant watch
# browse, edit, commit, and push
variant implode # implies down
```

After `cd`, the slug comes from the branch, so `watch` and `implode` need no `-s`. `implode` stops the processes, drops the database and storage, removes the worktree, and then removes the local branch. It refuses `main` and work that is not merged into the base branch unless you pass `--force`. `--branch-rm=no` keeps the branch. `--branch-rm=yes` is the default. A debug log names the branch when `--log-level=debug`.

## Install

[mise](https://mise.jdx.dev) installs the tools a project asks for and puts them on your `PATH` when you enter that directory. Add the CLI to a project:

```bash
mise use packslip:jubr/variant-worktrees
```

That is all the CLI needs. Releases ship the `variant` CLI as a single-file executable for Linux, macOS, and Windows, and Mise installs the one for your platform.

The VS Code extension (Variant Worktrees) is published to the Visual Studio Marketplace and Open VSX. The [installation guide](https://jubr.github.io/variant-worktrees/guide/installation) has the full steps for both.

To try it on a working project, use [`example/`](https://github.com/jubr/variant-worktrees/tree/main/example) (Vite, NestJS, and SQLite). Seed, ports, and containers are in [`example/README.md`](https://github.com/jubr/variant-worktrees/blob/main/example/README.md).

```bash
cd example
variant config # see what it finds
variant create -s demo
variant watch -s demo --detach
```

Inside this repository `example/` is not a git checkout of its own, so those commands make worktrees of the whole parent checkout. To try the example standalone, move it into a clean git repository or run `git init .` in it first.

## Configuration

An example `variants.yaml` at workspace main checkout:

```yaml
variant:
  steps:
    seed:
      cmd: bun run db:seed
  watches:
    fe:
      kind: vite
      dir: fe
      watch: bun run dev
      url: http://${slug}.vw.localhost:${port}
      env:
        overrides: { PORT: '${port}' }
    be:
      kind: nestjs
      dir: be
      watch: bun run start:dev
      env:
        sourceFile: .env # copied for a variant
        overrides: { PORT: '${port}' }
```

The [`example/`](https://github.com/jubr/variant-worktrees/tree/main/example) project shows a complete setup (Vite + NestJS on SQLite). The
[configuration guide](https://jubr.github.io/variant-worktrees/guide/configuration#variant-options) lists every option.

Database settings are autodetected from the environment (Postgres, MySQL, MariaDB as type `mysql`, SQLite). The environment is what `mise -C <dir> env --dotenv --quiet` prints, merged over the process environment, read once and only when a value is first needed (`variant list` of a configuration without references starts no process). Explicit `db` values in `variants.yaml` override autodetected values, and an explicit `db.type: sqlite` reads no environment at all. Mise is found by the `variant.mise.binPath` setting of the editor, the `variant.mise.binPath` key, `PATH`, then the usual install locations.

For SQLite, `db.database` is the full absolute or relative file name (`${slug}` stands for the slug; a relative name resolves in the worktree of the variant). Without a setting a variant uses `.cache/variants/${slug}.sqlite`. `variant create`, `status` and `list` print it as `database` (a PostgreSQL or MySQL connection has the password as `***`). `db.filename` is now `db.database`. The [Database guide](https://jubr.github.io/variant-worktrees/guide/database) has examples for each type.

Every string setting, `db` included, takes `${NAME}` (an environment variable, an error when unset), `${NAME:-default}` and the variant placeholders `${slug}`, `${abbr}`, `${schema}`, `${storage}`, `${worktree}`, `${url}`, `${port}` and `${<key>.port}`. Write `$${` for a literal `${` that a shell must see. `db.port` is a positive integer or a string: digits, or one `${NAME}`. The string must resolve to a positive integer; `"not-a-number"` still fails. The published JSON schema accepts both.

`db.multi` (PostgreSQL only) is one schema per tenant: `schemaPrefix` (default `v_${slug}-`), and exactly one of `tenants` (`east,west`) and `tenantsCmd` (a shell command, run lazily). `${multi.tenants}` and `${multi.schemaPrefix}` fill a step's `env`. `variant.steps` is a map keyed by step name. A step has `cmd`, and a custom step has exactly one of `runBefore` and `runAfter`. A step named `provision`, `seed` or `deprovision` fills that phase. The flow is in the [overview](https://jubr.github.io/variant-worktrees/guide/overview#flow-of-steps), not repeated here.

### Start a workspace with `variant bootstrap`

`variant bootstrap --url <git-url>` sets up the [workspace layout](https://jubr.github.io/variant-worktrees/guide/workspace#starting-from-this-layout) for a project: it creates `{root}` (`--root`, default the abbreviation of the checkout name, such as `sa` for `shop-api`), clones the URL into `{root}/{main}`, links `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md` (or `--symlinks`) from the root into the checkout, writes `{root}/mise.local.toml` with PostgreSQL placeholders and runs the steps of `variant init` in the clone. A name that the clone does not have is skipped. `--mise-trust yes` also runs `mise trust --all` in the clone; the default is `no`. `--branch` checks out a branch or tag other than the default branch. The command prints each step as it starts. `--main-dir` names the checkout directory when it should not be the last segment of the URL, such as `--abbr bs --main-dir bun-slim` for `https://github.com/oven-sh/bun`, which ends up in `bs/bun-slim`. `--abbr` sets `variant.abbr`, and `-C <dir>` sets the directory it works in. The MCP tool is `variant_bootstrap`. The [Commands page](https://jubr.github.io/variant-worktrees/guide/commands#variant-bootstrap) explains each step.

```bash
variant bootstrap --url https://github.com/acme/shop-api.git
variant -C ~/work bootstrap --url git@github.com:acme/shop-api.git --abbr shop --mise-trust yes
```

### Bootstrap with `variant init`

`variant init` writes a `variants.yaml` that holds every value that `variant config` autodetection finds (the database, `variant.abbr`, `variant.prefix`, the default git branch as `variant.baseBranch` and one watch per Vite or NestJS app, plus a watch for a package with a `watch` script), adds `<prefix>*` to `.gitignore` and adds `packslip:jubr/variant-worktrees` to the Mise configuration. The file starts with the schema header and has no `db` key when no database is detected. The other accepted values of a setting follow `#` on the same line. A password or a connection URL with credentials is never written: it becomes a reference such as `password: ${POSTGRES_PASSWORD} # from ../mise.local.toml`. For Postgres, `host`, `port`, `user` and `password` are written as `${NAME}` the same way, and `database` is the detected name.

```bash
variant init                        # all three steps, prefix _v-
variant init --prefix wt-           # worktrees are wt-<slug>
variant init --gitignore=no --mise-variant=no
variant init --force                # replace the variants.yaml of this directory
variant init --bootstrap=yes        # move this checkout into the workspace layout
variant init --bootstrap=yes --main-dir api
```

`--bootstrap=yes` migrates a checkout that is already the open folder. The folder is not renamed. Entries move into `{main}` (the last segment of `origin`, the directory basename, or `--main-dir`). `--symlinks` and `--mise-trust` follow `variant bootstrap`. `mise.local.toml`, `.specstory`, `_ref`, `_reference`, and every name that starts with `_v-` stay at the folder that stayed. When the checkout has other git checkouts, linked git worktrees move next to `{main}` and keep their names. The editor dialog does the same move.

It refuses to run when a `variants.yaml` exists (unless `--variants-yaml=no` or `--force`) and changes nothing then. The Mise step picks the closest Mise file inside the git checkout, skipping `*.local.*` files, and creates `mise.toml` when there is none. The VS Code extension offers the same in a dialog (**Variant: Initialize in this Repo**), and the MCP tool is `variant_init`.

When the working directory is inside a variant worktree that contains `variants.yaml` or `variants.yml`, that file is the configuration. An ancestor file and an `AGENTS.md` symlink into the primary checkout do not replace it, and explicit watches in it run as written. A worktree with neither file keeps the usual ancestor walk.

A free port of a watch or of the UI server comes from `variant.ports.range` (default `42000-42999`; an explicit `VARIANT_<KEY>_PORT` may lie anywhere). The watch key `variant-ui` is reserved for the UI server, and so is `ui`: `VARIANT_UI_PORT` (or `variant.ui.port`) sets the server's port.

`variant.prefix` (default `_v-`, connector included) starts every name derived from a
slug, such as worktree directories (`_v-add-auth`). The optional `chatRenamer` section
configures the Cursor chat renamer in `variant-vscode`. Every option is listed in
[`variants.example.yaml`](https://github.com/jubr/variant-worktrees/blob/main/packages/variant-config/variants.example.yaml), next to the
[JSON schema](https://github.com/jubr/variant-worktrees/blob/main/packages/variant-config/variants.yaml.schema.json).

A key `variants.yaml` does not know is a warning, not an error: the command prints one line per key on standard error and runs without it. A value of the wrong type is still an error.

### Environment variables

The `VARIANT_*` variables map to `variants.yaml` settings and template placeholders, in one or both directions.

| Variable | Direction | Setting or placeholder |
| --- | --- | --- |
| `VARIANT_SLUG` | set for commands | `${slug}` |
| `VARIANT_TARGET` | set for commands | `${schema}`: the database schema, or the SQLite file |
| `VARIANT_CONFIG` | set for commands | the path of the loaded `variants.yaml` |
| `VARIANT_<KEY>_PORT` | set for commands, and read as an override | `${<key>.port}` and `runtime.watches.<key>.port` |
| `VARIANT_<KEY>_URL` | set for commands, and read as an override | the rendered `url` and `runtime.watches.<key>.url` |
| `VARIANT_<KEY>_PID` | read as an override | `runtime.watches.<key>.pid` |
| `VARIANT_OPEN` | read as an override | `variant.open`; `0` turns opening off and wins |
| `VARIANT_MIGRATE` | read as an override | the rewrite of configuration files that use names of an earlier version; `0` turns it off |
| `VARIANT_ENV_SOURCE` | read as an override | `env.sourceFile`: the file a watch's env file is copied from, instead of the primary worktree's |
| `VARIANT_STEP_<NAME>` | read as an override | the `name` of a step in `variant.steps`; `no` skips the step |
| `VARIANT_UI_PORT` | read as an override | `variant.ui.port`: the port of the `variant ui` server |

`<KEY>` is the key of a watch and `<NAME>` the `name` of a step, with letters uppercased and every other character replaced by `_`: `VARIANT_BE_PORT` for `be`, `VARIANT_STEP_DEMO_USER=no` for `demo-user`. A variable that is set for commands is part of the environment of the install, `up`, step and seed commands and of containers (which receive the variables only, see `container`); an override is read from the environment of the `variant` process.

## CLI

```bash
variant bootstrap --url <git-url>      # root folder, clone, symlinks, mise.local.toml, then the init steps in the clone
variant init                           # write variants.yaml, .gitignore and the mise entry from autodetection
variant config
variant create -s preview-one
variant create -s preview-one --from feat/other   # new branch starts at that commit
variant create -s preview-one --pull-ff           # fast-forward the start branch first
variant create -s preview-one --mise-install=sync # wait for mise install in the worktree
variant list                           # slug, mode, uptime, full url, watch log file, dir, database
variant list --verbose                 # all meta information of every variant
variant status -s preview-one          # everything known about one variant
variant provision -s preview-one
variant up -s preview-one              # watches as containers
variant watch -s preview-one --detach  # watches as host processes
variant watch --reprovision            # drop the schemas, then provision again
variant down -s preview-one            # stop them, keep the data
variant deprovision -s preview-one     # stop the watches and drop the schemas
variant implode -s preview-one         # tear down, remove the worktree, then the local branch
variant implode -s preview-one --branch-rm=no  # keep the local branch
variant ui --detach                    # the variants web page: print its URL with the token, keep serving
variant ui --stop                      # end the UI server of the project
variant mcp                            # the MCP server on standard input and output
variant mcp --config /workspace/variants.yaml
variant chat phase iterate -s preview-one  # report the spec phase of the chat; the phase emoji is the tree icon
```

`variant chat phase <phase>` records the highest of the phases `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup` and `wrapup-done` for a variant, together with the Cursor chat or Claude Code session that reported it (`--chat-id`, else `CURSOR_CONVERSATION_ID`, else `CLAUDE_CODE_SESSION_ID`, else the chat that reported last; the list of chats follows the id, so no flag names the editor). The `vw-spec-*` skills call it. When the phase rises, the command asks the editor over the socket to put the phase emoji in front of the chat title (▶️ ⏯️ 🔨 🧪 🚦 🟢 📦 🎁); without an editor it still exits with code 0. When `wrapup-done` is recorded, every other chat listed for that variant gets the quiet mark ✔️, unless `variant.phase.finalEmoji` is `ignore`; `variant.phase.emoji.final` overrides the mark. `list --json` and `status --json` carry `phase` and `phaseEmoji`.

`--from` on `create`, `provision`, `up`, and `watch` is a commit, tag, or branch. A new variant branch starts there. Omit it and the branch starts at `variant.baseBranch`, which is the default git branch of the main checkout (`origin/HEAD`, else `init.defaultBranch`, else a local `main` or `master`, else the checked-out branch; `main` when none is found) unless `variants.yaml` sets it. There is no short flag. An existing worktree, or a branch that already uses a configured prefix, is left as it is. `implode` still requires the work to be merged into `variant.baseBranch`.

`--pull-ff` on those same four commands (library option `pullFf`, no short flag) fast-forwards the start branch before a new variant branch is created. It does not pull the new branch. The start branch is `from` when that names a local branch, and `variant.baseBranch` otherwise. A tag, a commit, a remote-tracking name, or `HEAD` is used as given, with no fetch. A dry-run that predicts a conflict, divergence, a missing upstream, or another error leaves that checkout un-pulled. When the update fails after a clean dry-run, the checkout is restored and the error includes the command to run again. Omit the flag and nothing is fetched. An existing worktree, an existing prefixed branch, and slug `main` skip the network.

`--mise-install` on `create`, `provision`, and `watch` (library and MCP `miseInstall`, no short flag) is `bg`, `sync`, or `no`. Omit it on `create` and the value is `bg`. Omit it on `provision` and `watch` and the value is `sync`. The install runs only when that worktree has a Mise config. `up` does not take it, and `variants.yaml` has no key for it. The run is `mise -C <worktree> trust --all`, then `mise install`. `bg` returns immediately and writes `{worktree}/.cache/variant/mise-install.log`. `sync` waits and fails the command when Mise fails, and the worktree stays. Slug `main` and a create that makes no worktree skip it.

Without `-s`/`--slug`, the CLI derives a slug from the current git worktree. `-s` is a global flag, so it may come before or after the command name, and a command that takes no slug ignores it. A slug is never a positional argument.
PostgreSQL and MySQL use isolated schemas/databases; SQLite uses one database
file per variant. Every command is explained in the
[command reference](https://jubr.github.io/variant-worktrees/guide/commands#lifecycle-commands).

`variant status` reports one variant: the facts `list` shows plus all of its runtime state (mode,
directory, the database (SQLite file or connection, password as `***`), database settings with the password hidden, and each watch's port, pid, URL, whether the
process is alive, and how long it has run). Attached and detached `variant watch` prefix each line with `[name]`
and write `.cache/variant/watch.log` in the worktree, so you can follow it with `tail -f`. `output.mode: tty` on a watch gives that process a terminal, so color is in the log. Otherwise the watch runs with pipes and a warning. A colored line ends with an ANSI reset, and the log starts with one line `[watch] {args} mode=tty # set to 'no-tty' likely suppresses ansi escape sequences`, where `{args}` is the invocation flags such as `--detach`. `no-tty` keeps pipes. Clear-screen sequences (erase display, cursor home, terminal reset) are removed from every watch line, color stays. Omit it and the editor uses `tty` when an enabled extension's description contains both `log` and `ansi`, otherwise `no-tty`. The CLI leaves an omitted mode as `no-tty`. The first ready probe
and the first status 200 log the full URL. `list` and `status` show the path. `up` writes no log. Commands print
text for people. Add a global flag for a machine-readable result.

### Global flags

These work on every command, before or after the command name, and are listed apart from each command's own
flags in `variant --help` and `variant <command> --help`.

| Flag | Effect |
| --- | --- |
| `-C <path>` | Change directory before configuration is read |
| `-s <slug>`, `--slug <slug>` | The variant to act on; without it the slug comes from the current worktree branch. A command that takes no slug ignores it |
| `--chat-phase <phase>` | Report a spec phase of the chat (`start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`): once the worktree exists for `create`, `provision`, `up` and `watch`, before the command for the others. Text output prints the line of `variant chat phase`; `--json` and `--yaml` print nothing extra. A failed report logs a warning and never fails the command |
| `--json` | Print the result as JSON |
| `--yaml` | Print the result as YAML |
| `--log-level` | Print library log lines on standard error from this level: `trace`, `debug`, `info`, `warn`, `error`. Default `warn` |
| `-v`, `-vv`, `-vvv` | Print log lines from `info`, `debug` or `trace`; `--log-level` wins when both are given |
| `--help`, `-h` | Show help; the top level starts with the same text as `--version` |
| `--version` | Print the version and a parenthetical (UTC date on `main`, UTC date and time otherwise), then the platform and `https://github.com/jubr/variant-worktrees` (top level only). On a terminal a cursive `Variant-Worktrees` banner and a blank line come before the platform line. A pipe omits both. Off `main`, the version gains `-{slug}-{n}-{hash4}`. On a terminal the banner is orange and its hyphens stay the default color |

Give at most one of `--json` and `--yaml`. `--log-level` may sit before or after the command name. A line starts with `[trace]`, `[debug]`, `[info]`, `[warn]`, or `[error]`. When the event has a step, that word follows the bracket. A shell command is the message `+"<command>"`. `+"mise trust --all"`, `+"mise install"`, and `create schema …` are debug. A lifecycle command adds one info line of the command and the arguments typed after it, such as `watch --from abc --pull-ff=no`. On a terminal, with `NO_COLOR` unset, the brackets are dark gray, the level word is colored, the step is cyan, and the message stays the default color. Otherwise those same characters have no color. An unknown level names the flag and the allowed values, and the command does not run. `-v` sets the log level and is not richer command output. The CLI also sends each log event to the editor on the project Unix socket, except steps `ipc` and `cli`, which stay on standard error. The connection starts at the first event. A connect that has not succeeded does not delay the command. A failed connect is one `[trace] ipc connect failed: <reason>` line. A write waits at most one second; then the socket is dropped for the rest of the command. An event with no slug carries `-s` when that flag was given, and otherwise the autodetected slug of the working directory. Standard error does not print that slug. A missing editor does not change the command result. On the Variant Worktrees channel a CLI line ends with  `@cli` and an MCP line ends with  `@mcp`. A library event for a variant whose project directory is under `/tmp` is emitted at `trace`.

When PostgreSQL or MySQL cannot be contacted, `list` and `status` of a known variant still print the variants recorded in state files and worktrees, and one `[warn]` line names the database and host. `create` and other changes fail with that sentence, run no SQL, and `create` does not add a worktree. A missing SQLite file is not this case. The editor trees keep their rows, list `Database unreachable` first, and show one warning per outage.

### Shell completion

Completion scripts for `zsh`, `bash`, and `fish` come from `variant completions <shell>`. They complete the
subcommands, the flags of each one, and the slugs of existing variants, read live from the local variant state and
`_v-*` worktrees (never the database). Regenerate the script after you upgrade `variant`; the `eval`/`source` forms do
it on every shell start. The signed [packslip](https://packslip.dev) release bundle also declares these completions
for `bash`, `zsh`, and `fish`, so a tool that installs `variant` from it can generate them with
`variant completions <shell>`.

```bash
# zsh: after compinit, in ~/.zshrc
eval "$(variant completions zsh)"
# or save it where $fpath finds it: variant completions zsh > ~/.zsh/completions/_variant

# bash: in ~/.bashrc
source <(variant completions bash)

# fish
variant completions fish > ~/.config/fish/completions/variant.fish
```

## See your variants

The extension adds a **Variant Worktrees** section to the Explorer. It starts collapsed. When the workspace already uses variants or looks ready for them, and `variant.autoExpand` is not `false`, the section expands and the editor keeps focus. A focused file inside the main checkout or a variant worktree highlights that row in a visible Variant Worktrees tree and does not take editor focus. The one-time onboarding notification focuses that section. Without a config file the section says `Variant Worktrees is not initialized in this workspace.` and offers **Onboard**, which opens the initialization dialog. That welcome, and the empty-list welcome `Variant Worktrees is not initialized, but no worktrees have been created yet.`, stay `viewsWelcome` text with no icon. Each row's icon is the phase emoji at 50% saturation, or `vw-mini-icon.svg` when the variant has none, centered in a gray square that is dark gray in a dark theme and a darker light gray in a light theme with no outline. A running row shows a green circle after the slug and does not recolor the slug. A down row shows no circle. The label is the slug, plus its uptime. The variants app still leads with the emoji. `main` stays pinned first. **Create variant** sits immediately left of **Sort**, which sits immediately left of **Open in external browser**. A click opens the UI server in the external browser. While Option (Alt) is held, the second tooltip line opens the Variants panel. The gear at the right opens Settings filtered to Variant Worktrees; with Option (Alt) held it shows the Variant Worktrees log (**Variant: Show Logs**). The palette commands stay **Variant: Open Variants Panel** and **Variant: Open Variants in Browser**. Sort labels are `Name (A→Z)`, `Name (Z→A)`, `Created (old→new)`, `Created (new→old)`, `Changed (old→new)`, and `Changed (new→old)` (`variant.sort`, default `Name (A→Z)`). Created order uses `runtime.createdAt` (`YYYY-MM-DD_HH:MM:SS`). The play icon is **variant watch** when the variant is down and that directory has a watch play would start. A down row with no watches shows no play control. A square stop brings a watching or up variant down. When the row has a URL, **Open url** sits immediately left of that control and opens the URL in the external browser, or in a Cursor browser tab while Alt is held. After play, the row stays on a loading icon until every watch that has a URL and a `ready` path has a live pid and a GET of that URL joined with `ready` returns 200. The extension log records one debug line for the first try and one for the first 200. The external browser opens the row URL once when the last 200 arrives. A watch with no URL, or no `ready` path, is not fetched and is not opened. The explosion control sits at the right of every row except `main`, and is muted when implode would fail. Activating it writes the same colored implode report the CLI prints (added hunk lines green, removed hunk lines red) to the extension output, then asks whether to pass `--force`. A failed watch, down, or implode shows that error in a notification. The context menu shows a variant's watch output, opens its URL, opens the panel and the web page. The view follows changes made by the CLI, an agent over MCP or another window within seconds. **Variant: Open Variants Panel** shows the same list, in the same order, in an editor panel.

`variant ui` serves the same app as a web page. It listens on loopback only, prints `http://ui.<abbr>.localhost:<port>/?token=<token>`, rejects requests without the token or with a foreign `Host`, accepts POSTs as `application/json` only, and implodes only after an explicit confirmation (never `main`). It records itself as the reserved `variant-ui` watch of `main`, so `variant list` shows it, and keeps its token in an owner-only file next to the editor socket. **Variant: Open Variants in Browser** opens the UI server and, when none is running, starts one in the editor. The activity-bar container is titled **Variant**, so its focus command is **Variant: Focus on Variant Worktrees View**. The tree stays titled **Variant Worktrees**. The extension needs VS Code 1.101 or a host with Node.js 22.13 or newer.

**Variant: Initialize in this Repo** shows a dialog titled **Initialize into workspace** in the same section (a 40×40 icon, an intro that says database and watches only when those would be written, without naming them, and always ports, an unchecked **Migrate to workspace layout** checkbox, then **Write variants.yaml with autodetected values**, **Add variant-cli to mise.toml**, and **Add _v-* to .gitignore**. Checking migrate reveals indented Symlinks, main-dir, and Mise radios, with don't trust selected. A collapsed **Detected values** list, a collapsed **Advanced** disclosure with **Prefix** and its input on one row, `Cancel` and **Initialize** aligned to the right) that runs `variant init`. After a local commit in a workspace without `variants.yaml`, a notification such as `Detected postgres+vite, want to bootstrap Variant Worktrees in this repo?` offers **Bootstrap Variant Worktrees** once. When Mise fails (for example `mise.toml` is not trusted) a notification names the directory and offers **Trust**, which runs `mise trust --all` and repeats the action. The setting `variant.mise.binPath` points the extension at a Mise that is not on its `PATH`.

## MCP

The Variant Worktrees extension registers the `variant` server for the open workspace in Cursor and VS Code. The `mcp.json` snippet stays the setup for other clients.

Configure an MCP client to run `variant mcp`, the same executable as the command line (there is no separate MCP executable):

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

Tools: `variant_bootstrap`, `variant_init`, `variant_config`, `variant_create`, `variant_list`, `variant_status`,
`variant_provision`, `variant_up`, `variant_down`, `variant_deprovision`, `variant_watch` (always
detached), `variant_implode`, and `variant_chat_phase`. See the [MCP guide](https://jubr.github.io/variant-worktrees/vscode/mcp).

## Chat renamer

[`chat-renamer`](https://github.com/jubr/variant-worktrees/blob/main/packages/chat-renamer-vscode/README.md) renames the Cursor chat and the Claude Code session (in VS Code and Cursor, with no hook) from the first prompt, so every agent chat is named after its variant. `/chat-rename my-title` sets that title. An activation pattern does the same: `/vw-spec-start my-slug` becomes `my-slug`. When that extension and `variant-vscode` are both installed, `variant-vscode` owns renaming. Options live in the `chatRenamer` section of `variants.yaml` (see [Configuration](https://jubr.github.io/variant-worktrees/chat-renamer/configuration#options) and the [chat renamer guide](https://jubr.github.io/variant-worktrees/chat-renamer/)). An editor setting you set explicitly wins.

## Packages

- [`variant-config`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-config) — `variants.yaml` schema and
mise/environment autodetection.
- [`variant-log`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-log) — shared log events and the process
sink.
- [`variant-ipc`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-ipc) — Unix socket for editor requests.
- [`variant-api`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-api) — lifecycle library for Node.js and
Bun.
- [`variant-cli`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-cli) — the `variant` command.
- [`variant-mcp`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-mcp) — MCP tools for variant lifecycle
operations; started by `variant mcp`, bundled into `variant-cli`.
- [`variant-ui`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-ui) — the variants React app for the editor
webview and the browser.
- [`variant-server`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-server) — the local web server behind
`variant ui`; bundled into `variant-cli` and its executables, not a program of its own.
- [`variant-vscode`](https://github.com/jubr/variant-worktrees/tree/main/packages/variant-vscode) — VS Code extension package.
Embeds chat renamer.
- [`chat-renamer-api`](https://github.com/jubr/variant-worktrees/tree/main/packages/chat-renamer-api) — parse a Cursor chat rename
request.
- [`chat-renamer-config`](https://github.com/jubr/variant-worktrees/tree/main/packages/chat-renamer-config) — schema for the
`chatRenamer` section of `variants.yaml`.
- [`chat-renamer`](https://github.com/jubr/variant-worktrees/tree/main/packages/chat-renamer-vscode) — Cursor extension that
renames a chat from its first prompt.

## Bun slim

The runtime that ships with Bun includes a bundler, a package manager, and a test runner, and `variant` uses none of them.
A release embeds a smaller runtime from [jubr/bun-slim](https://github.com/jubr/bun-slim) instead.
Sizes for each target are on the [Bun standalone slim](https://jubr.github.io/variant-worktrees/development/bun-standalone-slim.html) page.

<!-- bun-slim-sizes:start -->
**Latest build: [bun-slim-v1.4.5-3](https://github.com/jubr/bun-slim/releases/tag/bun-slim-v1.4.5-3)** (size of the stripped executable)

| Target | Upstream Bun | `bun-alone` | vs. upstream | `bun-slim` | vs. upstream |
| --- | ---: | ---: | ---: | ---: | ---: |
| linux-x64 | 102.7 MiB | 75.1 MiB | -26.9% | 58.0 MiB | -43.6% |
| linux-arm64 | 102.7 MiB | 73.2 MiB | -28.7% | 55.6 MiB | -45.8% |
| darwin-x64 | 93.3 MiB | 65.0 MiB | -30.4% | 47.8 MiB | -48.7% |
| darwin-arm64 | 85.2 MiB | 55.7 MiB | -34.7% | 41.5 MiB | -51.3% |
<!-- bun-slim-sizes:end -->

<!-- variant-sizes:start -->
`variant` with [bun-slim-v1.4.5-3](https://github.com/jubr/bun-slim/releases/tag/bun-slim-v1.4.5-3): the runtime plus the compiled program.

| Target | Upstream Bun | `bun-alone` | vs. upstream | `bun-slim` | vs. upstream |
| --- | ---: | ---: | ---: | ---: | ---: |
| linux-x64 | 107.8 MiB | 80.2 MiB | -25.6% | 63.1 MiB | -41.5% |
| linux-arm64 | 107.9 MiB | 78.4 MiB | -27.3% | 60.8 MiB | -43.6% |
| darwin-x64 | 96.8 MiB | 68.5 MiB | -29.2% | 51.4 MiB | -46.9% |
| darwin-arm64 | 88.8 MiB | 59.3 MiB | -33.3% | 45.1 MiB | -49.2% |
<!-- variant-sizes:end -->

## Contributing

Building from source, tests, and the review workflow are described in [`CONTRIBUTING.md`](https://github.com/jubr/variant-worktrees/blob/main/CONTRIBUTING.md).

## License

MIT
