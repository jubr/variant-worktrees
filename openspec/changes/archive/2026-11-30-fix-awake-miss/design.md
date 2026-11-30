## Context

See proposal.md, Why. The poll reads the first 20 `composer.composerData.lastFocusedComposerIds` of the workspace and point-reads their `composerData:<id>` rows from the global `cursorDiskKV`. `composerIsActive` turns one row into a boolean. It has these active branches today: `unfinishedRunAt > 0`; `status` `generating` or a continuation; `hasChatGeneration` with a status other than `aborted`; generating bubbles on a row that is not aborted.

A local state database shows what stays behind when a turn ends:

- `completed` and `none` rows with a `chatGenerationUUID` and no bubbles or continuation. Only the third branch matches them.
- `aborted` rows with an `unfinishedRunAt` that was never cleared, from days to months ago. Only the first branch matches them.
- A live row has `unfinishedRunAt` equal to its last persist time, seconds old. So the field is a timestamp of the last write while a turn is running, not the start of the turn.

The watcher's open set is not the cause: the logged starts and ends pair up. The watcher keeps its role as the authority while it is created, so a long tool run that writes no row is still held.

## Goals / Non-Goals

**Goals:**

- A stale row never holds the machine after the last real turn ends.
- A hold that does happen can be traced to a composer id from the log.

**Non-Goals:**

- A maximum lifetime for the `caffeinate` process.
- Reaping or reconciling stale entries of the watcher's open set.
- Cleaning Cursor's database.

## Decisions

### Drop the marker-only branch

`hasChatGeneration` stops being an active signal on its own. A row counts through `generating`, a continuation, generating bubbles on a non-aborted row, or a fresh `unfinishedRunAt`. The marker stays in the SQL and the row type, because the aborted-with-marker case in the spec file is still a test input, but it no longer returns true.

Alternative considered: keep the branch and require a recent `lastUpdatedAt`. The stale `none` rows have no `lastUpdatedAt`, so they would still count or never count depending on a field that is often missing. Rejected. Alternative considered: also treat `completed` as idle when bubbles remain. The existing spec says tool work can keep a `completed` row with bubbles active. Rejected.

Risk: a turn whose row is `none` with a marker and no bubble yet is invisible to the poll for the first moments. The watcher reports that turn start at once, and a poll-only host sees `generating` or the bubble within one poll after that.

### Age limit on `unfinishedRunAt`

`composerIsActive` gets the current time and treats `unfinishedRunAt` as active only when `now - unfinishedRunAt` is at most 30 minutes (a constant `UNFINISHED_RUN_MAX_AGE_MS`). A future time (clock skew) counts as fresh. `composerRowsActive` and the readers take a `now` input that defaults to `Date.now`, so the specs inject it.

Why 30 minutes: the field follows persists while a turn runs, so a live turn rewrites it far more often than that. The cost of a too-long limit is a stale row holding the machine for up to that limit after Cursor stopped writing, instead of 180 seconds. Longer silent work is held by the watcher.

Alternative considered: a limit tied to `awake.graceDelaySecs`. That setting can be 0 and means something else. Rejected. Alternative considered: a limit on any stale evidence, including the watcher. Out of scope; the paired logs do not show it.

### Poll trace on change

`createActivityWatch` already traces a poll that stops or fails. It also keeps the last sample and traces `activity` with `active`, `reason` `poll`, and `composers` (the counting ids) when the sample flips. Steady samples stay silent, so the log does not grow every 5 seconds. For the ids, `readComposerActivity` and `readFocusedComposersActive` return the counting ids instead of a boolean; the trigger maps that to the boolean the controller takes. A host-supplied `readAwakeActivity` that returns a boolean traces without ids.

Alternative considered: log every sample at trace. One line per 5 seconds for the life of the editor. Rejected.

## Risks / Trade-offs

- [A real turn longer than 30 minutes with no row write and no watcher] → The watcher holds it. A host with no watcher sleeps after 30 minutes of silence. The poll still sees `generating` for the whole of such a turn when the row says so.
- [Cursor adds a status for a live turn that only the marker shows] → Then the watcher still reports it; the poll misses it. The change-trace shows the gap.
- [A clock set far ahead] → Counts as fresh, so the old behavior; no new failure.

## Migration Plan

No stored state of ours. The next extension-host start uses the new rule. Rollback is the previous build. A `caffeinate` already running keeps its `-w` lifetime and is killed by the idle delay once the poll reports idle.
