## ADDED Requirements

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
