## ADDED Requirements

### Requirement: Bun standalone slim size tables

The Bun standalone slim page (`docs/development/bun-standalone-slim.md`, published as `development/bun-standalone-slim.html`) SHALL show two size tables for one `jubr/bun-slim` release.

The page SHALL name that release as `bun-slim-v<X.Y.Z>-<N>` and SHALL link to `https://github.com/jubr/bun-slim/releases/tag/bun-slim-v<X.Y.Z>-<N>`. `<X.Y.Z>` SHALL be the exact Bun version pinned in `mise.toml`. `<N>` SHALL be the highest build number of that version on `jubr/bun-slim`.

The first table SHALL be the markdown size table in that release's notes, character for character: the same header row, the same alignment row, and the same target rows, with no added column and no reformatted cell.

The second table SHALL use that same header row, that same alignment row, and the same targets in the same order. A size cell SHALL be the compiled `variant` executable for that target with that runtime embedded, in mebibytes with one decimal (`1 MiB` = 1048576 bytes) and a ` MiB` suffix. A percent cell SHALL be the signed change from the upstream `variant` size to that cell, one decimal, with a `%` suffix. The page SHALL NOT contain a size table whose columns are `Runtime inside` or `Saved vs. default Bun`.

The page SHALL still link to `https://github.com/jubr/bun-slim` and to `docs/slim/compiler.md`, `docs/slim/bun-standalone.md`, and `docs/slim/bun-slim.md` on the `slim` branch of that repository.

#### Scenario: Built page shows both tables in one shape

- **WHEN** the built `development/bun-standalone-slim.html` is read
- **THEN** it contains two tables whose cells include `Upstream Bun`, `bun-alone`, `vs. upstream`, and `bun-slim`
- **AND** each table lists `linux-x64`, then `linux-arm64`, then `darwin-x64`, then `darwin-arm64`

#### Scenario: The single-platform kilobyte table is gone

- **WHEN** the built `development/bun-standalone-slim.html` is read
- **THEN** it does not contain `Saved vs. default Bun`

#### Scenario: The page still points at bun-slim

- **WHEN** the built `development/bun-standalone-slim.html` is read
- **THEN** it links to `https://github.com/jubr/bun-slim`
- **AND** it links to `compiler.md`, `bun-standalone.md`, and `bun-slim.md` under `docs/slim/` on that repository
