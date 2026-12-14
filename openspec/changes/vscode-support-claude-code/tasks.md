## 1. Spike: confirm the signals against a real Claude Code

- [ ] 1.1 Capture trimmed fixtures from a real Claude Code 2.1.x session into `packages/chat-renamer-api/src/test/claude-code/`: one registry record per `status` seen (`idle`, `busy`, `waiting`, and `shell` when it can be triggered), a transcript with a plain first prompt, a typed slash command, an `ai-title`, a `custom-title` and a long `api-request` line, with no account data or prompt text of the user. Verify the fixture folder lists each and that no file holds an email address, a token or a machine path.
- [ ] 1.2 In a scratch session, append a `custom-title` line to its transcript and record in the change's design notes (a short line under Risks) whether the session list and a reopened tab show it, and whether an open tab does. Verify the note states each answer; the answers do not change the specs, and an open tab that does not refresh stays the documented limit.
- [ ] 1.3 Watch `sessions/<pid>.json` through one full turn and one permission prompt and record the order of `status` values. Verify the fixtures of 1.1 match what was seen, and that `waiting` is what a permission prompt writes.
- [ ] 1.4 Read `Anthropic.claude-code` from a workspace `state.vscdb` after opening, retitling and closing a Claude Code tab, and record how soon `panelTabSessions` follows each. Verify a fixture (`panelTabSessions` of two tabs, trimmed) is saved beside the others and the note names the delay.

## 2. chat-renamer-api: Claude Code sessions

- [ ] 2.1 Add failing specs `src/claude-code/config-home.spec.ts` (setting, environment, default, blank, relative) and implement `config-home.ts`. Verify `mise x -- bun test src/claude-code/config-home.spec.ts` in `packages/chat-renamer-api` goes red, then green.
- [ ] 2.2 Add failing specs `src/claude-code/registry.spec.ts` for `readClaudeSessions` (running, dead pid, unknown status, oversize, malformed, missing folder, non-canonical file name) over temp folders, and implement `registry.ts`. Verify the specs go red, then green.
- [ ] 2.3 Add failing specs `src/claude-code/transcript.spec.ts` (locate by cwd, relocated, unsafe id; first prompt, slash command, meta and sidechain skipped, system-reminder only; prompts list; custom over ai title; unreadable; a first prompt after a multi-megabyte line is still found without reading the whole file) and implement `transcript.ts`. Verify red, then green.
- [ ] 2.4 Add failing specs `src/claude-code/title-write.spec.ts` (append, existing lines unchanged, skipped without transcript, empty title, line break, the title read back through `transcript.ts`) and implement `title-write.ts`. Verify red, then green.
- [ ] 2.5 Add failing specs `src/claude-code/watch.spec.ts` with an injected clock and file watcher (`started`, `prompt`, `status`, `title`, snapshot at start, missed file event caught by the poll, burst coalescing, read error reported and watch kept, dispose) and implement `watch.ts`. Verify red, then green.
- [ ] 2.6 Export the new modules from `src/index.ts`, update its header comment, and add `openspec/specs/chat-renamer-api/claude-code-sessions/spec.md` citations in the module comments. Verify `mise x -- task check:changed` and `bun test` in the package pass. Commit the task group: `feat(chat-renamer-api): read and write Claude Code sessions`.

## 3. chat-renamer: rename Claude Code sessions

