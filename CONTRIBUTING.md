# Contributing

## Before changing behavior

1. Read [`AGENTS.md`](AGENTS.md) and relevant current capability under `openspec/specs/`.
2. Create or select OpenSpec change under `openspec/changes/`.
3. Keep change focused.
   Record product behavior in specs; `docs/` stays user-facing library/MCP documentation, not behavior spec.

## Citing specification

Source comments, docs, specs cite (future) **published** location `openspec/specs/<capability-path>/spec.md`, never the `openspec/changes/` a delta was drafted under.

In markdown use relative link, labelled by capability.
Count `../` segments from citing file's own directory.

```markdown
[specs/<category>/<capability>](../../openspec/specs/<category>/<capability>/spec.md)
[specs/<category>/<capability> | Heading Link](../../openspec/specs/<category>/<capability>/spec.md#heading-link)
```

In code, plain path in comment is enough:

```ts
/**
 * Specification: openspec/specs/<category>/<capability>/spec.md
 */
```

Mention of `openspec/changes/` as directory, or of change's `proposal.md`, `design.md`, `tasks.md`, unaffected — those artifacts belong to change, read where change lives.

## Outside-in TDD

Behavior changes follow red-green-refactor:

1. Add failing high-level test for observable behavior.
2. Add narrower failing tests where they help isolate domain logic.
3. Implement smallest change making tests pass.
4. Refactor while focused tests stay green.
5. When all completable tasks in task-group are green: make single task-group code+tests commit.
   Do not batch all work into one commit at end.

## Development patterns

- MUST co-locate test code with source as sibling `{file}.spec.ts`.
- MUST use present-tense test names describing behavior.
- Prefer public API round-trips (`createVariantClient().free`, MCP tool handlers) over private internals.
- Zod schemas are source of truth for response types.
- All chat-renamer functionality also in `variant-vscode`, preferably through shared code.
  Some duplication between `*.vscode` packages allowed.
- Extension tests run against `packages/variant-vscode/src/test/mock-vscode.ts`: add needed part of VS Code API to that mock.
- New transport MUST pass shared `describeTransportContract` suite of `variant-ui/testing`.
- Bump `minimumVariantVersion` in `packages/variant-vscode/src/variant-version.ts` when extension starts relying on CLI behavior older releases lack; extension warns when workspace's `variant` is older.
- Documentation-only baseline changes need no new product tests, but must run existing checks cited as evidence by selected OpenSpec change.

## Documenting new commands and functionality

