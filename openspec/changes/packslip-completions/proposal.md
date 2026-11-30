## Why

The signed packslip bundle of a release lists only the six `variant` executables. A consumer that installs `variant` from it (for example Mise with `packslip:jubr/variant-worktrees`) gets no shell completions, although `variant completions <shell>` already prints them. packslip can ship such completions as a resource, so the bundle should declare them.

## What Changes

- Add `release.toml` at the repository root. It sets `project = "github.com/jubr/variant-worktrees"`, `bin = ["variant"]` and `[source] repo = "https://github.com/jubr/variant-worktrees"`, and declares one `[[resource]]` of kind `completion` for `bash`, `zsh`, and `fish`, produced by running the release executable: `variant completions {shell}`. It sets no `version`, `url_base`, `tag`, or `commit`, which change per release. The packslip action overrides `project` and `[source]` from the workflow's repository, so the file's values only describe the same repository for a local `packslip create`.
- The signing job in `.github/workflows/packslip.yaml` checks out the repository (pinned to a full commit, no persisted credentials, still `contents: read`) and passes `manifest: release.toml` to `jdx/packslip`. Its `bin: variant` input moves into `release.toml`, since passing both records the `variant` command twice per artifact.
- Tests: `scripts/packslip-workflow.spec.ts` covers the workflow wiring; a new spec checks `release.toml` (resource kind, shells, `{shell}` placeholder, executable name, no keys the action overrides).
- Docs: `CONTRIBUTING.md` (release section), `docs/guide/cli.md` and `README.md` (the bundle declares the completions), `CHANGELOG.md`.
- No change to the `variant completions` command, its output, the release assets, or the checksum file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `meta/release-artifacts`: the signed release bundle also declares shell completions for the `variant` command, which needs the signing job to check out the repository and pass a manifest.

## Impact

- `release.toml` (new), `.github/workflows/packslip.yaml`, `scripts/packslip-workflow.spec.ts`, a new `scripts/release-toml.spec.ts`, `CONTRIBUTING.md`, `docs/guide/cli.md`, `README.md`, `CHANGELOG.md`.
- Consumers see the new resource only for releases signed after this change. Older tags have no `release.toml`; re-signing one by hand uses the `release.toml` on `main`.
- Unchanged: `variant-cli` code and `openspec/specs/variant-cli/completions/spec.md`.
