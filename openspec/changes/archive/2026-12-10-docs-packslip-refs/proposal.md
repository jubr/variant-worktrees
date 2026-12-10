## Why

Getting Started and both READMEs still tell a reader to install the CLI with `mise use github:jubr/variant-worktrees`. The signed release is the packslip backend, and `variant init` already writes `packslip:jubr/variant-worktrees`. A new project should be shown that same command.

## What Changes

- The install command shown to a reader is `mise use packslip:jubr/variant-worktrees` on Getting Started (`docs/index.md`), the repository README, and the `variant-vscode` README.
- Getting Started, beside its first mention of mise, says in prose that the packslip backend needs a Mise `min_version`, and that this repository sets `2026.11.12`. That note is not a copied toml line, and no test asserts it.
- Those pages, and the rest of `docs/`, no longer contain a Mise install command for the `github:jubr/variant-worktrees` backend: `mise use`, `mise x`, `mise link`, or `mise install`, with or without a version suffix.
- The docs and README tests that lock the old command expect the packslip command and fail if a github-backend install command comes back.
- `variant init` rewrites a Mise entry `github:jubr/variant-worktrees` to `packslip:jubr/variant-worktrees`, keeps the version, and reports it the way other migrations do: `{file}: github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees`. When the packslip tool is already listed, the github line is removed and the message says it was ignored because `packslip:jubr/variant-worktrees` is present. `docs/guide/commands.md` says that.

Not in this change:

- Archived changes under `openspec/changes/archive/`. They record what those changes said.
- Released `CHANGELOG.md` bullets. An Unreleased note records this change; older release text stays.
- The Installation page one-shot `mise x packslip:jubr/variant-worktrees@ -- variant init`. It already uses the packslip backend and runs the CLI once before `init` writes the tool.

## Capabilities

### New Capabilities

### Modified Capabilities

- `docs/site`: Getting Started documents `mise use packslip:jubr/variant-worktrees` and, beside the first mention of mise, notes that the packslip backend needs a Mise `min_version` (this repository sets `2026.11.12`). Tracked files under `docs/` contain no Mise install command for the `github:jubr/variant-worktrees` backend.
- `docs/readmes`: The repository README and the `variant-vscode` README install the CLI with `mise use packslip:jubr/variant-worktrees` and contain no Mise install command for the `github:jubr/variant-worktrees` backend.
- `tools/mise`: An existing `github:jubr/variant-worktrees` tool entry is rewritten to `packslip:jubr/variant-worktrees`. The version stays. The result status is `migrated` and the message matches the other migration notices. `variant init` reports that step as changed.

## Impact

- `docs/index.md`, `docs/guide/commands.md`, `README.md`, `packages/variant-vscode/README.md`.
- `packages/variant-api/src/mise-augment.ts`, its spec, and the `init` result status that records a mise change.
- `scripts/docs-site.spec.ts` and `packages/variant-vscode/src/test/readme.spec.ts`.
- `CHANGELOG.md` Unreleased.
- Current requirements in `openspec/specs/docs/site/spec.md`, `openspec/specs/docs/readmes/spec.md`, and `openspec/specs/tools/mise/spec.md` (applied when this change is synced).
