## Why

Three loose ends of the `example/` project and its use inside this repository:

- `variant implode -s example-demo` fails with `Unable to inspect git worktree from …/_v-example-demo/example/be` when it is started in a directory of a worktree that an earlier run already removed. The command only needs the repository, and the repository is known (`variant.main`).
- `example/mise.toml` names the CLI as `github:jubr/variant-worktrees` and pins `bun` at `1.4.4`, while the repository pins `1.4.5`. `task chore:bun:bump` moves only the root files, so the next bump leaves the example behind again, and the repository itself names the CLI through `packslip:`.
- The `be` and `fe` watches of `example/variants.yaml` have no `install`, so a fresh worktree of the example has no dependencies until someone runs `bun install` by hand. The root `variants.yaml` already installs for both example watches.

Running `variant` directly in `example/` also confuses people: `example/` is a subdirectory of this checkout, not a git checkout of its own, so the worktrees and the root are those of the surrounding repository. That behavior stays as it is and is documented.

## What Changes

- `implode` (and every operation that asks git for the repository) asks git in `variant.main` when its working directory no longer exists, instead of in the vanished directory. A removed worktree directory is never inspected, so the branch is still removed and the stale worktree record is still pruned.
- `example/mise.toml` lists `packslip:jubr/variant-worktrees` (active or commented out), carries a `min_version` that has the `packslip:` backend, and pins `bun` to the exact version of the root `mise.toml`. A test fails when the two pins differ.
- `task chore:bun:bump` moves the example too: the `bun` pin of `example/mise.toml`, the `^` range of `@types/bun` in every `example/**/package.json` that has one, and `example/bun.lock`, regenerated with the new Bun, in the same `chore(bun): bump to vX.Y.Z` commit.
- `example/variants.yaml` gives the `be` and `fe` watches an `install` command (`bun install --frozen-lockfile`, as the root `variants.yaml` does for `example-be` and `example-fe`), so provisioning installs in each watch directory.
- `example/README.md` states that `variant` run in `example/` itself does not make `example/` a project of its own: `example/` is not a git checkout (its parent is), so worktrees are made of the whole parent checkout. To try the example as a standalone project, move it into a clean git repository or run `git init .` in it. Detection of `variant.main` and `variant.root` does not change.
- Non-goals: no change to main/root detection, no sparse worktrees, no change to the root `variants.yaml`, no other tool of `example/mise.toml` is bumped.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `variant-api/implode`: "Implode of a vanished worktree writes nothing there" also covers a working directory that no longer exists: git is asked in `variant.main`.
- `meta/bun-bump`: "Bun version bump" lists the files of `example/` among the places it moves and commits.
- `variant-config/core`: "Example project" names the CLI through `packslip:`, pins the Bun version of the repository, installs dependencies in each watch, and documents that `example/` is not a git checkout.

## Impact

- `packages/variant-api`: the directory git is asked in (`locate.ts`) and a spec of `implode`.
- `packages/variant-config`: `src/example-project.spec.ts` (mise tools, Bun pin, installs).
- `scripts/bump-bun.ts` and `scripts/bump-bun.spec.ts`; the bump section of `docs/development/bun-standalone-slim.md`.
- `example/mise.toml`, `example/variants.yaml`, `example/README.md`; `packages/variant-api/src/example-project.spec.ts` keeps working as the fixture test.
- Docs: `CHANGELOG.md` (Unreleased, Fixed); the README of the example. No new command or key.
