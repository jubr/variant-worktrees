## Why

`docs.yml` deploys the documentation to GitHub Pages on every push to `main`, so the public site shows unreleased behavior while the installable version is older. The site should change when a new version ships, and the release workflow should be the one that says so, explicitly.

## What Changes

- `docs.yml` no longer starts on `push`, and has no `workflow_run` trigger either. It starts only by `workflow_dispatch`, which gets an optional `ref` input (a tag or commit) that `build` checks out.
- `ci-release.yaml` gets a new `docs` job after `release`. It runs only when that run created the release (the conditions of the `packslip` job) and dispatches `docs.yml` for the new tag: `gh workflow run docs.yml --ref main -f ref=v<version>`. A dry run, an already-released version, and a failed release dispatch nothing.
- `workflow_dispatch` is used because a release created with `GITHUB_TOKEN` does not fire `on: release: published`, and a `workflow_run` trigger would need a job that guesses from a commit sha whether a release happened. Dispatches made with `GITHUB_TOKEN` do start a workflow run.

## Capabilities

### New Capabilities

### Modified Capabilities

- `meta/release-artifacts`: a new requirement, "Docs deploy on release".

## Impact

- `.github/workflows/docs.yml`, `.github/workflows/ci-release.yaml` (one job), new `scripts/docs-workflow.spec.ts`, and a new scenario set in `scripts/ci-release-workflow.spec.ts`.
- `CONTRIBUTING.md` (CI list), `CHANGELOG.md` (Unreleased).
- No change to `publish-extensions.yaml` or any `variant` command. No `bleed:cli`.
