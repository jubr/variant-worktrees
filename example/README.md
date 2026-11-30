# Example project

A Vite app (`fe`) and a NestJS app (`be`) on SQLite, configured for `variant-worktrees` in `variants.yaml`.
The test suites of `variant-config` and `variant-api` use this directory as their fixture.

```bash
cd example
mise install          # bun and the `variant` CLI (see mise.toml)
bun install
variant config        # the resolved configuration
variant create demo   # a SQLite database for the variant `demo`
SQLITE_DATABASE=./be/example.sqlite bun scripts/seed.mjs
```

The example works in place: the commands, the steps and the `dir` of every watch start in the directory of
`variants.yaml` (`example/`), also when it is a subdirectory of a larger git checkout, and also in a worktree of a variant.

```bash
variant watch demo --detach   # fe and be as host processes (bun run app:watch, bun run server:watch)
variant down demo             # stop them
variant up demo               # fe and be as containers (needs docker or podman; be/Dockerfile, fe/Dockerfile)
variant implode demo          # remove the variant, its database and its worktree
```

**`example/` is not a git checkout of its own.** Inside the `variant-worktrees` repository its parent is the checkout, so
`variant create` and `variant watch` run here make worktrees of that whole parent checkout (with `example/` inside each), not of
`example/` alone. To try the example as a standalone project, move it into a clean git repository, or run `git init .` in it
and make a first commit, before you run `variant`.

- Every watch has an `install` (`bun install --frozen-lockfile`): provisioning runs it in `be/` and in `fe/` when that directory
  has no `node_modules`, so a fresh worktree has its dependencies.
- The dev servers keep the console across rebuilds (`clearScreen: false` in `fe/vite.config.ts`, `--no-clear-screen` in
  `be`'s `server:watch`, `preserveWatchOutput` in `be/tsconfig.json`), so the output of both stays readable in one terminal.
- `fe` proxies `/api` to `be` (`VARIANT_API_PORT`, default 3000) and listens on `PORT` (default 5173).
- `be` reads `PORT` and `SQLITE_DATABASE` from its environment, falling back to `be/.env`; `be/.env.example`
  is the template that `env.sourceFile: .env` in `variants.yaml` copies for a variant.
- `be` records what happens to it in `SQLITE_DATABASE`: it creates the table `events` (`id`, `at`, `kind`, `detail`) when it
  is absent, inserts a `startup` row once it listens and one `request` row (`GET /api 200`) for every request it answers,
  whatever the path, and prints `sqlite: opened <path>` when it opens the file, so the watch log names it. No seed is needed for that; the seed only fills `notes`. Read it with
  `sqlite3 "$SQLITE_DATABASE" 'SELECT * FROM events'`.
- `variants.yaml` also shows `storage`, a `steps` entry, `implode.preRm` and `discard`, `ready`, `env` and `container`.
- A container is just a `dockerfile` (and an `internalPort` when it is not 80). `fe/Dockerfile` builds the app, serves it
  with `nginx:alpine` and proxies `/api/` to `v-be-<slug>:3000` through `fe/nginx.conf.template` (nginx renders `${VARIANT_SLUG}` at start).
  `be` is listed first because that nginx resolves the `be` container by name when it starts.
- A container receives only the `VARIANT_*` and database variables, not `env.overrides`. `watch` uses the seeded host
  SQLite file; `up` runs `be` with a fresh database inside its image (`/data/variant.sqlite`).
- A container engine in a VM (colima, podman machine) can only mount directories it shares, usually below `$HOME`.
- `url` on `fe` is the URL of the app: `http://<slug>.<abbr>.localhost:<port>` (`variant.abbr` is `vw` here).
