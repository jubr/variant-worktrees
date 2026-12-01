## 1. The third test class

- [x] 1.1 Red then green in `scripts/test-split.spec.ts`: a `*.db.spec.ts` file belongs to neither the fast nor the slow script, `variant-api`'s `test` script ignores `**/*.db.spec.ts`, its `test:db` script runs only those files, and the root `package.json` and `Taskfile.yaml` have `test:db`. Add the scripts and the Taskfile entry. Verify `bun test scripts` passes.
- [x] 1.2 Red then green in `packages/variant-api/src/test/db-smoke-engine.spec.ts`: the engine helper keeps an existing `DOCKER_HOST`, reads the endpoint of the Docker context when it is unset (with a stubbed `docker` on `PATH`, as `engine-stub.ts` does), sets the socket override for a non-default endpoint, and throws a message naming the engine when `docker` answers nothing. Implement `src/test/db-smoke.ts` (engine selection, image variables). Verify the spec passes.
- [x] 1.3 Task-group commit (`test: ...`) with the code and tests of 1.1 and 1.2.

## 2. PostgreSQL and MariaDB smoke tests

- [x] 2.1 Add `testcontainers`, `@testcontainers/postgresql` and `@testcontainers/mariadb` as dev dependencies of `variant-api` (`bun.lock` updated). Red then green in `packages/variant-api/src/db/postgres.db.spec.ts`: against `postgres:17-alpine` the adapter is reachable, `create("demo-a")` returns `v_demo_a` and the schema is listed, `matchingSchemas`, `createSchema` and `dropSchema` round-trip, a second `create` does not fail, `destroy` removes the schema, and a schema `vXdecoy` is not listed. Verify with `bun run test:db`.
- [x] 2.2 Red then green in `packages/variant-api/src/db/mysql.db.spec.ts`: against `mariadb:11` with `database: proj__${schema}` the adapter is reachable, `create("demo-a")` returns `proj__v_demo_a`, `list` returns `v_demo_a`, `destroy` drops the database, and a decoy database `projXXv_decoy` is not listed. Verify with `bun run test:db`.
- [x] 2.3 Verify `task test` and `task check:all` run no `*.db.spec.ts` and start no container, and `rg test:db .github` finds nothing.
- [x] 2.4 Task-group commit (`test(variant-api): ...`) with the code and tests of 2.1 to 2.3.

## 3. Documentation and gates

- [x] 3.1 `CONTRIBUTING.md`: the third test class (`*.db.spec.ts`, `bun run test:db` / `task test:db`, not in CI, needs a container engine, the image variables, run it when `src/db/` changes). Verify the text and `task check:all` pass.
- [x] 3.2 `openspec validate --all --strict --no-interactive` passes and `task check:full` passes.
- [x] 3.3 Task-group commit (`docs: ...`) with 3.1.

## 4. The sentence rule covers CONTRIBUTING.md and AGENTS.md

- [x] 4.1 Red then green in `scripts/docs-sentences.spec.ts`: `docsMarkdown()` lists the tracked `docs/**/*.md` plus `CONTRIBUTING.md` and `AGENTS.md`, and the repository test applies the rule to every listed file. Extend `docsMarkdown` in `scripts/docs-sentences.ts` and name the files in the `docs:sentences` description of `Taskfile.yaml`. Verify the focused spec fails for the two files, then run `task docs:sentences` and review the diff (lists, tables, fences and headings unchanged, no sentence split inside code or a link). Verify `bun test scripts` passes.
- [x] 4.2 Task-group commit (`docs: ...`) with the script, spec, Taskfile and the rewritten `CONTRIBUTING.md` and `AGENTS.md` of 4.1. Verify `task check:full` and `openspec validate --all --strict --no-interactive` pass.

## 5. SQLite and db.multi smoke tests

- [x] 5.1 Red then green in `packages/variant-api/src/db/sqlite.db.spec.ts`: under a temporary directory `create("demo-a")` returns a file that exists and that the runtime's driver opens and queries, `list` holds `demo-a`, `destroy` removes the file (a second `destroy` returns `false`), and an absolute `db.database` without `${slug}` gives `demo-a` its sibling file. Verify with `bun run test:db`.
- [x] 5.2 Red then green in `packages/variant-api/src/db/postgres.db.spec.ts` with the helper `withSmokeClient` (`src/test/db-smoke.ts`): a client for `db.multi.tenants: east,west` provisions `demo` into the schemas `v_demo-east` and `v_demo-west`, a second provision changes nothing, `deprovision` drops them and a leftover `v_demo-old` of an earlier tenant list, and a schema `v_other-east` stays. Verify with `bun run test:db`.
- [x] 5.3 Red then green: `db.multi` is refused naming the type, in `mysql.db.spec.ts` (server reachable) and `sqlite.db.spec.ts`. Verify with `bun run test:db`; `task test` and `task check:all` still run no `*.db.spec.ts`.
- [x] 5.4 `CONTRIBUTING.md` names the SQLite and `db.multi` coverage (sentence rule applies). Verify `task check:full` and `openspec validate --all --strict --no-interactive` pass.
- [x] 5.5 Task-group commit (`test(variant-api): ...`) with the code, tests and docs of 5.1 to 5.4.

## 6. Rebase before the push

- [x] 6.1 Late task, before `vw-spec-pipeline` pushes: once `feat/db-config-and-docs` is merged, `git fetch origin`, working tree clean, `git rebase --onto origin/main feat/db-config-and-docs` (the `--onto` form also works after a squash merge of the base), resolve conflicts, then `task format:write` and `task check:full` again. Push only after it is green, with `--force-with-lease`. Show `git log --oneline origin/main..HEAD` in chat: only this change's commits remain.
