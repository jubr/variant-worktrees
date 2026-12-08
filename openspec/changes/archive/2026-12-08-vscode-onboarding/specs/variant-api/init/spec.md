## MODIFIED Requirements

### Requirement: Script watches

`variant init` SHALL write a watch for each directory below the project (and the project directory itself) that has a
`package.json` with a watch-like script and that is not already a Vite or NestJS watch. The watch SHALL have no `kind`
and SHALL have `watch` set to the run command of the package manager followed by the first watch-like script of the
`package.json`, in file order: a script whose name is, or has as a segment separated by `:`, `-`, `_` or `.`, the word
`watch`. A script whose name matches `test` and then later `watch` (`test:watch`, `test-watch`, `test.watch`) SHALL NOT
count. The package manager SHALL be `bun` with a `bun.lock` or `bun.lockb`, `pnpm` with a `pnpm-lock.yaml`, `yarn`
with a `yarn.lock` (in the directory or the project directory), else `npm`. The key SHALL follow the key rule of the
autodetected watches, with `app` for the project directory, which then also gets `dir: .`.

#### Scenario: Plain npm script

- **WHEN** `api/package.json` has the scripts `build` and `watch` and no lockfile exists
- **THEN** the file has the watch `api` with `watch: npm run watch` and no `kind`

#### Scenario: First watch-like script

- **WHEN** the scripts are `build`, `build:watch` and `watch`
- **THEN** the watch runs `npm run build:watch`

#### Scenario: Test watch script

- **WHEN** the scripts are `test:watch` and then `watch`
- **THEN** the watch runs `npm run watch`

#### Scenario: Only a test watch script

- **WHEN** the only watch-like script is `test:watch`
- **THEN** no script watch is written for that package

#### Scenario: Package manager from lockfile

- **WHEN** the directory has a `bun.lock` and a `watch` script
- **THEN** the watch is `bun run watch`

#### Scenario: Already a Vite watch

- **WHEN** a directory is detected as a Vite app and its `package.json` also has a `watch` script
- **THEN** the file has one watch for it, the Vite one

#### Scenario: Project directory

- **WHEN** the project directory's own `package.json` has a `watch` script and nothing else is detected
- **THEN** the file has the watch `app` with `dir: .` and `watch: npm run watch`
