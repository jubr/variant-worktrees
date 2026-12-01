# meta/local-checks Specification

## Purpose

How the repository's local checks run through `hk`: each package contributes its own lint, format and test steps, the
repository contributes the workspace-wide steps, and three `task` entry points select the scope. Contributors and CI see the same
step names.

## Requirements

### Requirement: Every package owns its lint and test steps

Every directory `packages/<name>` that has a `package.json` SHALL have a `packages/<name>/hk.pkl`, and the root
`hk.pkl` SHALL include every such directory under `subprojects`. The `hk check --all --plan` output SHALL contain one Biome
step per package, named with that package, and SHALL NOT contain a Biome step that spans several packages. Each
package's `hk.pkl` SHALL contribute that Biome step to the `check`, `fix` and `pre-commit` hooks, and a `test` step to the
`check` hook, from one shared definition, so changing a step once changes it for every package. A package's `test`
step SHALL run that package's own test script from the package directory.

#### Scenario: Plan lists a Biome step per package

- **WHEN** `hk check --all --plan` runs at the repository root
- **THEN** the plan selects a Biome step for each directory under `packages/`
- **AND** no selected Biome step is named without a package

#### Scenario: Plan lists a test step per package

- **WHEN** `hk check --all --profile ci --plan` runs at the repository root
- **THEN** the plan selects a `test` step for each directory under `packages/`, named with that package

#### Scenario: Package missing from the configuration

- **WHEN** `packages/<name>/package.json` exists and `packages/<name>/hk.pkl` is missing, or the root `subprojects` does not include it
- **THEN** the contract test for the local checks fails and names `packages/<name>`

#### Scenario: Package lints only its own files

- **WHEN** a staged file is `packages/variant-api/src/index.ts`
- **THEN** `hk run pre-commit --plan` selects the Biome step of `variant-api`
- **AND** selects no Biome step of another package

### Requirement: Profiles select the heavy checks

The package `test` steps, the workspace `build`, the root script tests and `commitlint` SHALL run in the `ci` profile
only, and `docs:build` SHALL run in the `full` profile only. The default `check` plan and the `pre-commit` plan SHALL
contain none of them. The package `test` steps SHALL depend on the workspace `build` step, and SHALL NOT depend on
each other, so that they start when the build has finished and run concurrently. The `pre-commit` and `fix`
hooks SHALL run only the per-package Biome steps. The `commit-msg` hook SHALL run commitlint on the message file.

#### Scenario: Default check is quick

- **WHEN** `hk check --all --plan` runs without a profile
- **THEN** the plan selects the per-package Biome steps
- **AND** does not select a `test` step, `build`, `commitlint` or `docs:build`

#### Scenario: CI profile

- **WHEN** `hk check --all --profile ci --plan` runs
- **THEN** the plan also selects the package `test` steps, `build`, the root script tests and `commitlint`
- **AND** does not select `docs:build`

#### Scenario: Tests wait for the build, not for each other

- **WHEN** `hk check --all --profile ci` runs
- **THEN** no package `test` step starts before `build` has finished
- **AND** the package `test` steps run at the same time

#### Scenario: Full profile

- **WHEN** `hk check --all --profile ci --profile full --plan` runs
- **THEN** the plan also selects `docs:build`

#### Scenario: Pre-commit

- **WHEN** `hk run pre-commit --plan` runs
- **THEN** the plan selects only Biome steps

### Requirement: Workflow lint is an hk step

The root `hk.pkl` SHALL contain a `lint:workflows` step (lint of the GitHub Actions workflows) in the `ci` profile. The CI workflow for feature branches SHALL run it only through `task check:full`. Packaging the extensions into `out/*.vsix` SHALL NOT be an hk step: the workflow runs `task package:vsix` as its own step after `task check:full`, then attaches the files to the run.

#### Scenario: Plans

- **WHEN** `hk check --all --profile ci --plan` runs
- **THEN** the plan selects `lint:workflows`
- **AND** no profile selects a `package:vsix` step

