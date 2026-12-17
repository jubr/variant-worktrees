# meta/release-artifacts Specification

## Purpose

Define the artifacts a green `main` build releases and how they are handed to the Visual Studio Marketplace and Open VSX, so shipping a new version needs a version bump and a human approval, not a developer machine.

## Requirements

### Requirement: Lockstep release version

The release SHALL have one version, shared by the root package, `variant-api`, `variant-cli`, `variant-vscode`, and `chat-renamer`. A release run SHALL fail before building artifacts when those versions differ.

#### Scenario: Versions agree

- **WHEN** all five packages declare version `1.2.3`
- **THEN** the release version is `1.2.3` and the release tag is `v1.2.3`

#### Scenario: Versions differ

- **WHEN** any of the five packages declares a version different from the others
- **THEN** the release run fails and names the packages and their versions

### Requirement: Patch version bump

The repository SHALL provide `task version:incr:patch`, which increments the patch number of the root package and of every `packages/*` package, and writes the same version to the workspace entries in `bun.lock`. It SHALL print the new version. It SHALL change nothing and fail when the packages do not share one version, or when that version is not plain `major.minor.patch`.

#### Scenario: Versions agree

- **WHEN** the root package and every `packages/*` package declare `1.2.3` and the task runs
- **THEN** each of those `package.json` files and each `packages/*` entry in `bun.lock` declares `1.2.4`, and the task prints `1.2.4`

#### Scenario: Versions differ

- **WHEN** any package declares a version different from the others
- **THEN** the task fails, names the packages and their versions, and no file changes

### Requirement: Release only after a green main build

The release workflow SHALL run for pushes to `main` and SHALL build and publish release artifacts only when the full CI workflow succeeded for that commit.

#### Scenario: CI red

- **WHEN** the CI workflow fails for a push to `main`
- **THEN** no release artifacts are published

#### Scenario: CI green

- **WHEN** the CI workflow succeeds for a push to `main`
- **THEN** release artifacts are built and published

### Requirement: Release contents

A release SHALL be a GitHub Release tagged `v<version>` at the built commit. It SHALL contain the variant-worktrees `.vsix`, the chat-renamer `.vsix`, one `variant` single-file executable per supported platform, and a SHA-256 checksum file covering every built asset. The checksum file SHALL NOT list `packslip.sigstore.json`. Supported platforms SHALL be Linux x64, Linux arm64, macOS x64, macOS arm64, Windows x64, and Windows arm64. Each executable SHALL bundle the Bun runtime and the CLI's dependencies, and SHALL NOT need Bun or Node.js installed.

#### Scenario: Assets present

- **WHEN** release `v1.2.3` is published
- **THEN** its assets include `variant-worktrees-1.2.3.vsix` and `chat-renamer-1.2.3.vsix`
- **AND** a `variant` executable for each of the six platforms, named with the version and platform
- **AND** a checksum file listing those built assets and not `packslip.sigstore.json`

#### Scenario: Checksums verify

- **WHEN** a user downloads a built asset and checks it against the checksum file
- **THEN** the checksum matches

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

### Requirement: No duplicate release

The release workflow SHALL NOT create or modify a release when the tag `v<version>` already exists.

#### Scenario: Version already released

- **WHEN** a green push to `main` does not change the version and `v<version>` already exists
- **THEN** no release is created and the run succeeds

#### Scenario: New version

- **WHEN** a green push to `main` carries a version whose tag does not exist
- **THEN** the tag and release are created

### Requirement: Manual registry publication

A separate workflow SHALL publish the `.vsix` files of one chosen release to the Visual Studio Marketplace and to Open VSX. It SHALL start only by manual dispatch naming a release tag, or as the last job of the release workflow when that run created the release, SHALL run in the `marketplace` environment that the registry trusted publishing policies name, and SHALL publish the exact `.vsix` files attached to that release without rebuilding them. The workflow SHALL authenticate to both registries through trusted publishing, without a stored token: no `VSCE_PAT` and no `OVSX_PAT` secret. The OIDC token permission SHALL be granted to the publishing job only.

#### Scenario: Not triggered by itself

- **WHEN** a release is created outside the release workflow or a push lands on `main`
- **THEN** the publish workflow does not run on its own

