## MODIFIED Requirements

### Requirement: Example project

The repository SHALL ship a runnable example project in `example/`, outside the workspace packages: a Vite app `fe`, a NestJS app `be` that uses SQLite and ships `be/.env.example`, a seed script, a `variants.yaml` that lists both as watches (`url` on `fe`, `env.sourceFile` on `be`) with a seed command and SQLite settings, a `be/Dockerfile`, a multi-stage `fe/Dockerfile` that builds the app and serves it from `nginx:alpine` with `/api/` proxied to the `be` container, and a `mise.toml` that declares the tools needed (`bun`) and names the `variant` CLI as `packslip:jubr/variant-worktrees`, either as an active tool or in a commented-out line, because inside this repository the CLI comes from the workspace. That `mise.toml` SHALL carry a `min_version` that has the `packslip:` backend, and SHALL pin `bun` to exactly the version that the `mise.toml` of the repository root pins. Each watch of its `variants.yaml` SHALL have an `install` command that runs `bun install`, so provisioning installs dependencies in the directory of every watch. Its dev servers SHALL keep the console across rebuilds, so the output of several watches stays readable in one terminal: the Vite configuration sets `clearScreen: false`, the `be` watch command passes `--no-clear-screen` to `bun --watch`, and the `be` `tsconfig.json` sets `preserveWatchOutput`. The README of the example SHALL say that `example/` is not a git checkout of its own when it lies inside a larger checkout, so `variant` run there makes worktrees of the whole parent checkout, and that a standalone try-out needs the example moved into a clean git repository or `git init .` in it. The test suites SHALL use this project as their fixture: the configuration of `variant-config` SHALL be loaded from it, its autodetected watches SHALL equal its explicit ones, and its seed script SHALL run against a variant database created by `variant-api`.

#### Scenario: Example configuration loads

- **WHEN** the configuration is loaded from `example/`
- **THEN** it validates and lists watches `fe` (Vite, `url`) and `be` (NestJS, `env.sourceFile`)

#### Scenario: Container files present

- **WHEN** the configuration of `example/` is loaded
- **THEN** every `container.dockerfile` of its watches names an existing file, and the `fe` Dockerfile has a `FROM nginx:alpine` stage

#### Scenario: Autodetection agrees

- **WHEN** watches are autodetected in `example/`
- **THEN** their kinds and directories equal those of the explicit watches

#### Scenario: Seed runs on a variant database

- **WHEN** `variant-api` creates variant `demo` from a copy of the example and the seed script runs with the variant's database in `SQLITE_DATABASE`
- **THEN** the database holds the seeded rows

#### Scenario: Dev servers keep the console

- **WHEN** the example's Vite configuration, `be` watch script and `be` `tsconfig.json` are read
- **THEN** `clearScreen` is `false`, the script passes `--no-clear-screen` and `preserveWatchOutput` is `true`

#### Scenario: Tools in mise.toml

- **WHEN** `example/mise.toml` is read
- **THEN** its other active tools are exactly `bun`, and `packslip:jubr/variant-worktrees` appears as an active tool or in a commented-out line
- **AND** its `min_version` is at least the first Mise release with the `packslip:` backend

#### Scenario: Bun pin follows the repository

- **WHEN** `example/mise.toml` and the `mise.toml` of the repository root are read
- **THEN** both pin `bun` to the same exact version

#### Scenario: Each watch installs

- **WHEN** the configuration is loaded from `example/`
- **THEN** the `install` of the `be` watch and of the `fe` watch each runs `bun install`
- **AND** a provision of a worktree without `node_modules` in a watch directory runs that watch's `install` in that directory

#### Scenario: README names the git checkout limit

- **WHEN** `example/README.md` is read
- **THEN** it says that `example/` is not a git checkout of its own inside this repository, that worktrees are made of the parent checkout, and that a standalone try-out needs a clean git repository or `git init .`
