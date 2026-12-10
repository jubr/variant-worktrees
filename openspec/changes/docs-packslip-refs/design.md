## Context

See proposal.md. Three live install snippets still name the github backend: `docs/index.md`, `README.md`, and `packages/variant-vscode/README.md`. `scripts/docs-site.spec.ts` reads the built Getting Started page, and `packages/variant-vscode/src/test/readme.spec.ts` reads the repository README. Both expect `mise use github:jubr/variant-worktrees`. `variant init` already writes `"packslip:jubr/variant-worktrees" = "latest"` and leaves an existing `github:jubr/variant-worktrees` entry untouched.

## Goals / Non-Goals

**Goals:**

- The three install snippets and the tests that lock them name `mise use packslip:jubr/variant-worktrees`.
- A search of `docs/`, `README.md`, and `packages/variant-vscode/README.md` fails the build when a github-backend install command is present.

**Non-Goals:**

- Rewriting `openspec/changes/archive/` or released changelog bullets.
- Changing `packages/variant-api/src/mise-augment.ts` or the requirement in `openspec/specs/tools/mise/spec.md`.
- Editing the Commands page sentence about an existing `github:jubr/variant-worktrees` entry, or the Installation page one-shot `mise x packslip:jubr/variant-worktrees@ -- variant init`.

## Decisions

- **Replace the install command, not every `github:jubr/variant-worktrees` string.** The Commands page and the init step name that tool id so an old Mise file is not given a second entry. An install command is `mise use`, `mise x`, `mise link`, or `mise install` followed by `github:jubr/variant-worktrees`, with or without `@` and a version. Alternative: delete every `github:jubr/variant-worktrees` mention. Rejected, because that would either drop the compatibility note or require init to rewrite existing files.
- **Tests read the same surfaces the specs name.** Getting Started stays an assertion on the built page (`scripts/docs-site.spec.ts` runs `task docs:build` first). The github-backend ban on `docs/` is a source scan in that file, so `docs/guide/commands.md` can keep the tool id. Both READMEs are source assertions in `packages/variant-vscode/src/test/readme.spec.ts`.
- **Changelog.** One Unreleased bullet states that the documented install command is `mise use packslip:jubr/variant-worktrees`. Older bullets stay.

## Risks / Trade-offs

- [A reader with `github:jubr/variant-worktrees` already in `mise.toml` follows the new snippet and gets a second tool] → Init still treats that entry as listed. The docs do not tell them to add the packslip line beside it. The Commands page still says the existing entry is left as it is.
- [The built-page test stays green against a stale `docs/.vitepress/dist`] → The spec file builds the site before reading Getting Started, so the assertion sees the markdown under test.

## Migration Plan

Docs and tests only. No schema, command, or install-path change. Rollback is reverting the three snippets, the two tests, and the Unreleased bullet.