#### Scenario: Default check

- **WHEN** `hk check --all --plan` runs without a profile
- **THEN** the plan does not select `lint:workflows`

#### Scenario: Writers run after the tests

- **WHEN** `hk check --all --profile ci --profile full --plan` runs
- **THEN** `test:scripts` depends on `build` and on every package's test step
- **AND** `docs:build` depends on `build`, `test:scripts` and every package's test step
- **AND** no step that rewrites a `dist/` or `out/` that package tests read runs beside them

#### Scenario: Workflow

- **WHEN** the feature-branch CI workflow runs
- **THEN** it does not call `task lint:workflows` itself
- **AND** it calls `task package:vsix` after `task check:full`
- **AND** the run has the `vsix` artifact

### Requirement: Task entry points for the checks

`Taskfile.yaml` SHALL offer `check:changed` (`hk check` on git-changed files, no install), `check:all` (`hk check --all
--profile ci`, no install) and `check:full` (workspace install, then `hk check --all --profile ci --profile full`). Each
SHALL have a description that names what it runs. `CONTRIBUTING.md` SHALL list the three tasks with those meanings, and
`AGENTS.md` SHALL name them in its hk guidance.

#### Scenario: Tasks listed

- **WHEN** `task --list` runs
- **THEN** `check:changed`, `check:all` and `check:full` appear with descriptions

#### Scenario: Install only in the full task

- **WHEN** `task check:all` runs
- **THEN** it does not run `bun install`
- **AND** `task check:full` runs the install first

### Requirement: A test run leaves no process behind

A package test that starts a process SHALL stop it, and every process that process started, when the test ends, whether the test passed, failed or timed out. After `task test`, no process whose working directory is a temporary directory of a test SHALL remain. A test that waits for a condition SHALL give up before the test timeout, so that one slow condition fails that test and does not time out the tests after it.

#### Scenario: Passing test that leaves a watch running on purpose

- **WHEN** a test starts a detached watch with two processes and ends
- **THEN** both processes and their process groups are gone when the test ends

#### Scenario: Timed-out test

- **WHEN** a test times out while its watch processes run
- **THEN** those processes are stopped before the next test starts

#### Scenario: Slow wait

- **WHEN** a test waits for a condition that does not hold in time
- **THEN** it fails naming that condition before its test timeout

### Requirement: Slow package tests run as their own step

A package MAY split its slowest test files into a second `hk` step, `packages/<name>:test-slow`, so that the two steps of the package run concurrently and the `ci` profile finishes sooner. The `test` step SHALL run every test file that is not listed as slow, the `test-slow` step SHALL run exactly the listed files, and the `test:slow` script of the package SHALL be the list. Every listed file SHALL exist, and no test file SHALL run in both steps or in neither. The `ci` plan SHALL include a `test-slow` step for exactly the packages that have a `test:slow` script, and the default plan none. The steps that wait for the package tests (`test:scripts`, `docs:build`) SHALL wait for the `test-slow` steps too. `task test` SHALL run both.

#### Scenario: Plan lists both steps

- **WHEN** the `ci` plan is inspected and `variant-api` and `variant-cli` have a `test:slow` script
- **THEN** it lists `packages/variant-api:test`, `packages/variant-api:test-slow`, `packages/variant-cli:test` and `packages/variant-cli:test-slow`
- **AND** no other package has a `test-slow` step

#### Scenario: Every file runs once

- **WHEN** the `test` script ignores the files that `test:slow` runs
- **THEN** each test file of the package matches exactly one of the two scripts

#### Scenario: Stale list

- **WHEN** a file named by `test:slow` does not exist
- **THEN** the script tests fail naming that file

### Requirement: Mise minimum version

The repository's `mise.toml` SHALL set `min_version` to a Mise release that supports every tool backend it uses. Because it installs `variant` through the `packslip:` backend, `min_version` SHALL be no lower than `2026.9.2`, the first release with that backend. A Mise older than `min_version` SHALL stop with Mise's own minimum-version error before it installs any tool.

