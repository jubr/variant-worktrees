## Context

- `variant-api/src/db/postgres.ts` and `mysql.ts` implement `DatabaseAdapter` with Drizzle over `postgres` and `mysql2`. Their tests cover SQL text (`createSchemaSql`, `matchingSchemasSql`, `mysql-names.spec.ts`) and the failure path with no server (`contact.spec.ts`). No test talks to a server.
- Package tests run through `bun test`, which collects every `*.spec.ts`. The `test` script of `variant-api` already subtracts the slow files with `--path-ignore-patterns`; `scripts/test-split.spec.ts` guards that every spec runs in exactly one of the two scripts.
- CI (`ci-branch.yaml`) runs `task check:full` only, on a runner with Docker, but the contract is that it needs none.
- Spike (this machine, Bun 1.4.5, Colima): `testcontainers` starts `postgres:17-alpine` in 1.2 s with a cached image, `mariadb:11` in 5 s, `mysql:8.4` in about 10 s after the pull (48 s with it). It fails without `DOCKER_HOST` (the Docker context is not read) and, under Colima, the reaper mount fails unless `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock` is set.

## Goals / Non-Goals

**Goals:**
- Real-server proof of create, list, schema operations and destroy for PostgreSQL and MariaDB (the `mysql` adapter type), in seconds.
- Zero effect on `task test`, `check:all`, `check:full` and the workflows.
- Containers never outlive the run.

**Non-Goals:**
- CLI or watch runs against containers, a CI job, a wire-protocol mock.

## Decisions

1. **`testcontainers` with the PostgreSQL and MariaDB modules, as dev dependencies of `variant-api`.** It owns pull, port mapping, readiness and cleanup (the reaper removes containers of a killed run). Alternatives: a small `docker run` helper (no dependency, but pull, readiness and orphan cleanup are ours; kept as the fallback if a Bun upgrade breaks the library); a socket mock such as wirepig (proves the bytes the adapter sends, not what a server does with them, and needs hand-written handshake frames). Rejected as the main way because the point is the server's behavior.
2. **Naming and wiring: `*.db.spec.ts`, `test:db`.** Files sit beside the adapter (`src/db/postgres.db.spec.ts`), keeping the co-location rule. `test` gets `--path-ignore-patterns '**/*.db.spec.ts'` (one more pattern next to the slow files); `test:slow` lists files, so it is unaffected. `test:db` is `bun test --timeout 180000 .db.spec.ts` (a path filter on the suffix). The root script `test:db` is `bun run --filter '*' test:db` (packages without the script are skipped); `Taskfile.yaml` gets `test:db` calling it. No `hk` step, no profile, no workflow: absence is the mechanism.
3. **`scripts/test-split.spec.ts` learns the class.** Its "every file runs once" check filters `*.db.spec.ts` out of the files it expects in `test` or `test:slow`, and a new check asserts that `test` ignores the `*.db.spec.ts` pattern and that `test:db` runs only those files.
4. **One container per file, started in `beforeAll`, stopped in `afterAll`.** The helper `src/test/db-smoke.ts` holds the shared part: image from `VARIANT_DB_TEST_POSTGRES_IMAGE` / `VARIANT_DB_TEST_MARIADB_IMAGE` (defaults `postgres:17-alpine`, `mariadb:11`), the engine selection of decision 5, and a clear error. Specs use a `${schema}` template (`proj__${schema}`) next to a decoy database, so the underscore escaping and the template are both covered.
5. **Engine selection reads the Docker context.** When `DOCKER_HOST` is unset, the helper runs `docker context inspect` and sets `DOCKER_HOST` from its endpoint; for a non-default socket it sets `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock` (the path inside the VM). Existing values of either variable win. When `docker` answers nothing, the helper throws "no container engine: start Docker/Colima/Podman or set DOCKER_HOST". The test then fails: a smoke test that skips itself proves nothing.
6. **The MySQL-family server is MariaDB (`mariadb:11`), as asked.** It boots in 5 s against about 10 s for MySQL 8.4, and the `mysql` adapter type already covers MariaDB (`mysql://` in the record). Neither project has an alpine image. `VARIANT_DB_TEST_MARIADB_IMAGE=mysql:8.4` runs the same file against real MySQL, which is the check before a release that touches `db/mysql.ts`.
7. **Last task: rebase on a clean `main`.** This branch starts at `feat/db-config-and-docs`, whose pull request lands in `main` first. Before the push for the pull request: `git fetch origin`, a clean tree, `git rebase --onto origin/main <old base>` (the `--onto` form survives a squash merge of the base), resolve, `task check:full`, then push with `--force-with-lease`.

8. **The sentence rule also covers `CONTRIBUTING.md` and `AGENTS.md`.** `scripts/docs-sentences.ts` lists the files through one function (`docsMarkdown`, tracked `docs/**/*.md`); it gains the two root files, so the rewrite script and the repository test use the same list. The rule itself does not change. Both files are rewritten once with `task docs:sentences`, and the diff is reviewed: the rule leaves lists, tables, fences and headings alone. Alternative: a second list only in the test. Rejected: the script and the test would disagree. `README.md` stays out (it has its own link rule and badges).

9. **SQLite gets a smoke file without a container, and `db.multi` is tested per type through the client.** SQLite is a file: `sqlite.db.spec.ts` creates the variants below a temporary directory and opens each file with the driver of the running runtime (`bun:sqlite` under `bun test`), which the unit spec of the adapter does not do. It sits in the third class for symmetry and because it exercises the real driver, even though it needs no engine. `db.multi` is a configuration of the client, not of an adapter: PostgreSQL provisions and deprovisions one schema per tenant (`createVariantClient` with `worktree: false` and a `variants.yaml` pointing at the container), so the real `LIKE` of `deprovision` finds the schemas of an earlier tenant list; MariaDB and SQLite are refused at client creation (`db.multi needs PostgreSQL, not <type>`). The refusal tests live in the MariaDB and SQLite files, with the server reachable in the MariaDB one, to show the refusal is the type and not the connection. A shared helper `withSmokeClient` in `src/test/db-smoke.ts` writes the temporary project.

## Risks / Trade-offs

- [A new dev dependency tree (`dockerode`, `ssh2`) in `variant-api`] -> dev only, not in `files` or `dependencies`; the bundle `--external` list is untouched.
- [`testcontainers` and Bun drift] -> the spike passes on Bun 1.4.5; the helper is the only importer, so replacing it with `docker run` touches one file.
- [First run pulls the MariaDB image, ~100 MB] -> documented in CONTRIBUTING; the image variable gives a smaller choice.
- [The tests are never in CI and can rot] -> they run in the wrapup of any change that touches `src/db/`; CONTRIBUTING says so.

## Migration Plan

None. Nothing existing changes behavior.

## Open Questions

- Should `variant-config` tests that read real `mise.local.toml` files also get a `*.db.spec.ts` class later? Not now.
