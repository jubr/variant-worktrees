## Why

The PostgreSQL and MySQL adapters are only tested with their SQL text and with failure paths against nothing (`postgres.spec.ts`, `mysql-names.spec.ts`, `contact.spec.ts`). Nothing proves that `CREATE SCHEMA IF NOT EXISTS`, `CREATE DATABASE`, the `LIKE ... ESCAPE` listing and the `${schema}` database template work against a real server: a typo in quoting, or a server that reads `_` as a wildcard, passes every test and fails for the first user. CI must stay fast and without a container engine, so these checks cannot join `bun run test`.

## What Changes

- A third class of tests, **database smoke tests**, next to the fast and the slow package tests: files named `*.db.spec.ts`, co-located with the adapter they cover, that start a throwaway PostgreSQL and MariaDB server in a container (MariaDB is served by the `mysql` adapter type) and drive the real adapters through `create`, `list`, schema operations and `destroy`.
- A third file covers SQLite (`sqlite.db.spec.ts`): a real file, opened by the driver of the running runtime, so it needs no container. `db.multi` is covered for all three types through the library client: PostgreSQL provisions and drops one schema per tenant, MariaDB and SQLite refuse it.
- They run only on request: `bun run test:db` at the workspace root (and `task test:db`). `bun run test`, `task check:all`, `task check:full` and the CI workflows never run them.
- Each file starts one container and stops it when the file ends, also after a failure or a kill. Images are small: `postgres:17-alpine` and `mariadb:11` (MariaDB boots in about 5 s and has no alpine image of its own), both replaceable by an environment variable.
- The container engine is found through the Docker context when `DOCKER_HOST` is not set, so a Colima or Podman setup needs no extra configuration. Without an engine the run fails and names what is missing; it does not skip silently.
- A last task rebases the branch on a clean `main` before the pull request is pushed: this branch is stacked on `feat/db-config-and-docs`, whose pull request lands first.
- The one-sentence-per-line rule of the docs prose also covers `CONTRIBUTING.md` and `AGENTS.md`: the test checks them and `task docs:sentences` rewrites them. Their prose is rewritten once.
- Non-goals: running the watches or the CLI against the containers, a CI job for `test:db`, a mock of the wire protocol.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `meta/local-checks`: new requirement "Database smoke tests run on request".
- `docs/site`: "Sentences are on separate lines" names `CONTRIBUTING.md` and `AGENTS.md` besides `docs/`.

## Impact

- `packages/variant-api`: new `src/db/postgres.db.spec.ts`, `src/db/mysql.db.spec.ts`, `src/db/sqlite.db.spec.ts`, a helper `src/test/db-smoke.ts`, `package.json` (`test:db`, the `test` script ignores `*.db.spec.ts`, dev dependencies `testcontainers`, `@testcontainers/postgresql`, `@testcontainers/mariadb`), `bun.lock`.
- Root `package.json` (`test:db`), `Taskfile.yaml` (`test:db`), `scripts/test-split.spec.ts` (a `*.db.spec.ts` file belongs to neither the fast nor the slow script), `scripts/docs-sentences.ts` and its spec, `CONTRIBUTING.md` and `AGENTS.md` (prose rewritten once), `Taskfile.yaml` (`docs:sentences` description).
- No product behavior, no CHANGELOG entry: developer tooling only.