#### Scenario: Backend release is the floor

- **WHEN** `mise.toml` lists a tool with the `packslip:` prefix
- **THEN** its top-level `min_version` is `2026.9.2` or higher

#### Scenario: Older Mise stops early

- **WHEN** a Mise older than `min_version` runs `mise install` in the repository
- **THEN** it fails with an error that names the required version
- **AND** it installs no tool

### Requirement: Database smoke tests run on request

A package MAY hold database smoke tests: test files named `*.db.spec.ts` that start a throwaway database server in a container (for SQLite, a file in a temporary directory) and exercise the real database adapters against it. They are a third class of package tests, next to the fast and the slow ones. The `test` and `test:slow` scripts of a package SHALL NOT run them, and neither SHALL `task check:all`, `task check:full`, any `hk` profile or any GitHub Actions workflow. The package script `test:db` SHALL run exactly those files, the root script `test:db` and the task `test:db` SHALL run that script of every package that has it, and `CONTRIBUTING.md` SHALL describe it. Each file SHALL stop the containers it started when it ends, whether its tests passed, failed or were killed. Without a reachable container engine the run SHALL fail naming the missing engine, and SHALL NOT report success. The test files SHALL cover PostgreSQL, MariaDB (served by the `mysql` adapter type) and SQLite: a variant database is created, listed and destroyed, and on the servers a database that only looks like a variant's (an underscore in the name read as a wildcard) is not listed. For SQLite the created database is a file that the driver of the running runtime opens, and destroying it removes the file. The test files SHALL also cover `db.multi` for all three types, through the library client: PostgreSQL gets one schema per tenant and drops them again, MariaDB and SQLite refuse it naming their type.

#### Scenario: Fast run leaves them out

- **WHEN** `task test` or `task check:all` runs
- **THEN** no `*.db.spec.ts` file runs
- **AND** no container is started

#### Scenario: Requested run

- **WHEN** `bun run test:db` runs at the workspace root with a container engine available
- **THEN** every `*.db.spec.ts` file runs against a server it started
- **AND** no container of that run is left afterwards

#### Scenario: Variant database round trip

- **WHEN** the adapter of a PostgreSQL or MariaDB server creates the variant `demo-a`
- **THEN** the server holds the schema or database of that variant
- **AND** the adapter lists `v_demo_a` and no other variant
- **AND** after `destroy` the listing no longer holds it

#### Scenario: Wildcard characters are literal

- **WHEN** the server also holds a database that matches the listing pattern only if `_` were a wildcard
- **THEN** the adapter does not list it

#### Scenario: SQLite file round trip

- **WHEN** the SQLite adapter creates the variant `demo-a` below a temporary directory
- **THEN** the file it returns exists and the driver of the running runtime opens it and answers a query
- **AND** the adapter lists `demo-a`, and after `destroy` the file and the listing entry are gone

#### Scenario: Multi-schema on PostgreSQL

- **WHEN** a project on a PostgreSQL server sets `db.multi.tenants` to `east,west` and the client provisions `demo`
- **THEN** the server holds the schemas `v_demo-east` and `v_demo-west`
- **AND** a schema of an earlier tenant list under the same prefix is dropped by `deprovision` with them, and a schema outside the prefix stays

#### Scenario: Multi-schema is refused elsewhere

- **WHEN** a project sets `db.multi` and its `db.type` is `mysql` (a MariaDB server answers) or `sqlite`
- **THEN** creating the client fails with an error that names the type and says `db.multi` needs PostgreSQL

#### Scenario: No container engine

- **WHEN** `bun run test:db` runs and no container engine answers
- **THEN** the run fails with a message that names the engine and how to select it
- **AND** it does not skip the tests

#### Scenario: Not in the workflows

- **WHEN** the workflows under `.github/workflows/` are searched for `test:db`
- **THEN** none names it
