## MODIFIED Requirements

### Requirement: Inline actions

Each variant row's run control SHALL be an inline action of the native tree, and so SHALL its implode control when the row is not `main`. The host shows an inline action while the pointer is over the row or the row is selected. The run control SHALL be the play icon with tooltip `variant watch` when the state is `down` and that row's working directory has at least one watch, and SHALL start a detached watch. A `down` row whose working directory has no watches SHALL show no play control. A watch here is a `variant.watches` entry of the `variants.yaml` play would read for that directory, including a watch detection would start when the file omits `watches`. A package script is not a watch unless the file lists it. The working directory is the row worktree, or the workspace folder when `main` has none. The extension log SHALL name that activity `watch`. The run control SHALL be a square stop icon when the state is `watching` or `up`, and SHALL bring the variant down. A `watching` or `up` row SHALL show the stop control and SHALL NOT show play. A `down` row with at least one watch SHALL show play and SHALL NOT show stop. A `down` row with no watches SHALL show neither play nor stop. The shown URL of a row SHALL be the `url` of the first watch other than `variant-ui` whose `alive` is true, in the record's watch order. When the row has a shown URL, it SHALL show an Open url control for that URL immediately left of that run control, with the same external-link icon as the section header's Open Variants in Browser. A row with no shown URL SHALL show no Open url control, including when a watch that is not alive still has a stored URL. Activating Open url without Alt SHALL open that shown URL in the external browser and SHALL NOT open an editor tab. The tooltip SHALL be `Open url in external browser`. While Alt is held, the tooltip SHALL be `Open url in Cursor browser`, and activating Open url SHALL open that URL in a Cursor browser tab and SHALL NOT open the external browser. The button tooltip SHALL NOT depend on which row is under the pointer. The row tooltip's URL line SHALL name the shown URL, or `none` when the row has no shown URL, and SHALL NOT name a stored URL whose watch is not alive. Play, stop, and implode SHALL run with the row's slug and with the row's directory as the working directory: the variant's worktree, or the main checkout when the row is `main`. The panel's watch, down, and implode SHALL use that same slug and directory. When the workspace folder is the variant root, these actions SHALL NOT use that folder as the working directory. The implode control SHALL be an explosion icon and SHALL be the rightmost of these inline controls. The `main` row SHALL show no implode control. Every other row SHALL show the explosion. It SHALL be enabled when `implodeClean` is not false. When `implodeClean` is false, the control SHALL be a muted explosion whose tooltip is its title, because a disabled inline command is omitted. The enabled tooltip SHALL say implode would succeed. The muted tooltip SHALL say implode would fail. An enabled implode SHALL first ask for confirmation in a modal dialog that names the variant and SHALL call `implode` only when the person accepts. A muted implode SHALL NOT open that dialog. Activating it SHALL write the implode report for that slug, the same text `variant implode` prints including its ANSI color, to the extension output, which shows those colors, and SHALL then show a non-modal notification whose text is ``Clean implode failed, do you want to `--force`?`` and whose buttons are `Cancel` and `Force`. Producing that report SHALL NOT remove the worktree and SHALL NOT call `implode`. Choosing `Cancel` or dismissing the notification SHALL NOT call `implode`. Choosing `Force` SHALL call `implode` with force and SHALL NOT open the clean-implode modal. The context menu SHALL add show output (opens the record's `log` file in an editor, enabled when it has one), open URL (when the row has a shown URL), open the panel, and open the web page. A failing action SHALL show its error message as a non-modal error notification and record that failure, with the message, in the extension log. A failure of watch, down, or implode, including an implode started with force, SHALL show that error message in that notification. Every action SHALL be recorded in that log when it starts and when it finishes, with the slug it applies to, and the lines the action itself reports SHALL be recorded there too. A cancelled implode, including `Cancel` or a dismissal of the force notification, SHALL be recorded as cancelled and SHALL NOT be recorded as finished. While an action runs, the row SHALL show a progress indicator and SHALL offer no inline action. After a watch this view started has returned, and until that watch is confirmed up, the row SHALL show a loading icon (`loading~spin`) instead of the phase or fallback icon, including any green dot. Confirmation SHALL be asynchronous and SHALL NOT block the tree. The watch is up when every watch that has both a URL and a `ready` path has a live pid and an HTTP GET of that URL joined with that watch's `ready` path has returned status 200. The extension SHALL check each such URL once a second until that last 200 arrives or a pid that check needs is gone. `ready` starts with `/` and the join keeps one slash, so `http://host:port` and `/index.html` become `http://host:port/index.html`. On the first check of a watch the extension log SHALL record a debug line `[watch] {name} URL try {url}`, where `{name}` is the watch key and `{url}` is the joined URL. On the first status 200 of that watch the extension log SHALL record a debug line `[watch] {name} URL 200 {url}`. A later check SHALL NOT record another try line or another 200 line for that watch. The first time the last of those watches returns 200 after this view started the watch, the extension SHALL open the row URL in the external browser once, and SHALL NOT open it again until the watch has been down and this view has started it again. A variant that already returns 200 for every such watch when the view loads SHALL NOT be opened. When a pid that check needs is gone before its GET returns 200, the row SHALL leave the loading icon and show the down or stale state it already shows for a dead process. A variant with no watch that has both a URL and a `ready` path SHALL keep the existing pid-alive state, SHALL NOT be fetched, and SHALL NOT be opened by this check. The extension SHALL NOT invent `/health`. When this extension starts a watch, the default output mode SHALL be `tty` if any enabled extension has a description containing both `log` and `ansi`, ignoring case, and `no-tty` otherwise. A watch that sets `output.mode` SHALL keep that mode.

