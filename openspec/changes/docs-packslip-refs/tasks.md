## 1. Tests first

- [ ] 1.1 In `scripts/docs-site.spec.ts`, expect the built Getting Started page to contain `mise use packslip:jubr/variant-worktrees` for [specs/docs/site | Getting started](../../specs/docs/site/spec.md#requirement-getting-started). Scan tracked files under `docs/` and fail when one contains `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, or `mise install github:jubr/variant-worktrees` for [specs/docs/site | Docs omit the github backend install command](../../specs/docs/site/spec.md#requirement-docs-omit-the-github-backend-install-command). Still expect `docs/guide/commands.md` to say a Mise file that already lists `github:jubr/variant-worktrees` is left as it is, and `docs/guide/installation.md` to contain `mise x packslip:jubr/variant-worktrees@ -- variant init`. Verify `mise x -- bun test scripts/docs-site.spec.ts` fails because Getting Started still shows the github command.
- [ ] 1.2 In `packages/variant-vscode/src/test/readme.spec.ts`, expect `README.md` and `packages/variant-vscode/README.md` to contain `mise use packslip:jubr/variant-worktrees` and to contain none of the four github-backend command forms, for [specs/docs/readmes | Repository README content](../../specs/docs/readmes/spec.md#requirement-repository-readme-content), [specs/docs/readmes | Extension README install command](../../specs/docs/readmes/spec.md#requirement-extension-readme-install-command), and [specs/docs/readmes | READMEs omit the github backend install command](../../specs/docs/readmes/spec.md#requirement-readmes-omit-the-github-backend-install-command). Verify `mise x -- bun test packages/variant-vscode/src/test/readme.spec.ts` fails on the current github command.

## 2. Install command

- [ ] 2.1 In `docs/index.md`, `README.md`, and `packages/variant-vscode/README.md`, replace `mise use github:jubr/variant-worktrees` with `mise use packslip:jubr/variant-worktrees`. Leave `docs/guide/commands.md` and `docs/guide/installation.md` unchanged. Verify `mise x -- bun test scripts/docs-site.spec.ts packages/variant-vscode/src/test/readme.spec.ts` passes.

## 3. Changelog

- [ ] 3.1 Add an Unreleased bullet that the documented install command is `mise use packslip:jubr/variant-worktrees`. Leave released sections unchanged. Verify `CHANGELOG.md` contains that bullet under `## Unreleased`.

## 4. Verify

- [ ] 4.1 Run `mise x -- openspec validate --all --strict --no-interactive` and confirm it passes.