#### Scenario: Called after a new release

- **WHEN** the release workflow creates release `v<version>`
- **THEN** it runs the publish workflow for that tag as its last job

#### Scenario: Already released version

- **WHEN** the release workflow finds `v<version>` already released
- **THEN** the publish workflow is not run

#### Scenario: Publish a release

- **WHEN** a maintainer dispatches the workflow with tag `v1.2.3`
- **THEN** both `.vsix` files from release `v1.2.3` are published to the Visual Studio Marketplace and to Open VSX

#### Scenario: Unknown tag

- **WHEN** the named tag has no release or lacks a `.vsix`
- **THEN** the workflow fails before contacting either registry

#### Scenario: One registry selected

- **WHEN** the maintainer selects only one registry
- **THEN** only that registry receives the `.vsix` files

#### Scenario: Release files survive repository checkout

- **WHEN** the publish run has downloaded the release `.vsix` files and checked out the repository
- **THEN** every downloaded `.vsix` file is still present when the first registry is contacted
- **AND** the run fails before contacting either registry if none is present

#### Scenario: No stored Open VSX token

- **WHEN** the workflow file is read
- **THEN** it references no `OVSX_PAT` secret, and only the publishing job has `id-token: write`

#### Scenario: No stored Marketplace token

- **WHEN** the workflow file is read
- **THEN** it references no `VSCE_PAT` secret

#### Scenario: Marketplace publication through trusted publishing

- **WHEN** the publishing job runs for the Visual Studio Marketplace
- **THEN** it publishes the `.vsix` file with an OIDC credential that the Marketplace exchanges for the workflow, environment and repository named in its trusted publishing policy

### Requirement: Release preparation task

`task release:prepare` SHALL prepare a patch release from `main` in one command: bump the lockstep version, write release notes into the changelogs, commit them on the branch `release/v<version>`, push that branch, and open a GitHub pull request into `main`. It SHALL NOT create a tag, merge the pull request, or publish anything. It SHALL refuse to start, before changing any file, unless the checkout is on `main`, has no uncommitted changes to tracked files, is not behind `origin/main`, the release packages share one version, and `gh` is authenticated.

#### Scenario: Prepare a release

- **WHEN** a maintainer runs `task release:prepare` on a clean, current `main` whose release version is `1.2.3`
- **THEN** the branch `release/v1.2.4` exists on `origin` with one commit `chore(release): v1.2.4` that bumps every release package to `1.2.4` and updates the changelogs
- **AND** a pull request from that branch into `main` is open
- **AND** no tag `v1.2.4` exists

#### Scenario: Not on main

- **WHEN** the checkout is on a branch other than `main`
- **THEN** the task fails naming the branch and no file is changed

#### Scenario: Uncommitted changes

- **WHEN** a tracked file has uncommitted changes
- **THEN** the task fails and no file is changed

#### Scenario: Behind origin

- **WHEN** `main` is behind `origin/main`
- **THEN** the task fails and no file is changed

#### Scenario: Versions differ

- **WHEN** the release packages do not share one version
- **THEN** the task fails with the version disagreement and no file is changed

### Requirement: Changelog release notes

For the new version, release preparation SHALL add to every `CHANGELOG*.md` of the repository root and of each package a section headed `## [<version>] - <YYYY-MM-DD>`. That section SHALL hold the former contents of the `Unreleased` section, if the changelog has one, followed by a `### Release notes` subsection with the notes GitHub generates for the pull requests merged since the previous release tag. The `Unreleased` section SHALL be removed: a changelog SHALL NOT contain an `Unreleased` heading after release preparation, bracketed or not. The new section SHALL take the place of the `Unreleased` section, or directly precede the newest version section when there was none. A changelog without an `Unreleased` section SHALL NOT fail release preparation. Text outside the `Unreleased` section SHALL NOT change. A contributor who records the next change SHALL add a `## Unreleased` heading again when none exists.

#### Scenario: Unreleased is promoted

- **WHEN** `CHANGELOG.md` has bullets under `## Unreleased` and the release version is `1.2.4`
- **THEN** those bullets appear under `## [1.2.4] - <date>`, followed by `### Release notes`
- **AND** the changelog has no `Unreleased` heading

#### Scenario: Bracketed heading removed

