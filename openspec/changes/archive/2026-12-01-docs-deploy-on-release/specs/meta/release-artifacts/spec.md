## ADDED Requirements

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