#### Scenario: Play

- **WHEN** a person presses play on the `demo` row in state `down`, that row's URL is `http://demo.vw.localhost:62100`, and the watch `ready` path is `/index.html`
- **THEN** a detached watch of `demo` starts with working directory of that row, the row shows the loading icon, and the tree still lists the other rows while `GET http://demo.vw.localhost:62100/index.html` has not returned

#### Scenario: Ready path confirms the watch

- **WHEN** that watch's pid is alive and `GET http://demo.vw.localhost:62100/index.html` returns 200
- **THEN** the row shows the watching icon and the external browser opens `http://demo.vw.localhost:62100` once

#### Scenario: Already up is not opened

- **WHEN** the view loads and `demo` already has a live pid and the GET of its URL joined with `ready` returns 200
- **THEN** the row shows the watching icon and the external browser is not opened

#### Scenario: Pid dies before ready

- **WHEN** the pid recorded for the watch dies before the GET of its URL joined with `ready` returns 200
- **THEN** the row leaves the loading icon and shows the down or stale state

#### Scenario: No url skips the check

- **WHEN** a watch this view started has no URL
- **THEN** the row is not opened by the check

#### Scenario: No ready path skips the check

- **WHEN** a watch this view started has a URL and no `ready` path
- **THEN** the row is not fetched, is not opened, and uses the existing pid-alive state

#### Scenario: Play from the variant root

- **WHEN** the workspace folder is `/work`, `/work` is the variant root, and a person presses play on `foo` whose worktree is `/work/_v-foo`
- **THEN** watch runs for slug `foo` with working directory `/work/_v-foo`
- **AND** it does not run with working directory `/work`

#### Scenario: Stop from the variant root

- **WHEN** a person presses stop on that `foo`
- **THEN** down runs for slug `foo` with working directory `/work/_v-foo`

#### Scenario: Implode from the variant root

- **WHEN** a person accepts implode on that `foo`
- **THEN** implode runs for slug `foo` with working directory `/work/_v-foo`

#### Scenario: Play on main

- **WHEN** a person presses play on `main` and the main checkout is `/work/app`
- **THEN** watch runs for slug `main` with working directory `/work/app`

#### Scenario: Stop

- **WHEN** a person presses the square stop on a watching `demo`
- **THEN** its processes stop and the row changes to `down`

#### Scenario: Up shows stop

- **WHEN** a row is `up`
- **THEN** it shows the square stop and does not show play

#### Scenario: No watches hides play

- **WHEN** a variant is `down` and its working directory has no watches
- **THEN** the row shows no play control and no stop control

#### Scenario: Watches show play

- **WHEN** a variant is `down` and its working directory has a watch
- **THEN** the row shows play and does not show stop

#### Scenario: Main without a worktree

- **WHEN** `main` is `down`, has no worktree, and the workspace folder has a watch
- **THEN** the row shows play

#### Scenario: Watches removed

- **WHEN** a `down` row shows play and that directory's `variants.yaml` then has no watches
- **THEN** the row drops play without reloading the editor window

#### Scenario: Implode confirmed

- **WHEN** a person presses the explosion control on a clean `demo` and accepts the modal
- **THEN** `demo` is imploded and its row disappears

#### Scenario: Implode cancelled

- **WHEN** a person presses the explosion control on a clean `demo` and cancels the modal
- **THEN** nothing is imploded

#### Scenario: Main has no implode

- **WHEN** the `main` row is shown
- **THEN** it has no explosion control

#### Scenario: Play tooltip

