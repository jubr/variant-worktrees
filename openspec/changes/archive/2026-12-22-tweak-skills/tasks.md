## 1. Docs and skills

- [x] 1.1 Migrate the edits to `AGENTS.md` and the four `vw-spec-*` skills; check that `AGENTS.md` shows the prefix without `set -x`, followed by the definition of `ai-exec`, and the `mise -C <dir> x -- cmd` hint
- [x] 1.2 Remove the shell-prefix text from `CONTRIBUTING.md` (Tool execution), which `AGENTS.md` now owns; verify `rg 'set -x' AGENTS.md CONTRIBUTING.md .agents/skills/vw-spec-*` finds no prefix with `set -x`
- [x] 1.5 Poll in `packages/chat-renamer-vscode/src/trigger.spec.ts` for the effect of a setting change instead of a fixed 25 ms sleep; verify `bun run test` in the package passes on a loaded machine
- [x] 1.3 Add a `CHANGELOG.md` entry under `Unreleased` for the new prefix
- [x] 1.4 Rewrite `AGENTS.md`, `CONTRIBUTING.md` and the four `vw-spec-*` skills tersely; verify `bun scripts/docs-sentences.ts` reports no file to rewrite

## 2. Text test

- [x] 2.1 Update `scripts/spec-skills.spec.ts` (prefix, `ai-exec`, `vw-spec-start` create command, step anchors by command or keyword) to the delta spec; verify `mise x -- bun test scripts/spec-skills.spec.ts` passes

## 3. Result

- [x] 3.1 Write `result.md` with the token savings per file against `main`; verify every rewritten file is in the table

## 4. Verify

- [x] 4.1 `mise x -- task check:full` passes
- [x] 4.2 `mise x -- openspec validate tweak-skills --strict --no-interactive` passes
