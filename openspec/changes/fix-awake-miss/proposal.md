## Why

After the last chat turn ends, `caffeinate` can stay up for hours and the idle delay never starts. A log of such a run shows turn start and end events that pair up, no `grace` trace after the last end, no `kill`, and a `caffeinate` that a manual `kill` only replaces (`[awake] exit` then a new `+ "…caffeinate…"` start). The host therefore still counted as active.

The turn watcher pairs up, so the hold comes from the 5-second poll of the focused composers. Cursor's `state.vscdb` keeps composer rows that no longer describe a turn, and `composerIsActive` counts them:

- `status` `completed` or `none` with a leftover `chatGenerationUUID` (no generating bubbles, no continuation) counts through `hasChatGeneration && status !== "aborted"`. A local state database holds eight such rows.
- `status` `aborted` with an `unfinishedRunAt` that is days or weeks old counts through `unfinishedRunAt > 0`. The same database holds several, the oldest from months ago.

Any one of those rows among the first 20 last-focused ids holds the machine awake until the row is rewritten, and the log gives no hint which composer did it.

## What Changes

- A composer row counts on the poll only while the row still describes a turn:
  - A leftover chat-generation marker alone (`status` `completed` or `none`, no continuation, no generating bubbles) is idle.
  - An `unfinishedRunAt` older than 30 minutes is idle. A newer one still holds, so tool work whose row is aborted while the turn is unfinished is unchanged. A turn longer than that without a row write is still held by the turn watcher.
  - `generating`, `isContinuationInProgress`, and generating bubbles on a row that is not aborted keep counting.
- The poll logs a trace line `[awake] activity` when its sample changes, naming the composer ids that make it active, so a stuck hold can be traced to a row.
- The watcher, the grace delay, the one-process rule, and every setting stay as they are.

## Capabilities

### New Capabilities

### Modified Capabilities

- `chat-renamer/awake`: what makes a focused composer row count as a turn on the poll (leftover marker, stale `unfinishedRunAt`), and the trace line for a poll sample that changes.

## Impact

- `chat-renamer-api` `composerIsActive` and `composerRowsActive` (a clock input for the age check) and their specs; `chat-renamer-vscode` `readComposerActivity` and `readFocusedComposersActive`, which pass the clock and report the ids; `createActivityWatch` and the trigger wiring for the trace.
- `docs/chat-renamer/` where the poll rule is described, and the changelogs.
- No new dependency, no setting added, no default changed.

Out of scope: a hard cap on how long one `caffeinate` may run, changes to how the turn watcher's open set is kept, and the grace delay.
