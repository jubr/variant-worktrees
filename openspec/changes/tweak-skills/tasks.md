## 1. Docs and skills

- [ ] 1.1 Review the migrated, uncommitted edits to `AGENTS.md` and the four `vw-spec-*` skills; replace the typo `music context width` in `AGENTS.md` with `with`, then check that `AGENTS.md` shows the prefix without `set -x`, the subshell form and the `mise x -- cmd` hint
- [ ] 1.2 Update `CONTRIBUTING.md` (Tool execution) to the same prefix, subshell and `mise x -- cmd` text; verify `rg 'set -x;' AGENTS.md CONTRIBUTING.md .agents/skills` finds no prefix with `set -x` outside a subshell
- [ ] 1.3 Add a `CHANGELOG.md` entry under `Unreleased` for the new prefix

## 2. Text test

- [ ] 2.1 Update `scripts/spec-skills.spec.ts` (prefix, `vw-spec-start` create command) to the delta spec; verify `mise x -- bun test scripts/spec-skills.spec.ts` passes

## 3. Verify

- [ ] 3.1 `mise x -- task check:full` passes
- [ ] 3.2 `mise x -- openspec validate tweak-skills --strict --no-interactive` passes
