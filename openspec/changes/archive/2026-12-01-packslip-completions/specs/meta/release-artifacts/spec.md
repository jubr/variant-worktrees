## MODIFIED Requirements

### Requirement: Signed release bundle

The repository SHALL ship one reusable workflow, `.github/workflows/packslip.yaml`, that signs the six `variant` executables of one published GitHub Release and uploads `packslip.sigstore.json` to that release. The release workflow SHALL call it, passing the tag `v<version>`, only after that run created the release. A dry run SHALL NOT call it. A run that finds `v<version>` already released SHALL NOT call it. A maintainer SHALL be able to run the same workflow by hand for one tag. The job that runs the signing action SHALL have `contents: read`, SHALL NOT have `contents: write`, SHALL have `id-token: write` and `attestations: write`, and SHALL NOT upload the bundle. That job SHALL download exactly the six `variant` executables and no other release asset. That job SHALL check out the repository, with a full-commit pin and without persisting credentials, and SHALL pass `release.toml` to the signing action as its manifest. The following job SHALL have `contents: write`, SHALL NOT have `id-token: write`, and SHALL upload only `packslip.sigstore.json`. The bundle SHALL name the command `variant` on each of the six platforms and SHALL link build provenance for each executable. `jdx/packslip`, `actions/checkout`, `actions/upload-artifact`, and `actions/download-artifact` in this workflow SHALL be pinned to full commits.

#### Scenario: New release is signed

- **WHEN** the release workflow creates release `v1.2.3`
- **THEN** that release has an asset `packslip.sigstore.json`
- **AND** the job that ran the signing action could not change the release

#### Scenario: Dry run

- **WHEN** a maintainer dispatches the release workflow as a dry run
- **THEN** the signing workflow is not called

#### Scenario: Already released

- **WHEN** the release workflow finds `v<version>` already released
- **THEN** it does not call the signing workflow

#### Scenario: Feature branch

- **WHEN** the CI workflow runs on a feature branch
- **THEN** it does not call the signing workflow

#### Scenario: Sign an existing tag by hand

- **WHEN** a maintainer dispatches the signing workflow with tag `v1.2.3` and that release has all six `variant` executables
- **THEN** `packslip.sigstore.json` is uploaded to that release
- **AND** the `.vsix` files, executables, and checksum file on that release are left unchanged

#### Scenario: Release not signable

- **WHEN** the named tag has no release, or the release lacks any of the six `variant` executables
- **THEN** the signing workflow fails and uploads no bundle

#### Scenario: Signing fails after the release exists

- **WHEN** the release workflow creates the release and signing then fails
- **THEN** the release workflow fails
- **AND** a later run that finds the tag already released does not sign it

#### Scenario: Workflow file

- **WHEN** `.github/workflows/packslip.yaml` is read
- **THEN** the job that runs the signing action sets `contents: read` and does not upload
- **AND** that job checks out the repository without persisting credentials and passes `manifest: release.toml` to the signing action, which names the `variant` executable and so gets no `bin` input
- **AND** only the following job sets `contents: write`
- **AND** `jdx/packslip`, `actions/checkout`, `actions/upload-artifact`, and `actions/download-artifact` are pinned to full commits

### Requirement: Release ships shell completions

`release.toml` at the repository root SHALL declare the completions of the `variant` command as a resource of the signed release bundle. It SHALL declare one `completion` resource for `bash`, `zsh`, and `fish` that names the executable `variant` and runs `variant completions {shell}`, with `{shell}` standing for the requested shell, and that applies to every artifact. It SHALL set `project` to `github.com/jubr/variant-worktrees`, `bin` to `["variant"]`, and `[source]` `repo` to `https://github.com/jubr/variant-worktrees`. It SHALL NOT set `version`, `url_base`, `tag`, or `commit`, which differ per release and which the signing action sets itself. Each declared shell SHALL be one that `variant completions <shell>` prints a script for.

#### Scenario: Completions declared

- **WHEN** `release.toml` is read
- **THEN** it has a `completion` resource for `bash`, `zsh`, and `fish`
- **AND** the resource names the executable `variant` and its command is `variant completions {shell}`

#### Scenario: Bundle records the completions

- **WHEN** a release is signed and the bundle is inspected with `packslip show`
- **THEN** each of the six `variant` artifacts has `completion` resources for `bash`, `zsh`, and `fish` from the `variant` executable

#### Scenario: Every declared shell prints a script

- **WHEN** `variant completions <shell>` runs for each shell `release.toml` declares
- **THEN** each run exits with code 0 and prints a non-empty script

#### Scenario: Repository and executable named

- **WHEN** `release.toml` is read
- **THEN** `project` is `github.com/jubr/variant-worktrees`, `bin` is `["variant"]`, and `[source]` `repo` is `https://github.com/jubr/variant-worktrees`

#### Scenario: No per-release values

- **WHEN** `release.toml` is read
- **THEN** it sets none of `version`, `url_base`, `tag`, and `commit`

#### Scenario: Release assets unchanged

- **WHEN** a release is published
- **THEN** its assets are the same as without `release.toml`, and `release.toml` is not uploaded to the release
