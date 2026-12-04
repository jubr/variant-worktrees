## Why

Setting up the [workspace layout](../../../docs/guide/workspace.md#starting-from-this-layout) for a new project takes six hand-run steps: make the root folder, clone the project into it, trust and install Mise, link the shared files, write the database variables, and `variant init`. People skip or get steps wrong (a missing `AGENTS.md` symlink silently breaks `variant.main` detection). One command should do the whole sequence for a git URL.

## What Changes

- New command `variant [-C {dir}] bootstrap --url {git-url} [--root {root}] [--abbr {abbr}] [--symlinks {links}] [--mise-trust yes|no]`, also the library call `client.bootstrap` and the MCP tool `variant_bootstrap`. It:
  - names the checkout `{main}` after the last segment of the URL without a `.git` suffix, and derives `{abbr}` from it (the `variant.abbr` rule) unless `--abbr` gives it;
  - creates `{root}` (default `{abbr}`) in `{dir}` (the `-C` directory, else `.`) and clones the URL into `{root}/{main}`;
  - links each name of `--symlinks` (default `.agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md`) from `{root}/` into `{main}`;
  - writes `{root}/mise.local.toml` with placeholders for the database variables that `variants.yaml` references;
  - with `--mise-trust yes`, runs `mise trust --all` in `{main}` first (default `no`; nothing is installed);
  - runs every step of `variant init` in `{main}` (`variants.yaml`, `.gitignore`, Mise), with the options of `init` (`--prefix`, `--file`, `--gitignore`, `--mise`, `--force`) inherited.
- Documentation and `--help` list `bootstrap` before `init`. The docs explain each step and link to the Workspace page; the Workspace page offers the command as the short way into the layout.
- README, `docs/guide/commands.md`, `docs/guide/cli.md`, `docs/vscode/mcp.md` and `CHANGELOG.md` cover the new command (CONTRIBUTING: documenting new commands).

## Capabilities

### New Capabilities

- `variant-api/bootstrap`: the `bootstrap` command: names, layout, clone, symlinks, the root `mise.local.toml`, the init steps, refusals and the result.

### Modified Capabilities

- `variant-api/commands`: `bootstrap` is a `basic` command and precedes `init` in the registry; a required argument is a mandatory CLI flag.
- `docs/site`: Commands page, CLI page and Workspace page cover `bootstrap`, in the order `bootstrap`, `init`.

## Impact

- `packages/variant-api`: new operation, `VariantClient.bootstrap`, a command definition ahead of `init`, an `abbr` input to the `variants.yaml` writer shared with `init`, the `choice` flag `miseTrust`.
- `packages/variant-config`: `renderInitConfig` accepts an explicit `abbr`.
- `packages/variant-cli`: mandatory flags, text layout of the result; help order follows the registry.
- `packages/variant-mcp`: the tool is generated from the definition.
- Docs: `docs/guide/commands.md`, `docs/guide/cli.md`, `docs/guide/workspace.md`, `docs/vscode/mcp.md`, README, CHANGELOG.

Non-goals: `mise install` of the cloned project, trusting its Mise configuration unless `--mise-trust yes` is given, creating a variant, a UI for bootstrapping in the editor, cloning into an existing `{main}`, any change to what `init` itself does.