- [ ] 3.1 Add failing specs in `packages/chat-renamer-vscode/src/trigger.spec.ts` for the host without Cursor's API: no warning message, no `error` line, one `info` line, setup resolves, and the existing Cursor-event scenarios still pass. Fix `trigger.ts` so a missing `onDidChangeAgentHostSessionCatalogTitle` is the `info` case. Verify red, then green.
- [ ] 3.2 Extend `src/test/vscode-mock.ts` (workspace folders, `extensions`, setting `claudeCode.environmentVariables`) only as far as the new specs need. Verify `src/test/manifest.spec.ts` still passes.
- [ ] 3.3 Add failing specs `src/claude-code/follow.spec.ts` against a temp config home: window membership (entrypoint, cwd below a workspace folder, no folders), new-session rename by slash command and by pattern, numbering against listed sessions and against open panel tabs read from a fixture `state.vscdb` (unreadable database falls back to the registry), 30-second and before-startup rules, malformed request, already-titled, write failure logged, later prompts ignored, `Claude Code Extension` cleared and switched at runtime. Implement `follow.ts` and wire it in `trigger.ts` for the owner. Verify red, then green, and that Cursor-chat specs are unchanged.
- [ ] 3.4 Add failing specs `src/claude-code/existing.spec.ts` for the day window (inside, outside then wider, off, numbering by creation order, debug summary line) reusing `chat-existing-plan` and `chat-title-numbering`, and implement `existing.ts`. Verify red, then green.
- [ ] 3.5 Add failing specs in `settings.spec.ts` and `manifest.spec.ts` for `providers.enabled` (default both, sorted property order, non-object, missing name enabled, unknown name and non-boolean warn once, all false, editor over file over default per name, standalone and Variant manifests equal), then contribute `chat-renamer.providers.enabled` in `package.json`, read it in `settings.ts` with the `variants.yaml` fallback (`chatRenamer.providers.enabled`), and gate the Claude source on it. Verify red, then green.
- [ ] 3.6 Add failing specs in `trigger.spec.ts` for clearing `Cursor/Grok Build IDE`: no title listener, a written hook is uninstalled, no Cursor existing-chats run, Cursor awake inputs idle, rename commands still registered, and a change applies without reload for both providers. Gate the Cursor trigger, hook, existing-chats run and awake inputs on the provider. Verify red, then green. Commit the task group: `feat(chat-renamer): rename Claude Code sessions`.

## 4. chat-renamer: awake from Claude Code sessions

- [ ] 4.1 Add failing specs in `src/claude-code/awake-source.spec.ts` and `src/awake-watch.spec.ts` (busy and shell hold, waiting and idle do not, other window, dead pid, missing registry, both sources, `Claude Code Extension` cleared, grace delay and single process unchanged) and implement `awake-source.ts` feeding `publishActivity`. Verify red, then green.
- [ ] 4.2 Skip the Cursor composer poll and turn watcher when the host has neither, with the detection naming the running sources; add specs for VS Code (no `read failed`) and Cursor (`agentHost`, `poll`, `claudeCode`). Verify red, then green. Commit the task group: `feat(chat-renamer): keep awake while Claude Code works`.

## 5. State: Claude Code chats

- [ ] 5.1 Add failing specs in `packages/variant-config/src/local.spec.ts` (round trip of `chats.claudeCode`, empty lists omitted, one empty list, unknown editor key warns) and extend `RuntimeChatsSchema`, the writer and the JSON schema of `variants.local.yaml`. Verify red, then green.
- [ ] 5.2 Add failing specs in `packages/variant-api` (`chatPhase` option `editor`: first session, lists stay apart, fallback inside the list, backfill appends, default editor) and implement the option and the `list`/`status` meta. Verify red, then green. Commit the task group: `feat(variant-api): record Claude Code chats in runtime state`.

## 6. variant-vscode: harvest Claude Code sessions

- [ ] 6.1 Add failing specs in `packages/variant-vscode/src/claude-code/` for the host (prompts from the transcript, first prompt time, `custom-title` write with the emoji) and for the tracker with `editor: "claudeCode"` (slug title, emoji title, no variant, no skill, once per session, `ignore`, existing-chats window, harvested and phase log lines carrying `editor` and `chatId`). Add the `editor` seam to `createChatPhaseTracker` with Cursor behavior unchanged. Verify red, then green, and `chat-phase-harvest.spec.ts` unchanged.
- [ ] 6.2 Wire the Claude title feed and window run in `extension.ts` through the one write queue and add the `variant.providers.enabled` setting to its manifest and gate both harvests on their providers; extend `extension.spec.ts` and the manifest spec. Verify they pass. Commit the task group: `feat(variant-vscode): harvest Claude Code sessions`.

## 7. Documentation

- [ ] 7.1 Describe the Claude Code support, the signals it reads, the `providers.enabled` setting, the open-tab limit and the no-hooks stance in `docs/vscode/extension.md`, `packages/chat-renamer-vscode/README.md`, `README.md`, and under `## Unreleased` in the `CHANGELOG.md` files of the repository and both extensions. Verify `mise x -- bun test scripts` and the docs build (`task check:full` docs step) pass. Commit: `docs: Claude Code support in the editor extensions`.

## 8. Validation

- [ ] 8.1 Verify `mise x -- openspec validate --all --strict --no-interactive`, `mise x -- task check:all` and `task package:vsix` pass, and that on a window with the Claude Code extension in VS Code a new session started with `/vw-spec-start <slug>` is titled `<slug>`, holds the machine awake while busy, and gets its phase emoji after `/vw-spec-iterate`.