Any extra commands or functionality you add must also be added to [`README.md`](README.md) and to documentation under `docs/`, in same pull request.
- new CLI command appears in README CLI section, gets a `section` (`basic`, `lifecycle`, or `cli` for CLI-only command) and, as ``### `variant <name>` ``, heading under that section in `docs/guide/commands.md` (`docs/guide/cli.md` for `cli`) plus link in lists of `docs/guide/cli.md`, and, when lifecycle command, tool in `docs/vscode/mcp.md`.
  Links to command read ``[`variant <name>`](…#variant-<name>)``
- new flag, output format, or configuration key appears wherever its command or section is described.
  Record change in `CHANGELOG.md`.
- Command's options are that table (parameters on MCP server page), mandatory mark instead of Required column.
  Section opens with one short paragraph, then example command lines, then that table.
  Notes not fitting in cell follow table.
- Binary-like flags added as `yes|no` (not `true|false`) to allow future extra values.

## Tool execution

**Cursor:** for simple edits prefer `StrReplace` and `Write` tools over scripting (`sed`, `python`, heredocs).
No shell quoting needed, fail loudly when text not found, show change as reviewable diff.
Keep scripts for bulk or mechanical rewrites.
Note `sed` is GNU sed under mise, differs from macOS one.

Local lint, format, tests use [hk](https://hk.jdx.dev/) (2.x, pinned in `mise.toml`) wrapping Biome and `bun test`.
Git `pre-commit` and `commit-msg` live under `.githooks/`, call hk / commitlint.
`package.json` `prepare` sets `core.hooksPath` to `.githooks`.

Every package owns its steps.
`packages/<name>/hk.pkl` is one line, `amends "../../hk.package.pkl"`; shared `hk.package.pkl` defines per-package steps once: `<name>:biome` (check, fix, pre-commit) and `<name>:test` (`bun run test` in package, `ci` profile).
Root `hk.pkl` takes `packages/*` as `subprojects`, keeps workspace-wide steps and hook-wide settings: `commitlint`, `build` (one sequenced workspace build), `test:scripts` (`bun test scripts`), `docs:build`.
Package tests depend on `build`, not on each other, so run concurrently once it is done.
Package may split slowest test files into second step, `packages/<name>:test-slow`, running beside its `test` step (today `variant-api` and `variant-cli`).
Files named in `test:slow` script, ignored in `test` script (`--path-ignore-patterns`); `scripts/test-split.spec.ts` fails when two lists disagree or name missing file.
To move file, edit both scripts, give package `test-slow` step in its `hk.pkl` when it has none (copy `variant-api`'s).
`task test` runs `test` then `test:slow`.
New package needs own `hk.pkl` (copy one-liner); `scripts/hk-config.spec.ts` fails without it.
Package-specific step goes into that package's `hk.pkl` below `amends` line, in hook that should run it.

Third class, **database smoke tests**: files named `*.db.spec.ts` (today `postgres.db.spec.ts`, `mysql.db.spec.ts`, `sqlite.db.spec.ts` in `variant-api/src/db/`).
They start throwaway PostgreSQL (`postgres:17-alpine`) and MariaDB (`mariadb:11`, served by `mysql` adapter type) in container with [testcontainers](https://node.testcontainers.org/), use real files for SQLite, drive real adapters through create, list, destroy.
They also cover `db.multi` through library client: PostgreSQL provisions and drops one schema per tenant, MariaDB and SQLite refuse it.
`bun run test:db` (or `task test:db`) runs them; `test`, `test:slow`, every `hk` profile and CI never do, so container engine needed only when you ask (SQLite needs none).
Run them when change touches `src/db/`.
Engine read from `DOCKER_HOST`, else current Docker context (Docker Desktop, Colima, Podman); without one run fails naming it.
`VARIANT_DB_TEST_POSTGRES_IMAGE` and `VARIANT_DB_TEST_MARIADB_IMAGE` replace images (for example `VARIANT_DB_TEST_MARIADB_IMAGE=mysql:8.4` runs MySQL file against real MySQL).
Containers removed when run ends, also after failure or kill.
Package script `test:db` is `bun test .db.spec.ts`; `scripts/test-split.spec.ts` fails when `test` script does not ignore those files.

Profiles: no profile runs only Biome; `ci` adds package tests, `build`, `test:scripts`, `commitlint`, `lint:workflows`; `full` adds `docs:build`.
`pre-commit` and `fix` run only Biome.
Use `hk check --plan` (add `--all`, `--profile ci`) to see what run would do.

```bash
hk fix                # apply biome fixes on staged/configured files
task check:changed    # hk check on git-changed files: per-package biome (no install, no tests)
task check:all        # hk check --all --profile ci: biome, tests, build, script tests, commitlint (no install)
task check:full       # bun install, then hk check --all --profile ci --profile full (adds the docs build)
```

CI is GitHub Actions. `hk check` does not replace workflow; prefer `task` names matching gates.

### Bun workspace — Task at repo root

- `bun` is JavaScript runtime and package manager for workspace.
  No npm/npx fallback for package work.
- `bun.lock` is committed, CI-authoritative lockfile.
- `Taskfile.yaml` is source of install / lint / format / build / test CLI invocations.
- Biome and TypeScript run through workspace scripts (`bun run lint`, `bun run build`).
- Tests are `bun test` via `bun run test`.
- `commitlint` and `openspec` are mise `npm:` tools, installed with `aube` so they run under `bun`.
- `mise.toml` does not pin `node`. `variant-api` runtime tests use first real Node on `PATH`.

```bash
task install           # bun install at workspace root
task lint              # biome check packages/
task format:write      # biome check --write packages/
task build             # bun run build (libraries, variant-ui, then the extensions)
task test              # bun run test
task test:db           # bun run test:db: the *.db.spec.ts smoke tests, in containers (not part of test or check)
task docs:dev          # vitepress dev
task commitlint        # mise-pinned commitlint on origin/main..HEAD
```

## Verification

Run focused tests while developing, then applicable gates:

```bash
task lint
task test
task build
openspec validate --all --strict --no-interactive
openspec doctor --json
```

Prefer `task <name>` equivalents (see `Taskfile.yaml`) over raw `bun run` — single source of truth for how each tool runs.

Some OpenSpec changes narrow or extend these commands.
Treat change's task list as verification checklist for that work.

Change affecting `variant` command also runs `task bleed:cli`.
That publishes host executable to `vw-bleeds/variant-cli/bin/`.
Last step: minimal command in chat, with command and output, proving bled binary does the new thing.

`bleed:cli` and `package:cli` choose Bun runtime of each target, print which.
In order: executable `VARIANT_BUN_RUNTIME` names (one platform: `package:cli:all` refuses it, missing file fails before compiling), else slim runtime of [jubr/bun-slim](https://github.com/jubr/bun-slim) for Linux or macOS target, fetched as `bun scripts/fetch-bun-slim.ts <platform>` does it for Bun version in `mise.toml`, else default runtime `bun-dist` (information for Windows, no slim runtime; warning, never failure, when fetch failed).
Fetch needs `gh`. `variant --version` names embedded runtime, as in `bun-slim-v1.4.5-0`.
Release workflow does same for its executables; sets no variable, has no fetch step.

`task chore:bun:bump` moves Bun version in `mise.toml`, `@types/bun` ranges, `bun.lock` to version of newest `jubr/bun-slim` release (`VERSION=1.4.6` picks another), commits `chore(bun): bump to vX.Y.Z`.
Keep `mise.toml` pin exact: release picks slim runtime by it.

## Continuous integration

GitHub Actions workflows live under `.github/workflows/`. Shared gates today:

- `ci-branch.yaml` — every push to branch other than `main`: `task check:full` (install, lint, build, test, commitlint, workflow lint, docs build, all hk steps), then `task package:vsix` (both `.vsix` packages), upload of `out/*.vsix`.
  Library and CLI job also compiles `variant` for linux-x64, fails unless `--version` names slim runtime of pinned Bun (`bun scripts/smoke-slim.ts`): branch learns that way `jubr/bun-slim` has no build of it.
  Then writes embedded slim release, its size, size of `variant` to step summary (`bun scripts/slim-summary.ts`).
  Also called by release workflow.
- `ci-release.yaml` — push to `main`: runs `ci-branch.yaml`, then builds both `.vsix` files and `variant` single-file executables (`bun build --compile`) for linux/darwin/windows × x64/arm64, plus `SHA256SUMS`, creates GitHub Release `v<version>`.
  No release when tag already exists.
  Manual dispatch with `dry-run` (default) builds assets without releasing.
  One job per platform runs `task package:cli TARGET=<target>`: fetches slim Bun runtime of pinned Bun version from `jubr/bun-slim` for Linux and macOS and embeds it, uses default runtime when fetch fails.
  Each job writes KB size table (`scripts/runtime-sizes.ts`) to step summary.
  Publishing run commits `docs/development/bun-standalone-slim.md` and `README.md` with `[skip ci]` in subject when changed; release tag points at that commit.
  When it created release, last `docs` job dispatches `docs.yml` for new tag (`gh workflow run`, `actions: write`); failed dispatch warns, does not fail run.
- `publish-extensions.yaml` — publishes `.vsix` files of release tag to Visual Studio Marketplace and/or Open VSX.
  Triggered by `workflow_run` after `ci-release.yaml` completes, only when that run created release; also manually dispatchable.
- `docs.yml` — VitePress to GitHub Pages.
  Starts only by dispatch: release workflow dispatches it for new release tag, maintainer can dispatch by hand with optional `ref` (empty builds dispatched ref).
  Push to `main` does not deploy docs.

When adding gate, expose it as `task`, call that task from workflow.

### Releasing

Root package, `variant-api`, `variant-vscode`, `chat-renamer` share one version (`task release:version` fails when they differ).
Run `task release:prepare` on clean, current `main` (tracked files unchanged; `gh` authenticated).
It chains four tasks, each runnable alone to resume after failure:

1. `task release:check`: refuses unless on `main`, tracked files unchanged, not behind `origin/main`, versions agree, `gh` authenticated.
2. `task version:incr:patch`: bumps every package and `bun.lock`.
3. `task release:changelog`: in every `CHANGELOG*.md` replaces `Unreleased` heading with `## [<version>] - <date>` (section's bullets stay under it; changelog without `Unreleased` gets section above its newest version), adds GitHub-generated pull request list as `### Release notes`.
   No `Unreleased` heading remains, so add `## Unreleased` again when recording next change.
4. `task release:pr`: commits `chore(release): v<version>` on `release/v<version>`, pushes it, opens pull request into `main` with generated notes as body.
   If push fails, fix remote, run `task release:pr` again.

Never tags or merges.
Human reviews and merges pull request; green build then tags and releases that version, runs `publish-extensions.yaml` for it.
To publish older tag by hand, dispatch `publish-extensions.yaml` with tag.
Release workflow calls `packslip.yaml` after it creates release.

`release.toml` at repository root declares resources of signed bundle, today `bash`, `zsh`, `fish` completions running `variant completions {shell}`.
Signing job checks repository out to read it, passes it to `jdx/packslip` as `manifest`.
Action overrides `project` and `[source]`, sets `version`, `url_base`, `tag`, `commit` per release, so file sets only `project`, `bin`, `[source] repo`, resources.
`packslip show packslip.sigstore.json` lists what release declared.

## Review and delivery

- Use Conventional Commits (`type(scope): summary`), keep commits focused.
- OpenSpec history is artifact commits plus code between: one spec-change commit at start (`openspec/changes/$slug/` only), code/test commits while implementing, `tasks.md` checkbox commit at wrapup if edits still dirty, then separate **sync-archive** commit (sync deltas into `openspec/specs/`, then move change under `openspec/changes/archive/`).
  Do not mix specs or `tasks.md` with product code. Do not mix tasks commit with sync-archive commit.
- Sync-archive on same feature branch as product pull request.
  No second branch or second pull request for archive.
- Work on short-lived feature branch based on `main` unless repository owner explicitly directs different documentation-only flow.
- Keep branch current, open GitHub pull request for human review (`gh`).
- Agents may prepare and push branch when asked. Must not delete it.
  Must not merge it unless user **explicitly** requested merge and GitHub Actions result is success.
  Human reviewer owns merge by default.
- Sync-archive OpenSpec change only after its tasks and strict validation pass.

Never commit credentials or temporary environment state.
Do not publish values from local handover notes; extract only stable, non-sensitive facts into durable documentation.
Committed specs, code, docs do not name other local products, customer repositories, machine paths.
Chat may.
