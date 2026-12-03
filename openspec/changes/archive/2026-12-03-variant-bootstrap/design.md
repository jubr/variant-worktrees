## Context

`init` already writes `variants.yaml`, `.gitignore` and the Mise entry for one directory (`operations/init.ts`, `variant-config/init-config.ts`).
The layout of the Workspace page (root folder, clone, links, `mise.local.toml`) is set up by hand and by the `parent-symlink-here` task of this repository.
`variant.main` is found through the parent `AGENTS.md` symlink, `variant.abbr` from the base name of `main`, `-C` is a global CLI option that changes the process directory before configuration is read.
See proposal.md for the motivation and [specs/variant-api/bootstrap](specs/variant-api/bootstrap/spec.md) for the behavior.

## Goals / Non-Goals

**Goals:**

- One command, in the same core/CLI/MCP shape as the other commands (command definition, `VariantClient` method, text layout).
- Reuse `initProject` unchanged for the init steps; `bootstrap` composes it.
- Refuse before writing anything wherever the inputs allow it.

**Non-Goals:**

- Installing the cloned project's Mise tools; trusting its configuration other than by `--mise-trust yes`.
- Rollback of a partly finished run, beyond removing a `{root}` that a failed clone created.
- Editor UI; a worktree for a first variant.

## Decisions

**Compose, do not fork `init`.**
`bootstrapProject` validates, creates the folder, clones (`git clone <url> <main>` with `cwd` at `{root}`), links, writes the Mise file, then calls `initProject({ cwd: main }, options)`.
The alternative, an `init` that knows about layouts, would give `init` two meanings and change its spec.

**`abbr` flows into the written file, not into the directory name.**
The abbreviation of `{main}` is what `variant.abbr` derives anyway, so the default needs no extra key; an explicit `--abbr` must reach `variants.yaml`.
`InitOptions` gets an internal `abbr` that `renderInitConfig` writes in place of the detected value; the `init` command definition does not offer it, so `init`'s CLI surface is unchanged.
Alternative: patch the file afterwards. Rejected: two writers of one file.

**The URL is a mandatory flag, `--url`.**
Every command takes flags only today, and `lifecycleCommand` rejects every positional value to protect the slug; a flag keeps that rule and needs no parser change beyond one check.
`ArgDefinition.required` already exists for the MCP tool and the webview form; the CLI starts to enforce it (cleye has no required flags), before `execute()` runs, and the help marks the flag.
Alternative: a positional `{git-url}`. Rejected on request, and it would have needed a second argument kind in the registry.

**Root `mise.local.toml` is written before init, trusted by Mise, with PostgreSQL placeholders.**
Init reads the database from `mise env`, so the file must exist, and Mise must trust it, for `variants.yaml` to reference `${POSTGRES_*}` with `# from ../mise.local.toml`.
Bootstrap wrote the file itself, so trusting exactly it is safe (`mise trust <file>`).
The clone's own Mise configuration is trusted only when asked (`--mise-trust yes`, a `yes|no` choice like the other two-token flags, default `no`): its `env`, templates and tasks can run code, and the Workspace guide tells the reader to read `mise.toml` first.
`yes` runs `mise trust --all` in `{main}` once, before the init steps, as `variant create` does for a worktree, and installs nothing.
Without it, Mise refuses the configuration and `init` fails before writing; `bootstrap` turns that into one error that names `--mise-trust=yes` and the follow-up command, and keeps the finished steps.
PostgreSQL is the only placeholder set because `init` has a reference form for it only; a person using another database edits the file and `variants.yaml`.

**Symlinks are relative and skip what is missing.**
Relative links keep the root movable and match the guide's tree.
A missing source is never an error, as in `parent-symlink-here`; the result reports it as `missing` either way.
What differs is the log level (`logD` / `logW` of `variant-log`): a name of the default list (`CLAUDE.md` in most projects) is expected to be absent and logs at `debug`, a name the person typed with `--symlinks` is a likely mistake and logs at `warn`.
The distinction is whether `symlinks` was given, not whether its value equals the default.
Existing destinations are never replaced.

**Existing `variants.yaml` in the clone is kept.**
A project that already adopted Variant must not make the first command fail on `init`'s refusal; `--force` replaces it.
Implemented by resolving `file` to `false` for `initProject` when the lookup (`findConfigFile`) finds a file and `force` is not set.

**Name from URL by string rules, no network.**
Strip trailing `/`, take the text after the last `/` or `:`, drop `.git`. Works for HTTPS, SSH, scp-like and path URLs.

**Order in the registry.**
`bootstrap` is inserted before `init`; help, MCP tools and docs follow the registry order, and `scripts/docs-site.spec.ts` checks the docs against it.

## Risks / Trade-offs

- [Untrusted Mise in most real projects makes the last step fail with the default `no`] → The error names `--mise-trust=yes` and the follow-up command; the docs show the flag in the example.
- [`git clone` can prompt for credentials] → Run it with inherited stdio disabled and `GIT_TERMINAL_PROMPT=0`, so the call fails with git's message instead of hanging in the MCP server.
- [A relative `--root` with parents leaves created parents behind after a failed clone] → Only the leaf `{root}` that this run created is removed; parents are kept.
- [PostgreSQL placeholders change autodetection of a project without a database] → The root file is outside the repository and the text output says to edit it.

## Migration Plan

Additive. No stored data changes. Rollback is reverting the change; created layouts are plain directories.