- **WHEN** the play control is shown
- **THEN** its title is `variant watch` and its icon is the play icon

#### Scenario: Clean implode icon

- **WHEN** `demo` has `implodeClean` true
- **THEN** its explosion control is enabled, not muted, and its tooltip says implode would succeed

#### Scenario: Dirty implode icon

- **WHEN** `demo` has `implodeClean` false
- **THEN** its explosion control is the muted explosion, and its tooltip says implode would fail

#### Scenario: Dirty implode offers force

- **WHEN** a person activates the muted explosion on `demo` whose worktree has an unstaged added line in `src/a.ts`
- **THEN** the extension output shows the implode report, the added hunk line is wrapped in `\033[32m` and `\033[0m`, and the worktree is unchanged
- **AND** a non-modal notification shows ``Clean implode failed, do you want to `--force`?`` with buttons `Cancel` and `Force`
- **AND** the clean-implode modal is not shown
- **AND** `implode` has not been called

#### Scenario: Force from the dirty explosion

- **WHEN** a person activates the muted explosion on `demo` and chooses `Force`
- **THEN** `implode` of `demo` runs with force
- **AND** the clean-implode modal is not shown

#### Scenario: Cancel the force notification

- **WHEN** a person activates the muted explosion on `demo` and chooses `Cancel`
- **THEN** nothing is imploded

#### Scenario: Dismiss the force notification

- **WHEN** a person activates the muted explosion on `demo` and dismisses the notification
- **THEN** nothing is imploded

#### Scenario: Open url left of play

- **WHEN** a `down` row's watch `fe` has `alive: false` and `url: http://demo.vw.localhost:62100`
- **THEN** it shows no Open url control

#### Scenario: Stale url is hidden

- **WHEN** a `down` row's watch `fe` has `alive: false` and `url: http://demo.vw.localhost:62100`
- **THEN** it shows no Open url control
- **AND** its tooltip's URL line is `none`
- **AND** the tooltip does not contain `http://demo.vw.localhost:62100`

#### Scenario: Open url left of stop

- **WHEN** a row has `mode: watch` and watch `fe` has `alive: true` and `url: http://demo.vw.localhost:62100`
- **THEN** Open url is the inline control immediately left of stop

#### Scenario: Dead watch is not the shown url

- **WHEN** a row has `mode: watch`, watch `be` has `alive: false` and a URL, and watch `fe` has `alive: true` and `url: http://demo.vw.localhost:62100`
- **THEN** Open url targets `http://demo.vw.localhost:62100`

#### Scenario: No url

- **WHEN** a row has no watch with a URL
- **THEN** it shows no Open url control

#### Scenario: Open url in the external browser

- **WHEN** a person activates Open url on a row whose URL is `http://demo.vw.localhost:62100` without Alt
- **THEN** the external browser opens that URL
- **AND** no Cursor browser tab opens

#### Scenario: Open url tooltip

- **WHEN** the person hovers Open url on that row
- **THEN** the tooltip is `Open url in external browser`

#### Scenario: Open url in a Cursor browser tab

- **WHEN** Alt is held and the person activates Open url on that row
- **THEN** a Cursor browser tab opens `http://demo.vw.localhost:62100`
- **AND** the external browser does not open

#### Scenario: Open url tooltip with Alt

- **WHEN** Alt is held while the person hovers Open url on that row
- **THEN** the tooltip is `Open url in Cursor browser`

#### Scenario: Error reported

- **WHEN** implode fails with `Variant demo is not merged into main`
- **THEN** a non-modal error notification shows that message
- **AND** the extension log records that implode of `demo` failed with that message

#### Scenario: Watch failure

- **WHEN** watch of `demo` fails with `mise failed`
- **THEN** a non-modal error notification shows `mise failed`

#### Scenario: Down failure

- **WHEN** down of `demo` fails with `no such variant`
- **THEN** a non-modal error notification shows `no such variant`

#### Scenario: Forced implode failure

- **WHEN** a forced implode of `demo` fails with `worktree is locked`
- **THEN** a non-modal error notification shows `worktree is locked`

#### Scenario: Action recorded

- **WHEN** a person presses play on `demo` and the watch starts
- **THEN** the extension log records that watch of `demo` started and that it finished

#### Scenario: Reported lines recorded

- **WHEN** a watch of `demo` reports `nothing was started`
- **THEN** the extension log records that line

#### Scenario: Implode cancelled is recorded

- **WHEN** a person presses the explosion control on a clean `demo` and cancels the modal
- **THEN** the extension log records that implode of `demo` was cancelled

#### Scenario: Force notification cancelled is recorded

