## Context

See proposal.md. The published page is VitePress output of `docs/development/bun-standalone-slim.md` at `development/bun-standalone-slim.html`. `docs/.vitepress/dist` is gitignored. The Space savings section now pastes the `bun-slim-v1.4.5-0` README table and a three-column kilobyte table measured on macOS arm64.

`scripts/package-cli.ts` (`selectRuntime`) already picks the newest `bun-slim-v<pinned>-<N>` via `latestSlimRelease` in `scripts/bun-slim.ts`, embeds it for Linux and macOS, and falls back to `bun-dist`. Each release job then appends the kilobyte table from `scripts/runtime-sizes.ts` to its step summary (`continue-on-error`). The release is created with `gh release create --target "$GITHUB_SHA"`. `docs.yml` builds that tag and does not commit.

`jubr/bun-slim` writes its own table from `scripts/slim/markdownify-sizes.ts` into the release notes and `README.md`, and commits `docs: size table of $TAG [skip ci]`. The notes of `bun-slim-v1.4.5-3` are the verbatim source for this change. That release also carries `bun-dist-standalone-slim-sizes.json` (`orig`, `alone`, `slim` bytes per target).

## Goals / Non-Goals

**Goals:**

- One writer fills the two marker regions in both markdown files.
- The runtime region is a cut of the release-notes table, not a second rendering.
- The variant region uses the executables this run just compiled and the byte sizes of the same slim release.
- The tag the docs workflow already builds includes that commit when the files changed.

**Non-Goals:**

- Teaching `scripts/runtime-sizes.ts` to render this table. It keeps the kilobyte step summary and the `oven-sh/bun` download.
- Running the writer from `docs.yml` or from the branch workflow. Only the publish path has all four executables.

## Decisions

- **Commit the markdown source.** The `[skip ci]` commit updates `docs/development/bun-standalone-slim.md` and `README.md`. VitePress turns the first into `development/bun-standalone-slim.html` when `docs.yml` builds the tag. Alternative: commit the generated HTML. Rejected, because `docs/.vitepress/dist` is ignored and the site is rebuilt from markdown.
- **A job between the executable matrix and `gh release create`.** It runs under the same condition as the publish job, so a dry run and an already-released version skip it. It needs the executable artifacts. The publish job needs this job and passes its commit SHA as `--target`, falling back to the SHA that started the run when there was no commit. Alternative: commit after the tag and dispatch docs on the new SHA. Rejected, because the docs workflow is specified to build the tag.
- **Record the embedded runtime in the compile job.** `selectRuntime` already knows `source` and, for a slim embed, the release parsed by `slimRuntimeRelease`. The compile job writes that with the executable's byte size into an artifact. The writer treats a target as embedded when that record names the selected slim tag. macOS binaries are not executed on the Linux runner. Alternative: infer the embed from `variant --version` or from the size gap. Rejected, because darwin executables do not run there, and a size gap misreads a `bun-dist` fallback.
- **Runtime bytes come from `bun-dist-standalone-slim-sizes.json` of the selected release.** The code bundle is `variant bytes - slim bytes`. Each variant cell is that runtime's bytes plus the bundle. `orig: null` becomes `-` in the upstream cell and both percent cells, matching the bun-slim table. A target that did not embed the selected slim runtime is a row of `-`. Windows artifacts are ignored.
- **Cut the notes table out; do not reformat it.** The writer takes the first contiguous markdown table whose header starts `| Target | Upstream Bun |`. Cells stay as published, including `65.0` versus `65`. MiB and percent formatting applies only to the variant table: divide by 1048576, one decimal, signed percent to one decimal. Alternative: rebuild the runtime table from the JSON. Rejected, because the notes are the requested text and a rebuild can drift.
- **Markers bound the regions.** `<!-- bun-slim-sizes:start -->` / `<!-- bun-slim-sizes:end -->` and `<!-- variant-sizes:start -->` / `<!-- variant-sizes:end -->` in both files. The runtime region holds the latest-build line (link to the tag) and the cut table. The variant region holds one caption line (`variant` with that build, the runtime plus the compiled program) and the generated table. A missing pair fails the job before the tag exists. The README prose before the regions is one why-and-how paragraph (stock runtime includes a bundler, package manager, and test runner that `variant` does not use; a release embeds a smaller bun-slim runtime). The job does not rewrite that paragraph.
- **The commit matches the bun-slim release commit.** Author `github-actions[bot]`, subject `docs: size tables of <tag> [skip ci]`, only the two markdown files, `git pull --rebase` onto `main`, then push. `[skip ci]` is in the subject even though a `GITHUB_TOKEN` push does not start another workflow. An empty diff does not commit.
- **Seed `bun-slim-v1.4.5-3` in the implementation.** That is the newest build of the pinned Bun version, so the page and the README show the verbatim table before the next publish. Variant rows are whatever the writer produces from measurements. The publish job is what fills them when the four executables were not built during implementation. The writer is covered by fixtures either way; the page test locks the shape, not a frozen mebibyte.

## Risks / Trade-offs

- [The tag is one commit ahead of the SHA the binaries were compiled from] → The tree delta is the two markdown files, so a rebuild from the tag matches the uploaded executables.
- [Generated release notes list the docs commit] → The subject says what it is. The binaries and the tag stay one release.
- [A missing table or a failed push blocks the release] → The tag is not created, so docs are not dispatched for a half-updated page. Re-run the workflow after the notes or the markers are fixed.
- [`main` moves during the job] → Rebase once onto `origin/main`, then fail. The publish job has not created the tag yet.
- [The sizes JSON and the notes table could disagree] → The notes are what readers see for runtimes. The JSON is what the variant arithmetic adds. Both come from the same release asset set.
- [The next slim build does not update this repo until this repo publishes] → Accepted. The writer always reads the newest build of the pinned Bun version at publish time.

## Migration Plan

Replace the two tables under `## Space savings` with the marker regions, and add `## Bun slim` after `Packages`. Add one Unreleased changelog bullet and one sentence to the release paragraph of `CONTRIBUTING.md`. Rollback is reverting the workflow job (publish again targets the run SHA) and restoring the previous markdown. A commit already on `main` stays until a later edit.

## Open Questions

None.
