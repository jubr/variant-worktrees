## 1. Stale rows stop counting

- [ ] 1.1 Extend `packages/chat-renamer-api/src/cursor/composer-activity.spec.ts` with failing assertions for [specs/chat-renamer/awake | One caffeinate process while a chat session is active](../../specs/chat-renamer/awake/spec.md#requirement-one-caffeinate-process-while-a-chat-session-is-active). Inject `now`. Cover: `completed` and `none` rows with `hasChatGeneration` true and no bubbles are idle; an `aborted` row with `unfinishedRunAt` 31 minutes old is idle and one 29 minutes old is active; a `generating` row with a stale `unfinishedRunAt` is still active; a `completed` row with a generating bubble is still active; a future `unfinishedRunAt` is active; `composerRowsActive` on rows shaped like the local stale rows (`completed`/`none` with `hasChatGen` 1, `aborted` with an old `unfinished`) is idle. Update the existing `composerRowsActive` spec calls that use `unfinished: 1_762_000_000_000` to pass a `now` near that time. Verify with `mise x -- bun test packages/chat-renamer-api/src/cursor/composer-activity.spec.ts`: the new assertions fail.

- [ ] 1.2 In `packages/chat-renamer-api/src/cursor/composer-activity.ts` remove the marker-only branch, add `UNFINISHED_RUN_MAX_AGE_MS` (30 minutes), and give `composerIsActive` and `composerRowsActive` a `now` input that defaults to `Date.now`. Add an `AIDEV-NOTE` at the age check. Verify with the same `bun test` command: the file passes.

- [ ] 1.3 Extend `packages/chat-renamer-vscode/src/cursor/composer-activity.spec.ts` and `focused-composers.spec.ts` with a failing round-trip through a temp state database: a focused `completed` row with a marker and a focused `aborted` row with an old `unfinishedRunAt` read as idle, a focused row with a fresh `unfinishedRunAt` reads as active. Pass the clock through `readComposerActivity` and `readFocusedComposersActive`. Verify with `mise x -- bun test packages/chat-renamer-vscode/src/cursor`: the new assertions fail, then pass after the readers pass `now` through.

- [ ] 1.4 Commit the task group as `fix(chat-renamer): ignore stale composer rows on the awake poll` (code and tests only).

## 2. Poll trace names the composer

- [ ] 2.1 Extend `packages/chat-renamer-vscode/src/awake-watch.spec.ts` and `trigger.spec.ts` with failing assertions for [specs/chat-renamer/awake | Awake activity is logged](../../specs/chat-renamer/awake/spec.md#requirement-awake-activity-is-logged). Cover: idle to active traces `[awake] activity` with `active` true, `reason` `poll`, and the composer id; steady active and steady idle samples write nothing; active to idle traces `active` false; none of the lines is at info or above; a `readAwakeActivity` that returns a boolean traces without ids. Verify with `mise x -- bun test packages/chat-renamer-vscode/src/awake-watch.spec.ts packages/chat-renamer-vscode/src/trigger.spec.ts`: the new assertions fail.

- [ ] 2.2 Make the readers return the counting ids, keep the last sample in `createActivityWatch`, trace on a flip, and map the result to the boolean the controller takes in `packages/chat-renamer-vscode/src/trigger.ts`. Verify with the same `bun test` command: both files pass.

- [ ] 2.3 Add a trigger round-trip for the reported case: a stale `aborted` row among the focused ids, a watcher turn that starts and ends, and a 180-second grace. Verify with `mise x -- bun test packages/chat-renamer-vscode/src/trigger.spec.ts`: after the end and the delay the spawned `caffeinate` is killed with reason `idle`.

- [ ] 2.4 Commit the task group as `feat(chat-renamer): trace awake poll changes with the composer id` (code and tests only).

## 3. Docs and delivery

- [ ] 3.1 Update the poll description in `docs/chat-renamer/` and `packages/chat-renamer-vscode/README.md` where they say what counts as an active chat, and add an `Unreleased` Fixed bullet to the root `CHANGELOG.md` (the package changelogs hold only generated release notes). Verify with `mise x -- task check:changed`.

- [ ] 3.2 Run `mise x -- task check:full`, `mise x -- openspec validate --all --strict --no-interactive`, and `mise x -- openspec doctor --json`. Verify all three pass.
