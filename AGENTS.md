## Workspace structure

Workspace likely set up like this:

```
<root>/
  _v-feature-one/    # variant-managed worktree
  _v-feature-42/     # variant-managed worktree
  variant-worktrees/ # main git checkout
  .agents -> variant-worktrees/.agents/
  AGENTS.md -> variant-worktrees/AGENTS.md
  CONTRIBUTING.md -> variant-worktrees/CONTRIBUTING.md
```

Read AGENTS.md + CONTRIBUTING.md once.

## Contributor source-of-truth map

Read narrowest authoritative source for question:

- `openspec/specs/` — current observable product requirements.
- `openspec/changes/` — proposed behavior, design decisions, active tasks.
- `docs/` — VitePress user docs (library + MCP); not behavior spec.
- `CONTRIBUTING.md` — TDD, test commands, coding workflow, human review.

## Project overview

Bun workspace monorepo in `packages/`:

- `chat-renamer-api` — Cursor chat rename requests: pattern match, title numbering, hook text, agent-host call.
- `chat-renamer-config` — defaults and field schemas for chat renamer options, shared with `variant-config`.
- `chat-renamer-vscode` — Cursor extension (npm name `chat-renamer`) renaming chat from first prompt.
- `variant-api` — TypeScript database variant lifecycle library for Node.js and Bun.
- `variant-cli` — `variant` command: argument parsing, help, text/JSON/YAML output.
- `variant-config` — shared `variants.yaml` parser, mise/env autodetection.
- `variant-ipc` — Unix socket VS Code extension hosts for editor requests.
  Lifecycle commands stay in `variant-api`.
- `variant-log` — shared log events, process sink used by library, CLI, MCP, editor socket.
- `variant-mcp` — MCP server exposing variant lifecycle tools.
  Library, not binary: `variant mcp` starts it, extension's bundled script runs same code.
- `variant-server` — loopback HTTP server (token, SSE, static app) behind `variant ui`.
  Library, not binary: `variant-cli` bundles it, with built app, into its package and executables.
- `variant-ui` — variants React app (one UI for editor webview and browser), transport seam.
- `variant-vscode` — VS Code extension in same workspace, in root build. Embeds chat-renamer.

Most variant commands run in `variant-api`. CLI and MCP server call that core logic in-process.
Only requests needing editor go over Unix socket VS Code extension hosts; socket refuses every lifecycle command.
Extension's own views (Variants view, panel) call `variant-api` in-process for `list`, `watch`, `down`, `implode`; socket cannot reach those calls.
Do not route rest through extension.

Tech: Bun, TypeScript strict ESM, Zod v4, Drizzle ORM, Biome, VitePress.
Database connection settings autodetect from `mise.local.toml`, then environment variables.

## Command execution