- **WHEN** a package changelog has `## [Unreleased]` above its version sections
- **THEN** the released changelog has no `Unreleased` heading, bracketed or not

#### Scenario: Nothing under Unreleased

- **WHEN** a changelog has an empty `Unreleased` section
- **THEN** its new version section holds only the `### Release notes` subsection
- **AND** the changelog has no `Unreleased` heading

#### Scenario: No Unreleased section

- **WHEN** a changelog has no `Unreleased` section, because the previous release removed it and nothing was recorded since
- **THEN** release preparation succeeds
- **AND** the new version section holds only the `### Release notes` subsection and sits directly above the previous version section

#### Scenario: Notes come from GitHub

- **WHEN** GitHub generates notes between the previous release tag and the new version
- **THEN** each pull request line of those notes appears under `### Release notes` in every changelog

#### Scenario: Version section already present

- **WHEN** a changelog already has a section for the new version
- **THEN** the task fails and writes nothing

### Requirement: Release pull request

The release pull request SHALL be titled `chore(release): v<version>`, SHALL target `main`, and SHALL carry the generated release notes as its body. A failure after the files changed SHALL NOT roll them back, and `task release:pr` SHALL be re-runnable to retry the commit, push, and pull request.

#### Scenario: Pull request content

- **WHEN** the pull request for `v1.2.4` is opened
- **THEN** its title is `chore(release): v1.2.4`, its base is `main`, and its body is the generated release notes

#### Scenario: Push fails

- **WHEN** pushing the release branch fails
- **THEN** the task exits non-zero and the version bump and changelog edits remain in the checkout, committed on `release/v<version>`
- **AND** running `task release:pr` again pushes the branch and opens the pull request

### Requirement: Release executables use the published slim runtime

The release workflow SHALL compile the `variant` executables with one job per supported platform, each compiling only that platform's executable, with the exact Bun version that `mise.toml` pins. Each job SHALL run `task package:cli` for its platform, which chooses the runtime as `meta/dev-bleeds` describes. For a Linux or macOS platform that is the zip `bun-slim-<os>-<arch>-v*.zip` from the newest release `bun-slim-v<X.Y.Z>-<N>` of `github.com/jubr/bun-slim`, where `<X.Y.Z>` is the Bun version `mise.toml` pins and `<N>` is the highest build number released for it, checked against the `SHA256SUMS` of that release. The job SHALL give that task a `GH_TOKEN`. When no release exists for the pinned version, the download fails, or the checksum does not match, the job SHALL print a warning, SHALL compile with the default runtime that ships with Bun, and SHALL NOT fail for that reason. A Windows job SHALL NOT fetch a slim runtime. No job SHALL set `VARIANT_BUN_RUNTIME` and no step other than `task package:cli` SHALL fetch. The release workflow SHALL NOT build Bun. The release assets, their names, and the checksum file SHALL be the same as without this requirement.

#### Scenario: Release found

- **WHEN** `mise.toml` pins Bun `1.4.5`, `github.com/jubr/bun-slim` has the releases `bun-slim-v1.4.5-0` and `bun-slim-v1.4.5-1`, and the Linux x64 job runs
- **THEN** that job downloads `bun-slim-linux-x64-v1.4.5-1.zip` and `SHA256SUMS` from `bun-slim-v1.4.5-1`, and compiles with the `bun-slim` executable in that zip

#### Scenario: No release for the pinned version

- **WHEN** `mise.toml` pins a Bun version for which `github.com/jubr/bun-slim` has no release and a Linux or macOS job runs
- **THEN** that job prints a warning, compiles with the default runtime, and succeeds

#### Scenario: Checksum mismatch

- **WHEN** the downloaded zip does not match its entry in `SHA256SUMS`
- **THEN** that job prints a warning, compiles with the default runtime, and succeeds

#### Scenario: Windows

- **WHEN** the Windows x64 or Windows arm64 job runs
- **THEN** it does not fetch a slim runtime, and `task package:cli` prints that Windows has no slim runtime

#### Scenario: Same assets

- **WHEN** every platform job succeeds
- **THEN** the release assets are the two `.vsix` files, six `variant` executables named `variant-<version>-<os>-<arch>[.exe]`, and `SHA256SUMS`

