## Context

See proposal.md for why. Three independent edits.

`repositoryDirectory(context)` in `packages/variant-api/src/locate.ts` is where every operation picks the directory git is asked in. It returns `variant.main` only for a start in the variant root, else `context.cwd`. After `implode` removed a worktree, a second `implode -s <slug>` started in a directory of that worktree (`…/_v-demo/example/be`) passes the missing path to `git -C`, and `primaryWorktree` in `removeLocalBranch` throws `Unable to inspect git worktree from <path>`. The earlier steps survive because they catch that error: `locateWorktree` falls through to the conventional directory, `prefixedBranch` returns nothing, and the prune is wrapped in a `try`. The branch removal is the one call that does not, so the failure shows after teardown has run.

`example/` is a subdirectory of this checkout. `detectVariantPlace` and `detectVariantRoot` in `variant-config/src/autodetect.ts` look at the parent directory of the config directory for an `AGENTS.md` symlink, then at the git common directory, so from `example/` the main tree is the repository and the root is the main tree. The user chose to keep that and to document it.

## Goals / Non-Goals

**Goals:**

- A call whose working directory is gone asks git in the main tree and finishes the cleanup.
- The example's `mise.toml` cannot drift from the repository's Bun pin unnoticed.
- A fresh worktree of the example installs dependencies in `be` and `fe`.

**Non-Goals:**

- Any change to `detectVariantPlace`, `detectVariantRoot`, `variant.main` or `variant.root` resolution.
- Sparse or partial worktrees.
- Falling back to an ancestor of a missing working directory. Only `variant.main` is trusted.

## Decisions

- **Fix in `repositoryDirectory`, not in `removeLocalBranch`.** Every caller (`locateWorktree`, `removableWorktree`, `checkedOutBranch`, `prefixedBranch`, `removeLocalBranch`, `down`, `watch`) then gets a directory that exists. Patching only the branch removal would leave the next uncaught `git` call to fail the same way. The rule: when `context.cwd` does not exist on disk and `variant.main` does, return `variant.main`. An existing directory, a variant root start and a missing `main` keep the old result. Alternative: walk up to the nearest existing ancestor. Rejected: the ancestor may be the variant root, which is not a checkout, or an unrelated directory; the main tree is the one known repository.
- **Nothing is created at the missing path.** The check is `existsSync` only. The existing "writes nothing there" requirement stays; the new regression test asserts that the missing working directory is still missing afterwards.
- **Bun pin test lives in `variant-config`'s `example-project.spec.ts`.** It parses both `mise.toml` files (`Bun.TOML.parse` as `scripts/mise-config.spec.ts` does) and compares the `bun` value. Red first: the example pins `1.4.4`, the root `1.4.5`. The fix sets the example to the root's version. The test is the backstop; the bump below keeps it green.
- **`task chore:bun:bump` moves the example in the same commit.** `bumpFiles` in `scripts/bump-bun.ts` gets the `example/` places as further edits: `example/mise.toml` (`setMiseBun`), `example/package.json` and `example/*/package.json` that exist (`setTypesBun`, a `latest` range stays). The script then runs `bun install` a second time in `example/` under the same `mise x bun@<version>`, and stages `example/bun.lock` with the other changed files. The example is a workspace of its own with its own lockfile, so the root install does not touch it. The commit still holds only files of those places. A repository without `example/` (the tests build such roots) is bumped as before. Alternative: leave the example to the failing pin test. Rejected: every bump would then break CI until someone fixed the example by hand. Alternative: a second task for the example. Rejected: one version, one command, one commit, as the requirement says.
- **`packslip:` in `example/mise.toml`.** Same tool and version as the root. `min_version` is copied from the root (`2026.11.12`), which the `scripts/mise-config.spec.ts` rule already requires of a configuration that lists a `packslip:` tool. The existing test that filters `github:jubr/variant-worktrees` out of the active tools is updated to `packslip:`; the `github:` name is not accepted any more, the commented-out form of the `packslip:` name still is.
- **`install: bun install --frozen-lockfile` on `be` and `fe`.** Same command as the root `variants.yaml`. `example/` is a Bun workspace (`fe`, `be`), so each install resolves the shared `example/bun.lock`; `provisioning.ts` runs a watch's `install` only when its directory has no `node_modules`, so the second run is a no-op when the first created it, and runs when it did not. The frozen flag keeps a worktree from rewriting `bun.lock`; `implode.discard` keeps covering the case where someone changes it. Alternative: plain `bun install`. Rejected: it can modify the lockfile of a variant silently.
- **README note, not a spec of behavior elsewhere.** `example/README.md` already says the example "works in place … also when it is a subdirectory of a larger git checkout". That sentence is kept for what it states (commands, steps and `dir` start in the directory of `variants.yaml`) and a short section follows: inside this repository `example/` is not its own git checkout, so `variant create` or `watch` makes worktrees of the parent checkout; for a standalone try-out move `example/` into a clean repository or run `git init .` there.

## Risks / Trade-offs

- [A caller whose `cwd` is missing and whose `variant.main` is wrong now asks git in the wrong repository] → `variant.main` is the directory the configuration was loaded for; before this change the same call failed outright.
- [`--frozen-lockfile` fails when `example/bun.lock` is stale] → the error names the lockfile; the fix is `bun install` in `example/` and a commit, as it is for the root example watches.
- [Dropping the commented-out `github:` form from the test rejects configurations that used it] → only `example/mise.toml` is checked, and it is in this repository.
