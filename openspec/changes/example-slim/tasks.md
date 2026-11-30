## 1. Implode from a vanished directory

- [ ] 1.1 Add a failing test to `packages/variant-api/src/implode-teardown.spec.ts` (or a sibling spec) for [specs/variant-api/implode | Implode of a vanished worktree writes nothing there](../../specs/variant-api/implode/spec.md#requirement-implode-of-a-vanished-worktree-writes-nothing-there). Build a repository with a variant worktree `_v-demo` that has a `be/` directory, create a client whose `cwd` is that `be/`, remove the worktree with `git worktree remove --force`, then `implode("demo")`. Expect: no `Unable to inspect git worktree` error, branch `feat/demo` removed, stale record pruned, `be/` still missing. Add the same call with `branchRm: "no"` (branch stays). Verify with `mise x -- bun test packages/variant-api/src/implode-teardown.spec.ts`: the new tests fail with the reported error.

- [ ] 1.2 In `packages/variant-api/src/locate.ts`, make `repositoryDirectory` return `variant.main` when `context.cwd` does not exist and `variant.main` does. Keep the variant-root rule and the existing-directory result as they are. Add an `AIDEV-NOTE` at the check. Add a narrow spec for `repositoryDirectory` in `locate.spec.ts` (missing cwd with and without an existing `main`, existing cwd, variant root). Verify with `mise x -- bun test packages/variant-api/src/implode-teardown.spec.ts packages/variant-api/src/locate.spec.ts`: both pass, and `mise x -- bun test packages/variant-api` shows no regression.

- [ ] 1.3 Commit the task group as `fix(variant-api): inspect git from main when the working directory is gone` (code and tests only).

## 2. Example project

- [ ] 2.1 Extend `packages/variant-config/src/example-project.spec.ts` with failing tests for [specs/variant-config/core | Example project](../../specs/variant-config/core/spec.md#requirement-example-project). Cover: the active tools of `example/mise.toml` other than `packslip:jubr/variant-worktrees` are exactly `bun` (the `packslip:` tool is active or commented out, `github:jubr/variant-worktrees` is neither); its `min_version` is at least `2026.9.2`; its `bun` equals the `bun` of the root `mise.toml` (parse both with `Bun.TOML.parse`); the `be` and `fe` watches each have an `install` that starts with `bun install`; `example/README.md` contains the standalone note (mentions `git init .`). Replace the old `github:` assertion. Verify with `mise x -- bun test packages/variant-config/src/example-project.spec.ts`: the new assertions fail (bun `1.4.4` against `1.4.5`, no `packslip:`, no `install`, no note).

- [ ] 2.2 Add a failing round trip to `packages/variant-api/src/example-project.spec.ts`: provisioning a copy of the example with the `install` commands replaced by a command that records its working directory runs it once in `be` and once in `fe`, and runs it in a watch directory only when that directory has no `node_modules`. Verify with `mise x -- bun test packages/variant-api/src/example-project.spec.ts`: the test fails before `example/variants.yaml` has `install`, and passes after 2.3.

- [ ] 2.3 Update `example/mise.toml` (`packslip:jubr/variant-worktrees = "latest"`, `min_version = "2026.11.12"`, `bun = "1.4.5"`), add `install: bun install --frozen-lockfile` to the `be` and `fe` watches of `example/variants.yaml`, and add the standalone note to `example/README.md` (keep the sentence about working in place; add that `example/` is not its own git checkout inside this repository, that worktrees are those of the parent checkout, and that a standalone try-out needs a clean git repository or `git init .`). Verify with `mise x -- bun test packages/variant-config packages/variant-api/src/example-project.spec.ts scripts/mise-config.spec.ts`: all pass.

- [ ] 2.4 Commit the task group as `fix(example): packslip tool, shared Bun pin and installs` (code, tests and example files only).

## 3. Docs and delivery

- [ ] 3.1 Add `Unreleased` Fixed bullets to the root `CHANGELOG.md` (implode from a vanished directory; example `mise.toml`, installs and README note). Mention the example `README.md` where the root `README.md` describes `example/` if its text now disagrees. Verify with `mise x -- task check:changed`.

- [ ] 3.2 Run `mise x -- task check:full`, `mise x -- openspec validate --all --strict --no-interactive`, and `mise x -- openspec doctor --json`. Verify all three pass.

- [ ] 3.3 Run `mise x -- task bleed:cli`, then prove the bled binary does the new thing in chat: create a worktree variant of a scratch repository, remove the worktree directory, and run the bled `variant implode -s <slug>` from a directory inside it. Show the command and its output (no `Unable to inspect git worktree`, branch removed).