### Requirement: Release executables report their sizes

Each job of the release workflow that compiles a `variant` executable SHALL write a Markdown table for its platform to the job's step summary. The table SHALL give, in KB (1 KB = 1024 bytes), the size of the default runtime that ships with Bun (`bun-dist`), of the slim runtime and the percentage it is smaller, the code bundle the compile added (the executable minus the runtime inside it), `bun-dist` plus that bundle, the compiled `variant`, and the percentage it is smaller than that sum. A size that cannot be determined, and the slim columns of a Windows job, SHALL show a dash. The step SHALL NOT fail the job.

#### Scenario: Linux or macOS job

- **WHEN** a Linux or macOS job compiled with the slim runtime
- **THEN** its step summary has the table with every column filled

#### Scenario: Windows job

- **WHEN** a Windows job ran
- **THEN** its table shows dashes for the slim runtime and its saving, and `0.0%` for the saving of the executable

#### Scenario: Size source unavailable

- **WHEN** the size of `bun-dist` cannot be fetched
- **THEN** the step prints a warning, the table shows dashes for what depends on it, and the job succeeds

### Requirement: Release commits the slim and variant size tables

A run of the release workflow that creates a GitHub release SHALL, after the `variant` executables exist and before it creates the tag, rewrite the two size tables of `docs/development/bun-standalone-slim.md` and of `README.md`.

The runtime table SHALL be the markdown size table copied character for character from the release notes of `bun-slim-v<X.Y.Z>-<N>` on `jubr/bun-slim`, where `<X.Y.Z>` is the exact Bun version pinned in `mise.toml` and `<N>` is the highest build number of that version. Both files SHALL name that release and link to `https://github.com/jubr/bun-slim/releases/tag/bun-slim-v<X.Y.Z>-<N>`. The notes of `bun-slim-v1.4.5-3` hold this table, and a copy SHALL keep every character of it:

```markdown
| Target | Upstream Bun | `bun-alone` | vs. upstream | `bun-slim` | vs. upstream |
| --- | ---: | ---: | ---: | ---: | ---: |
| linux-x64 | 102.7 MiB | 75.1 MiB | -26.9% | 58.0 MiB | -43.6% |
| linux-arm64 | 102.7 MiB | 73.2 MiB | -28.7% | 55.6 MiB | -45.8% |
| darwin-x64 | 93.3 MiB | 65.0 MiB | -30.4% | 47.8 MiB | -48.7% |
| darwin-arm64 | 85.2 MiB | 55.7 MiB | -34.7% | 41.5 MiB | -51.3% |
```

The variant table SHALL use that same header row, alignment row, and target order. For a target whose compile embedded the slim runtime of that same release, the code bundle SHALL be the compiled `variant` byte size minus the slim runtime byte size from that release, and each size cell SHALL be that runtime's byte size plus the bundle. A mebibyte cell SHALL be the byte size divided by 1048576, one decimal, then ` MiB`. A percent cell SHALL be the signed change from the upstream `variant` size, one decimal, then `%`. When that release has no upstream size for the target, the upstream cell and both percent cells SHALL be `-`. When the compile did not embed that slim runtime, every size cell and percent cell of that target SHALL be `-`. Windows executables SHALL NOT add a row.

Each table SHALL sit between its own pair of markers, `<!-- bun-slim-sizes:start -->` / `<!-- bun-slim-sizes:end -->` and `<!-- variant-sizes:start -->` / `<!-- variant-sizes:end -->`, in both files. A missing marker pair, or release notes with no size table, SHALL stop the run before it creates the release.

When either file changed, the run SHALL commit only those two files, the subject SHALL contain `[skip ci]`, and the run SHALL push the commit to `main` and create the release tag on that commit. When neither file changed, the run SHALL create the release tag on the commit that started the run and SHALL NOT commit. A dry run SHALL NOT commit or push. A run that finds the version already released SHALL NOT commit or push. The per-platform kilobyte step summary SHALL still be written.

#### Scenario: Notes are copied character for character

- **WHEN** the selected release notes contain the `bun-slim-v1.4.5-3` size table
- **THEN** both markdown files contain that table with the same header, alignment row, and four target rows, and no cell rewritten

#### Scenario: Variant row adds the code bundle