- **Use mise for all commands** and project tools (`openspec`, `task`, `bun`, `hk`, `commitlint`, etc).
- Mise sets env vars, including $PATH. Without mise on `PATH`, try `/opt/homebrew/bin/mise`.
- Root `package.json` is Bun workspace; do not treat `bun run` as agent CLI.
- Tasks: `task <name>` at repo root.
- Run single commands in other dir context: `mise -C path/to/folder x -- cmd`.
- Override mise env vars with `mise x -- env FOO=bar bash -c 'echo $FOO'`.
- **Humans** with `eval "$(mise activate bash)"` in shell rc: run directly.
- **AI agents** MUST define `ai-exec` once, then run every later command as only `ai-exec cmd args`.
  Shell session keeps cwd and env. After that define: Never `cd`/`eval`/redefine.
  A new Shell call is not a new series.
  1. Trust `ai-exec` is defined if this chat already ran the define.
     Quietly trust cwd is last command's cwd. No `cd` before every cmd.
     - Echoes command and exit status to stderr, so no `set -x`, no `echo '---what---'`.
       `set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output.
     - Quote a chain, pipe or redirect as one string: `ai-exec git status -sb; ai-exec 'git branch -av | head -5'`
  2. Only if `ai-exec` is missing (`command not found`): run the block below ONCE in its own exec.
     Do NOT run this before each command.
       ```bash
       cd path/to/folder && eval "$(mise hook-env -s bash)"; ai-exec() { echo -e "\n〉${@}" >&2; eval "${@}"; echo "⮑ $?" >&2; }
       ```
     Then retry with only `ai-exec cmd args`. TRUST you are in the correct dir:
       - NOT: `cd path/to/folder && ai-exec ...`
       - YES: `ai-exec ...`

## Variant commands

Configured at [variants.yaml](variants.yaml).

- `variant create -s $slug [--from {branch}] [--pull-ff] [--mise-install=bg|sync|no]` creates feature worktree and its state.
  Omit `--from` to start at `variant.baseBranch`.
  `--pull-ff` fast-forwards start branch before new variant branch is created.
  `--mise-install` defaults to `bg`: when worktree has Mise config, `create` runs `mise trust --all` and `mise install` in background.
  Schema creation is `provision`.
- `variant provision` creates schema, runs install, env, up, seed. Creates worktree when missing.
- `variant watch [--detach] [--reprovision] [--mise-install=bg|sync|no]` runs watches on host when UI or tests need them.
  Creates and provisions when missing. `--reprovision` drops schemas before provisioning again.
  Omit `--mise-install`: install waits; only `create` installs in background.
- `variant down` stops watches and containers; leaves schemas, data, worktree.
- `variant deprovision` stops watches, drops that slug's schemas. Worktree stays.
- `variant implode [--force] [--branch-rm=yes|no]` deprovisions, drops storage, removes worktree when branch is merged, then removes local branch.
  `--branch-rm=no` keeps it. Default `yes`. `--force` only when user explicitly allows.

Ports, pids, URLs in `{worktree}/.cache/variant/state.yaml`.
Logs in `{worktree}/.cache/variant/watch.log`.

## Using hk from a coding agent

Inspect and plan before running.
Scope checks to changed files with `--files0-from`, use `--cd` to select project root.
Prefer `--safe`, inspect command effects, require approval for unknown or destructive commands.
Consume JSON or JSONL diagnostics, keep raw output, always review diff a fix produces.
MCP clients use `inspect_project`, `plan`, safe run tools, paged output, `get_diff` instead of arbitrary shell commands.

hk nested: root `hk.pkl` lists `packages/*` as `subprojects`; every `packages/<name>/hk.pkl` amends shared `hk.package.pkl` (steps `<name>:biome`, `<name>:test`).
Inspect with `hk check --all --plan [--profile ci]`.
`task check:changed` is Biome on changed files, `task check:all` adds `ci` profile (package tests, build, script tests, commitlint, workflow lint), `task check:full` installs first and adds `full` profile (docs build).

```bash
mise x -- task check:changed
mise x -- hk fix --unstaged
mise x -- task check:all
mise x -- task check:full
```

Resolve behavioral conflicts by observable runtime/deployed contracts, then automated tests, application code, finally historical prose.

## Continuous integration

GitHub Actions in `.github/workflows/`.
Prefer `task <name>` over raw `bun run` when adding or changing gates.
Agent never merges PRs; human reviewer owns merge.

## File structure

```text
packages/
  variant-api/
    src/
      index.ts        — public exports
      variant-client.ts — createVariantClient()
      commands.ts    — command definitions shared by CLI/MCP
      db/             — Drizzle-backed database adapters
      operations/     — create/implode/up/down/watch/list/provision
      state.ts        — YAML variant state
      slug.ts         — explicit and git-derived slug resolution
      worktree.ts     — _v-* worktree management
  variant-cli/
    src/cli.ts        — `variant` entry point (bin)
    src/commands/     — one module (and sibling spec) per command: ui, mcp, completions, and the lifecycle runner
    src/output.ts     — text, JSON and YAML rendering of command results
  variant-config/
    src/              — variants.yaml schema and config autodetection
  variant-log/
    src/index.ts      — log levels, events, and the process sink
  variant-ipc/
    src/index.ts      — Unix socket for editor requests
  variant-mcp/
    src/server.ts     — runMcpServer(), called by `variant mcp` and the extension
    src/mcp.ts        — the server as a script, for the tests and `bun run mcp`
    src/mcp.spec.ts   — MCP server tests
  variant-ui/
    src/              — React app, transports (memory, HTTP, webview messages), sibling *.spec.ts; src/test holds helpers such as setup.ts and specs that cover no source module
  variant-server/
    src/              — HTTP API, event stream, static files, `variant ui` core
  variant-vscode/    — VS Code extension (workspace member and root build target)
  chat-renamer-config/
    src/              — chat renamer defaults and field schemas
  chat-renamer-api/
    src/              — rename request parsing, numbering, hooks, agent-host call, awake
  chat-renamer-vscode/ — Cursor extension (npm name `chat-renamer`)
docs/                — VitePress documentation
```
