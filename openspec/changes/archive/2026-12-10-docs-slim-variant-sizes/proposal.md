## Why

The Bun standalone slim page and the repository README still show the size table of `bun-slim-v1.4.5-0`. The current slim release is newer, and the only `variant` sizes on that page are one macOS arm64 measurement in a different table. A reader of the README never sees either table. The release build already compiles `variant` and already learns which slim release it embedded, then throws those numbers away into a job log.

## What Changes

- The runtime size table on the Bun standalone slim page is the markdown table copied character for character from the release notes of the newest `bun-slim-v<X.Y.Z>-<N>` release of `jubr/bun-slim` for the Bun version `mise.toml` pins. The seed is the table in the notes of [`bun-slim-v1.4.5-3`](https://github.com/jubr/bun-slim/releases/tag/bun-slim-v1.4.5-3).
- A second table on that page gives the compiled `variant` size for the same four targets and the same three runtimes, in that same table shape (header, alignment, target order, MiB, signed percent).
- The page no longer carries the single-platform kilobyte table (`Saved vs. default Bun`).
- The repository README gains a short `Bun slim` section immediately after `Packages` and before `Contributing`. One paragraph says why (`variant` uses none of the bundler, package manager, or test runner in the stock Bun runtime) and how (a release embeds a smaller runtime from bun-slim). It links to the bun-slim repository and to the published page, and it contains both tables.
- The release workflow, on a run that publishes, rewrites both tables from that slim release and from the executables it just built, and commits `docs/development/bun-standalone-slim.md` and `README.md` with `[skip ci]` in the subject when they changed. The release tag points at that commit, so the docs build of the tag publishes `development/bun-standalone-slim.html` with those tables. A dry run and an already-released version do not commit.

Not in this change:

- Compiling `variant` a second and third time, once per runtime. The variant table is the slim executable's code bundle added to each runtime size.
- Windows rows. The bun-slim table has none.
- Committing the generated HTML under `docs/.vitepress/dist`. That directory stays ignored. The committed file is the markdown source of `development/bun-standalone-slim.html`.
- Changing which runtime is embedded, the per-job kilobyte step summary, the branch smoke test, or the docs workflow's triggers.
- Rewriting the `variant --version` examples that illustrate `bun-slim-v1.4.5-0`.
- A commit when bun-slim publishes and this repository does not. The tables move on this repository's publish.

## Capabilities

### New Capabilities

### Modified Capabilities

- `docs/site`: The Bun standalone slim page shows the verbatim runtime size table of the current slim release and a `variant` size table of the same shape, and drops the single-platform kilobyte table.
- `docs/readmes`: The repository README has a `Bun slim` section after `Packages`: a short why-and-how paragraph, links to the bun-slim repository and the published page, and both size tables.
- `meta/release-artifacts`: A publishing run of the release workflow rewrites those two tables, commits the two markdown files with `[skip ci]` when they changed, and tags that commit. A dry run and an already-released version do not.

## Impact

- `docs/development/bun-standalone-slim.md` (source of the published `development/bun-standalone-slim.html`), `README.md`, `CHANGELOG.md`, and the release paragraph of `CONTRIBUTING.md`.
- A script beside `scripts/runtime-sizes.ts` that copies the runtime table and writes the variant table, and its spec.
- `.github/workflows/ci-release.yaml` and `scripts/ci-release-workflow.spec.ts`.
- Current requirements in `openspec/specs/docs/site/spec.md`, `openspec/specs/docs/readmes/spec.md`, and `openspec/specs/meta/release-artifacts/spec.md` (applied when this change is synced).