- **WHEN** the linux-x64 compile embedded the selected slim runtime, the upstream runtime is 209715200 bytes, the alone runtime is 157286400 bytes, the slim runtime is 104857600 bytes, and the compiled `variant` is 115343360 bytes
- **THEN** the linux-x64 row of the variant table is `| linux-x64 | 210.0 MiB | 160.0 MiB | -23.8% | 110.0 MiB | -47.6% |`

#### Scenario: Missing upstream size

- **WHEN** the linux-x64 compile embedded the selected slim runtime, the release has no upstream size, the alone runtime is 157286400 bytes, the slim runtime is 104857600 bytes, and the compiled `variant` is 115343360 bytes
- **THEN** the linux-x64 row of the variant table is `| linux-x64 | - | 160.0 MiB | - | 110.0 MiB | - |`

#### Scenario: Compile did not embed the slim runtime

- **WHEN** the linux-x64 compile embedded the default Bun runtime
- **THEN** the linux-x64 row of the variant table is `| linux-x64 | - | - | - | - | - |`
- **AND** the runtime table is still the table from the release notes

#### Scenario: Publishing run commits and tags the tables

- **WHEN** the workflow publishes a version, the tables differ from the two files, and the markers are present
- **THEN** it commits only `docs/development/bun-standalone-slim.md` and `README.md`
- **AND** the commit subject contains `[skip ci]`
- **AND** the release tag points at that commit

#### Scenario: Tables already match

- **WHEN** the workflow publishes a version and both files already contain the tables it would write
- **THEN** it does not commit
- **AND** the release tag points at the commit that started the run

#### Scenario: Dry run

- **WHEN** a maintainer dispatches the release workflow as a dry run
- **THEN** it does not commit or push

#### Scenario: Already released

- **WHEN** the release workflow finds the version already released
- **THEN** it does not commit or push

#### Scenario: Notes have no size table

- **WHEN** the selected release notes contain no size table
- **THEN** the workflow does not create the release

#### Scenario: A marker pair is missing

- **WHEN** either markdown file lacks one of the two marker pairs
- **THEN** the workflow does not create the release

#### Scenario: The kilobyte step summary still runs

- **WHEN** a platform job compiled a `variant` executable
- **THEN** that job's step summary still receives the kilobyte size table

### Requirement: Docs deploy on release

The documentation workflow (`.github/workflows/docs.yml`) SHALL deploy the VitePress site to GitHub Pages only when started by `workflow_dispatch`. It SHALL NOT start on a push, on `workflow_run`, or on a release event. It SHALL accept an optional `ref` input and SHALL build that ref, or the dispatched ref when the input is empty. The release workflow SHALL dispatch it, passing the tag `v<version>` as `ref`, only after that run created the release. A dry run SHALL NOT dispatch it. A run that finds `v<version>` already released SHALL NOT dispatch it. A failed dispatch SHALL NOT fail the release workflow. The job that dispatches SHALL have `actions: write` and no other permission. The `pages` concurrency group, the `github-pages` environment, and the permissions of the docs workflow SHALL stay as before.

#### Scenario: New release

- **WHEN** the release workflow creates release `v1.2.3`
- **THEN** it dispatches the docs workflow with `ref` `v1.2.3`
- **AND** the docs workflow builds the site from tag `v1.2.3` and deploys it

#### Scenario: Already released version

- **WHEN** the release workflow finds `v<version>` already released
- **THEN** it does not dispatch the docs workflow

#### Scenario: Dry run

- **WHEN** a maintainer dispatches the release workflow as a dry run
- **THEN** it does not dispatch the docs workflow

#### Scenario: Release job fails

- **WHEN** the release workflow does not create the release
- **THEN** it does not dispatch the docs workflow

#### Scenario: Push to main without a release

- **WHEN** a push lands on `main`
- **THEN** the docs workflow does not start on that push

#### Scenario: Manual dispatch

- **WHEN** a maintainer dispatches the docs workflow without `ref`
- **THEN** it builds the docs from the dispatched ref and deploys them

#### Scenario: Dispatch fails

- **WHEN** the release workflow created the release and dispatching the docs workflow fails
- **THEN** the release workflow still succeeds, so the registry publication that follows it still runs