- **WHEN** a person activates the muted explosion on `demo` and chooses `Cancel`
- **THEN** the extension log records that implode of `demo` was cancelled

#### Scenario: Show output

- **WHEN** a person chooses show output on a row whose record has a `log`
- **THEN** that file opens in an editor

#### Scenario: First check is a debug line

- **WHEN** this view has started `demo` and the first check of watch `fe` requests `http://demo.vw.localhost:62100/index.html`
- **THEN** the extension log records one debug line `[watch] fe URL try http://demo.vw.localhost:62100/index.html`

#### Scenario: First 200 is a debug line

- **WHEN** that check later returns status 200 for the first time
- **THEN** the extension log records one debug line `[watch] fe URL 200 http://demo.vw.localhost:62100/index.html`
- **AND** a further check of `fe` records neither line again

#### Scenario: Checks wait one second

- **WHEN** `fe` has not returned 200
- **THEN** the next check of `fe` runs one second after the previous check

#### Scenario: Loading waits for the last ready watch

- **WHEN** this view has started `demo`, watch `fe` at `http://demo.vw.localhost:62100/index.html` has returned 200, and watch `be` at `http://demo.vw.localhost:62101/health` has not
- **THEN** the row shows the loading icon and the external browser has not opened

#### Scenario: Last ready opens the row URL once

- **WHEN** `be` then returns 200 and `fe` is still 200
- **THEN** the row shows the watching icon and the external browser opens the row URL once

#### Scenario: ANSI log extension starts a terminal watch

- **WHEN** an enabled extension has the description `View ANSI logs in the editor` and this extension starts a watch
- **THEN** the watch is started with the default output mode `tty`

#### Scenario: Description without both words stays plain

- **WHEN** the only enabled extension has the description `Log viewer Ultra` and this extension starts a watch
- **THEN** the watch is started with the default output mode `no-tty`

#### Scenario: Another watch's pid dies before ready

- **WHEN** the pid recorded for `be` dies before `GET http://demo.vw.localhost:62101/health` returns 200
- **THEN** the row leaves the loading icon and shows the down or stale state
- **AND** the external browser does not open

## ADDED Requirements

### Requirement: View actions end with @ui

A lifecycle action the Variants view starts SHALL write its channel lines so each ends with ` @ui`. A line the action reports SHALL end the same way. The text SHALL NOT contain ` [ui]`. The view SHALL NOT also send a socket log request for those lines.

#### Scenario: Play from the view

- **WHEN** a person presses play on `demo` in the Variants view
- **THEN** the channel lines for that action end with ` @ui`
- **AND** none of them contain ` [ui]`

### Requirement: Per-variant output channel

The extension SHALL keep at most one output channel named `Variant Worktrees - <slug>` for a variant. It SHALL create that channel when the variant's watch log exists or when a library log event names that slug. The channel SHALL show at most the last 2000 lines of the watch log when it starts, then each later addition, including when a CLI command wrote the file. ANSI sequences SHALL be copied unchanged. When the file shrinks, the channel SHALL clear and show the new contents. A library log event that names a slug SHALL still be written to the **Variant Worktrees** channel and SHALL also be appended to `Variant Worktrees - <slug>`. An event that names no slug SHALL NOT create a channel. When a variant disappears from the records, the extension SHALL stop reading its log and dispose its channel. `down` SHALL NOT dispose the channel. Deactivating the extension SHALL dispose every such channel.

#### Scenario: CLI watch reaches the channel

- **WHEN** `variant watch` for `demo` is started from the CLI and `.cache/variant/watch.log` then gains a line
- **THEN** the output channel `Variant Worktrees - demo` shows that line
- **AND** the extension did not start that watch

#### Scenario: Slug event is copied

- **WHEN** a library log event names slug `demo`
- **THEN** the **Variant Worktrees** channel receives it
- **AND** the output channel `Variant Worktrees - demo` receives the same line

#### Scenario: No slug creates no channel

- **WHEN** a library log event names no slug
- **THEN** no output channel whose name starts with `Variant Worktrees - ` is created for it

#### Scenario: Truncation clears the channel

- **WHEN** the watch log of `demo` shrinks
- **THEN** the output channel `Variant Worktrees - demo` drops the previous text and shows the new contents

#### Scenario: Down keeps the channel

- **WHEN** `demo` is brought down
- **THEN** the output channel `Variant Worktrees - demo` stays

#### Scenario: Implode disposes the channel

- **WHEN** `demo` disappears from the records
- **THEN** the extension stops reading its watch log
- **AND** the output channel `Variant Worktrees - demo` is gone
