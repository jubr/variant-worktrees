## Context

See proposal.md. Three live install snippets still name the github backend: `docs/index.md`, `README.md`, and `packages/variant-vscode/README.md`. `variant init` writes `"packslip:jubr/variant-worktrees" = "latest"` and, today, leaves an existing `github:jubr/variant-worktrees` entry untouched (`packages/variant-api/src/mise-augment.ts`). Configuration migrations rename a key in place and report `{file}: {old} is now {new}`, or `{file}: {old} was ignored because {new} is present` when both names exist (`packages/variant-config/src/legacy.ts`).

## Goals / Non-Goals

**Goals:**

- The install snippets and the tests that lock them name `mise use packslip:jubr/variant-worktrees`.
- A search of `docs/`, `README.md`, and `packages/variant-vscode/README.md` fails the build when a github-backend install command is present.
- The mise step rewrites a `github:jubr/variant-worktrees` tool entry to `packslip:jubr/variant-worktrees` and reports it with those same two notice shapes. `variant init` records the step as changed.

**Non-Goals:**

- Rewriting `openspec/changes/archive/` or released changelog bullets.
- Forcing the migrated version to `latest`. The version on the github line stays.
- Editing the Installation page one-shot `mise x packslip:jubr/variant-worktrees@ -- variant init`.
- Making `variant init` write `min_version`. Getting Started mentions it in prose. The repository `mise.toml` already has the line.
- A test that asserts the `min_version` sentence.

## Decisions

- **Rewrite the tool key on its line.** `"github:jubr/variant-worktrees" = "1.2.3"` becomes `"packslip:jubr/variant-worktrees" = "1.2.3"`. Every other line stays. Same rule as `filename` becoming `database`: the value moves with the name. Alternative: append a second packslip line and leave the github line. Rejected, because the file would list the tool twice.
- **Both names: drop the github line.** The packslip line stays. The message is `{file}: github:jubr/variant-worktrees was ignored because packslip:jubr/variant-worktrees is present`. Same rule as `filename` when `database` is already present.
- **Status `migrated`.** `created`, `added`, and `unchanged` stay for the cases they already name. `AugmentMiseResult.status` and `InitResult.mise.status` gain `migrated`. `init` sets `changed` for `created`, `added`, and `migrated`. A file that is not valid TOML, or whose `tools` value cannot be rewritten in place, stays `failed` and unchanged.
- **Tests read the same surfaces the specs name.** Getting Started stays an assertion on the built page. The github-backend ban on `docs/` is a source scan. The Commands page asserts the migration sentence. Both READMEs are source assertions.
- **One prose note, at the first mise mention.** Getting Started already introduces mise in "In another project". A sentence there says the packslip backend needs a Mise `min_version` and that this repository sets `2026.11.12`. It is not the toml assignment from `mise.toml`, and it is not repeated on the Installation page or the READMEs. No test looks for it.
- **Changelog.** One Unreleased bullet states the documented install command and the mise migration. Older bullets stay.

## Risks / Trade-offs

- [A pinned github version moves onto the packslip backend, which may not publish that version] → The version is what the file already asked Mise to install. The notice names the rename so the reader can change it.
- [The built-page test stays green against a stale `docs/.vitepress/dist`] → The spec file builds the site before reading Getting Started, so the assertion sees the markdown under test.

## Migration Plan

Docs, the mise step, and tests. No schema change. Rollback is reverting the snippets, the mise rewrite, and the Unreleased bullet. A file already rewritten to packslip is left as it is.
