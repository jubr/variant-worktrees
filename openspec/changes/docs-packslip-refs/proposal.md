## Why

Getting Started and both READMEs still tell a reader to install the CLI with `mise use github:jubr/variant-worktrees`. The signed release is the packslip backend, and `variant init` already writes `packslip:jubr/variant-worktrees`. A new project should be shown that same command.

## What Changes

- The install command shown to a reader is `mise use packslip:jubr/variant-worktrees` on Getting Started (`docs/index.md`), the repository README, and the `variant-vscode` README.
- Those pages, and the rest of `docs/`, no longer contain a Mise install command for the `github:jubr/variant-worktrees` backend: `mise use`, `mise x`, `mise link`, or `mise install`, with or without a version suffix.
- The docs and README tests that lock the old command expect the packslip command and fail if a github-backend install command comes back.

Not in this change:

- Archived changes under `openspec/changes/archive/`. They record what those changes said.
- Released `CHANGELOG.md` bullets. An Unreleased note records this docs change; older release text stays.
- `variant init` still treats an existing `github:jubr/variant-worktrees` tool entry as already listed and does not rewrite it. `docs/guide/commands.md` keeps that sentence. That is not an install instruction.
- The Installation page one-shot `mise x packslip:jubr/variant-worktrees@ -- variant init`. It already uses the packslip backend and runs the CLI once before `init` writes the tool.

## Capabilities

### New Capabilities

### Modified Capabilities

- `docs/site`: Getting Started documents `mise use packslip:jubr/variant-worktrees`. Tracked files under `docs/` contain no Mise install command for the `github:jubr/variant-worktrees` backend.
- `docs/readmes`: The repository README and the `variant-vscode` README install the CLI with `mise use packslip:jubr/variant-worktrees` and contain no Mise install command for the `github:jubr/variant-worktrees` backend.

## Impact

- `docs/index.md`, `README.md`, `packages/variant-vscode/README.md`.
- `scripts/docs-site.spec.ts` and `packages/variant-vscode/src/test/readme.spec.ts`.
- `CHANGELOG.md` Unreleased.
- Current requirements in `openspec/specs/docs/site/spec.md` and `openspec/specs/docs/readmes/spec.md` (applied when this change is synced).
