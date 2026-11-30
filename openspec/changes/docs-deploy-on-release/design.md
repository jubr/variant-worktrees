## Context

`ci-release.yaml` (workflow name `Release`) creates the release in its `release` job with `gh release create "v${VERSION}" --target "$GITHUB_SHA"` and the default `github.token`. Events caused by `GITHUB_TOKEN` do not start other workflows, except `workflow_dispatch` and `repository_dispatch`. See proposal.md - Why.

The `packslip` job already shows when a release was created in this run: `needs.release.result == 'success'`, on `main`, `exists == 'false'`, and not a dry-run dispatch.

## Goals / Non-Goals

**Goals:**

- Deploy the docs once per new release, from the released tag.
- Keep manual dispatch, the `pages` concurrency group, the permissions, and the `github-pages` environment of `docs.yml`.

**Non-Goals:**

- Using a PAT or app token.
- Changing `publish-extensions.yaml`.
- Docs deploy gating on the signing job.

## Decisions

- **An explicit `docs` job in `ci-release.yaml`, not a trigger in `docs.yml`.** The release run knows whether it created a release, so no sha-to-tag lookup (`resolve` job) is needed. Alternatives: `on: release: published` never starts; `workflow_run` (as `publish-extensions.yaml`) needs the lookup and also fires for dry runs.
- **`gh workflow run docs.yml --ref "$GITHUB_REF_NAME" -f ref="v${VERSION}"`.** `--ref` names the branch whose workflow file runs (`main`), `ref` the code that is built. The job has `permissions: actions: write` and nothing else, `GH_TOKEN` is `github.token`.
- **The job `needs: [version, release]` and has the `if` of `packslip`.** It does not wait for `packslip`: signing adds an asset to the release and changes no docs.
- **`docs.yml` keeps one trigger, `workflow_dispatch`, with an optional string input `ref`.** `build` checks out `${{ inputs.ref }}`; empty means the dispatched ref, as `actions/checkout` does. A merge to `main` after the release cannot leak into the deployed docs because the tag is built.
- **The dispatch step has `continue-on-error: true` and prints a warning.** A failed dispatch must not fail the `Release` run: `publish-extensions.yaml` runs only when that run succeeded.
- **Tests parse the YAML**: `scripts/docs-workflow.spec.ts` for `docs.yml`, `scripts/ci-release-workflow.spec.ts` for the job.

## Risks / Trade-offs

- [Docs fixes on `main` wait for the next release] → intended; dispatch `Deploy Docs` for an urgent fix.
- [A failed dispatch is easy to miss] → the step writes a warning annotation and the step summary, and a maintainer can dispatch `Deploy Docs` with the tag.
- [`ref` is free text] → only a user with write access can dispatch, and `actions/checkout` fails on an unknown ref.
