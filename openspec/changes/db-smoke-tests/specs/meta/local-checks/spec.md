## ADDED Requirements

### Requirement: Database smoke tests run on request

A package MAY hold database smoke tests: test files named `*.db.spec.ts` that start a throwaway database server in a container and exercise the real database adapters against it. They are a third class of package tests, next to the fast and the slow ones. The `test` and `test:slow` scripts of a package SHALL NOT run them, and neither SHALL `task check:all`, `task check:full`, any `hk` profile or any GitHub Actions workflow. The package script `test:db` SHALL run exactly those files, the root script `test:db` and the task `test:db` SHALL run that script of every package that has it, and `CONTRIBUTING.md` SHALL describe it. Each file SHALL stop the containers it started when it ends, whether its tests passed, failed or were killed. Without a reachable container engine the run SHALL fail naming the missing engine, and SHALL NOT report success. The test files SHALL cover PostgreSQL and MariaDB (served by the `mysql` adapter type): a variant database is created, listed and destroyed, and a database that only looks like a variant's (an underscore in the name read as a wildcard) is not listed.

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

#### Scenario: No container engine

- **WHEN** `bun run test:db` runs and no container engine answers
- **THEN** the run fails with a message that names the engine and how to select it
- **AND** it does not skip the tests

#### Scenario: Not in the workflows

- **WHEN** the workflows under `.github/workflows/` are searched for `test:db`
- **THEN** none names it
