## 1. Docs workflow

- [ ] 1.1 Red then green in `scripts/docs-workflow.spec.ts`, modeled on `scripts/ci-release-workflow.spec.ts` and `scripts/packslip-workflow.spec.ts`: `docs.yml` has `workflow_dispatch` as its only trigger (no `push`, no `workflow_run`), with an optional string input `ref`; `build` checks out `inputs.ref`; the `pages` concurrency group, the permissions, and the `github-pages` environment of `deploy` stay. Change `.github/workflows/docs.yml`. Verify `bun test scripts/docs-workflow.spec.ts` passes.

## 2. Release workflow

- [ ] 2.1 Red then green in `scripts/ci-release-workflow.spec.ts`: a `docs` job needs `version` and `release`, has the `if` of the `packslip` job (release succeeded, `main`, `exists == 'false'`, not a dry run), has `permissions` of `actions: write` only, and runs `gh workflow run docs.yml` with `ref` `v${VERSION}`; its dispatch step has `continue-on-error: true`. Add the job to `.github/workflows/ci-release.yaml`. Verify `bun test scripts` and `task lint:workflows` pass.

## 3. Docs and housekeeping

- [ ] 3.1 Update the `docs.yml` line in the CI list of `CONTRIBUTING.md` (and the `ci-release.yaml` line, which now dispatches it), add an Unreleased bullet to `CHANGELOG.md`, and grep `docs/` and `README.md` for text that says docs deploy on every push to `main`.
- [ ] 3.2 Task-group commits (`ci(docs): ...`) with the code, tests and docs of 1.1, 2.1 and 3.1, and `task check:all` and `openspec validate --all --strict --no-interactive` pass.
