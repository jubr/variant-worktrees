## MODIFIED Requirements

### Requirement: Variants view in the Explorer

The extension SHALL contribute a view titled `Variant Worktrees` to the Explorer container. The contribution SHALL NOT start the section expanded. The section SHALL remain available with a workspace folder open so a person can expand it. On startup, the extension SHALL call `getVariantsAdoption` for the first workspace folder. It SHALL expand that section without focusing it and without moving focus when the result is `active` or `detected` and `variant.autoExpand` is not `false`. `variant.autoExpand` defaults to expanding in those two cases. When the result is `none`, startup SHALL NOT expand the section, including when `variant.autoExpand` is `true`. The extension SHALL NOT collapse a section the person has expanded. It SHALL list every variant record of the project of the first workspace folder and SHALL always include a row titled `main`. When the library returns no `main` record, that row SHALL still appear, in state `down`, and SHALL NOT be implodable. The `main` row SHALL be the first variant row, after the UI server item when that item exists, and `variant.sort` SHALL NOT move it. Each variant row SHALL use its slug as the label. A row SHALL show the icon of `The phase emoji is the row icon` and, as description, the uptime when the record has one. The tooltip SHALL name the state in words, the mode, the URL, the worktree, and whether implode would succeed. The state SHALL follow the rules of `variant-ui/variants-view`: `watching`, `up`, or `down`. The icon square SHALL be filled with `#3C3C3C` in a dark or high-contrast theme, `#D4D4D4` in a light theme, and `#C4C4C4` in a high-contrast light theme, and SHALL have no outline. A `watching` or `up` row SHALL show a green filled circle, the character 🟢, after the slug and SHALL NOT set a file-decoration color. A `down` row SHALL show no such circle. The slug SHALL stay the normal text color. The tooltip SHALL still name the state. With no config file the view SHALL show an introduction that variants are not initialized in this workspace, listing no variant rows, and that introduction SHALL include a button labelled `Onboard` that runs `variant.onboardingInit`.

#### Scenario: Default presentation

- **WHEN** a workspace with a `variants.yaml` is opened for the first time and `variant.autoExpand` is not `false`
- **THEN** the Variant Worktrees section is present in the Explorer and expanded
- **AND** the section is not focused and focus stays where it was

#### Scenario: Expanded again on startup

- **WHEN** the editor starts with the section collapsed, a `variants.yaml` is found, and `variant.autoExpand` is not `false`
- **THEN** the section is expanded
- **AND** the section is not focused and the editor keeps focus

#### Scenario: Auto-expand turned off

- **WHEN** the editor starts with `variant.autoExpand` set to `false`
- **THEN** the extension leaves the section as it was

#### Scenario: Detected adoption expands

- **WHEN** no config file is found, adoption is `detected`, and `variant.autoExpand` is not `false`
- **THEN** the section is expanded
- **AND** the section is not focused and the editor keeps focus

#### Scenario: No adoption does not auto-expand

- **WHEN** adoption is `none` and `variant.autoExpand` is `true`
- **THEN** startup does not expand the section
- **AND** startup does not focus the section

#### Scenario: Three states, three icons

- **WHEN** the project has a watching, an up, and a down variant and none of them has a phase emoji
- **THEN** the watching row and the up row show the monochrome variant mark centered in a gray square and a green filled circle after the slug, the down row shows that mark in the same square and no circle, no slug is recolored, and their tooltips name `watching`, `up`, and `down`

#### Scenario: Uptime in description

- **WHEN** a record has `uptimeSeconds: 3700`
- **THEN** its item description is `1h 1m`

#### Scenario: No configuration

- **WHEN** no `variants.yaml` or `variants.yml` is found for the workspace folder
- **THEN** the view shows an introduction that variants are not initialized, a button `Onboard`, and no variant rows

#### Scenario: Onboard opens the dialog

- **WHEN** a person presses `Onboard` in that introduction
- **THEN** the initialization dialog of `variant.onboardingInit` shows in the section

#### Scenario: Main is always first

- **WHEN** the records are `zeta`, `main`, and `alpha` and `variant.sort` is `name-desc`
- **THEN** the variant rows are `main`, `zeta`, `alpha`

#### Scenario: Main with no state file

- **WHEN** a config file is found and the library returns only `demo`
- **THEN** the rows are `main` then `demo`, and `main` is `down` and not implodable

#### Scenario: No folder

- **WHEN** no workspace folder is open
- **THEN** the view is not shown

### Requirement: Inline actions

Each variant row's run control SHALL be an inline action of the native tree, and so SHALL its implode control when the row is not `main`. The host shows an inline action while the pointer is over the row or the row is selected. The run control SHALL be the play icon with tooltip `variant watch` when the state is `down`, and SHALL start a detached watch. The extension log SHALL name that activity `watch`. The run control SHALL be a square stop icon when the state is `watching` or `up`, and SHALL bring the variant down. Exactly one of those two controls SHALL be shown. When the record has a URL, the row SHALL show an Open url control immediately left of that run control, with the same external-link icon as the section header's Open Variants in Browser. A row with no URL SHALL show no Open url control. Activating Open url without Alt SHALL open that URL in the external browser and SHALL NOT open an editor tab. The tooltip SHALL be `Open url in external browser`. While Alt is held, the tooltip SHALL be `Open url in Cursor browser`, and activating Open url SHALL open that URL in a Cursor browser tab and SHALL NOT open the external browser. The button tooltip SHALL NOT depend on which row is under the pointer. The row tooltip SHALL still name the URL. Play, stop, and implode SHALL run with the row's slug and with the row's directory as the working directory: the variant's worktree, or the main checkout when the row is `main`. The panel's watch, down, and implode SHALL use that same slug and directory. When the workspace folder is the variant root, these actions SHALL NOT use that folder as the working directory. The implode control SHALL be an explosion icon and SHALL be the rightmost of these inline controls. The `main` row SHALL show no implode control. Every other row SHALL show the explosion. It SHALL be enabled when `implodeClean` is not false. When `implodeClean` is false, the control SHALL be a muted explosion whose tooltip is its title, because a disabled inline command is omitted. The enabled tooltip SHALL say implode would succeed. The muted tooltip SHALL say implode would fail. An enabled implode SHALL first ask for confirmation in a modal dialog that names the variant and SHALL call `implode` only when the person accepts. A muted implode SHALL NOT open that dialog. Activating it SHALL write the implode report for that slug, the same text `variant implode` prints including its ANSI color, to the extension output, which shows those colors, and SHALL then show a non-modal notification whose text is ``Clean implode failed, do you want to `--force`?`` and whose buttons are `Cancel` and `Force`. Producing that report SHALL NOT remove the worktree and SHALL NOT call `implode`. Choosing `Cancel` or dismissing the notification SHALL NOT call `implode`. Choosing `Force` SHALL call `implode` with force and SHALL NOT open the clean-implode modal. The context menu SHALL add show output (opens the record's `log` file in an editor, enabled when it has one), open URL (when the record has one), open the panel, and open the web page. A failing action SHALL show its error message as a non-modal error notification and record that failure, with the message, in the extension log. A failure of watch, down, or implode, including an implode started with force, SHALL show that error message in that notification. Every action SHALL be recorded in that log when it starts and when it finishes, with the slug it applies to, and the lines the action itself reports SHALL be recorded there too. A cancelled implode, including `Cancel` or a dismissal of the force notification, SHALL be recorded as cancelled and SHALL NOT be recorded as finished. While an action runs, the row SHALL show a progress indicator and SHALL offer no inline action. After a watch this view started has returned, and until that watch is confirmed up, the row SHALL show a loading icon (`loading~spin`) instead of the phase or fallback icon, including any green dot. Confirmation SHALL be asynchronous and SHALL NOT block the tree. The watch is up when every watch that has both a URL and a `ready` path has a live pid and an HTTP GET of that URL joined with that watch's `ready` path has returned status 200. The extension SHALL check each such URL once a second until that last 200 arrives or a pid that check needs is gone. `ready` starts with `/` and the join keeps one slash, so `http://host:port` and `/index.html` become `http://host:port/index.html`. On the first check of a watch the extension log SHALL record a debug line `[watch] {name} URL try {url}`, where `{name}` is the watch key and `{url}` is the joined URL. On the first status 200 of that watch the extension log SHALL record a debug line `[watch] {name} URL 200 {url}`. A later check SHALL NOT record another try line or another 200 line for that watch. The first time the last of those watches returns 200 after this view started the watch, the extension SHALL open the row URL in the external browser once, and SHALL NOT open it again until the watch has been down and this view has started it again. A variant that already returns 200 for every such watch when the view loads SHALL NOT be opened. When a pid that check needs is gone before its GET returns 200, the row SHALL leave the loading icon and show the down or stale state it already shows for a dead process. A variant with no watch that has both a URL and a `ready` path SHALL keep the existing pid-alive state, SHALL NOT be fetched, and SHALL NOT be opened by this check. The extension SHALL NOT invent `/health`. When this extension starts a watch, the default output mode SHALL be `tty` if any enabled extension has a description containing both `log` and `ansi`, ignoring case, and `no-tty` otherwise. A watch that sets `output.mode` SHALL keep that mode.

#### Scenario: Play

- **WHEN** a person presses play on the `demo` row in state `down`, that row's URL is `http://demo.vw.localhost:62100`, and the watch `ready` path is `/index.html`
- **THEN** a detached watch of `demo` starts with working directory of that row, the row shows the loading icon, and the tree still lists the other rows while `GET http://demo.vw.localhost:62100/index.html` has not returned

#### Scenario: Ready path confirms the watch

- **WHEN** that watch's pid is alive and `GET http://demo.vw.localhost:62100/index.html` returns 200
- **THEN** the row shows its phase or fallback icon and a green filled circle after the slug, and the external browser opens `http://demo.vw.localhost:62100` once

#### Scenario: Already up is not opened

- **WHEN** the view loads and `demo` already has a live pid and the GET of its URL joined with `ready` returns 200
- **THEN** the row shows its phase or fallback icon and a green filled circle after the slug, and the external browser is not opened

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

- **WHEN** a `down` row has URL `http://demo.vw.localhost:62100`
- **THEN** Open url is the inline control immediately left of play

#### Scenario: Open url left of stop

- **WHEN** a `watching` row has a URL
- **THEN** Open url is the inline control immediately left of stop

#### Scenario: No url

- **WHEN** a row has no URL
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
- **THEN** the row shows its phase or fallback icon and a green filled circle after the slug, and the external browser opens the row URL once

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

## REMOVED Requirements

### Requirement: The phase emoji leads the row label

**Reason**: The emoji moves from the front of the label to the row icon, drawn at 50% saturation.
**Migration**: Read the icon. The label is the slug, with the database-only suffix when the worktree is gone.

## ADDED Requirements

### Requirement: The phase emoji is the row icon

A row whose record has a `phaseEmoji` SHALL use that emoji as its icon, drawn at 50% saturation and centered inside the icon square with a 2px inset (1pt). Each default phase emoji SHALL use its own anchor so the painted bitmap, not the em square, is centered. An emoji with no measured anchor SHALL stay on the center of the em square. The emoji SHALL NOT be put in the label. The label SHALL be the slug, and a `dbOnly` suffix SHALL still follow the slug. A row without a `phaseEmoji` SHALL use the monochrome variant mark `vw-mini-icon.svg` as its icon, centered in that same square with a 2px inset (1pt) and painted so it reads on the fill (`#E6E6E6` in a dark theme, `#FFFFFF` in high contrast, `#333333` in a light theme, `#292929` in high-contrast light), and SHALL show the slug alone as its label. The square SHALL be filled with `#3C3C3C` in a dark or high-contrast theme, `#D4D4D4` in a light theme, and `#C4C4C4` in a high-contrast light theme, and SHALL have no outline. A change of color theme SHALL rewrite that square without a reload. A `watching` or `up` row SHALL show a green filled circle after the slug, the character 🟢, and SHALL NOT set a file-decoration color, so the slug stays the normal text color. A `down` row, including a stale record, SHALL show no circle. These icon rules apply to every variant row, including `main`. The tooltip SHALL name the spec phase besides the run state when the record has a phase. Sorting and the rule that `main` comes first SHALL use the slug, not the label. A change of `phaseEmoji` while the view is open SHALL update the icon without a reload. While the row shows the loading icon, that icon SHALL replace the phase or fallback icon and the row SHALL show no green circle.

#### Scenario: Emoji is the icon

- **WHEN** the record of `demo` has `phaseEmoji: 🔨`, `phase: iterate`, and state `down`
- **THEN** the label is `demo`, the icon is the 🔨 emoji at 50% saturation centered in a gray square with no outline, the row shows no green circle, and the tooltip names `iterate`

#### Scenario: Running dot on the phase icon

- **WHEN** the record of `demo` has `phaseEmoji: 🔨` and state `watching`, and the record of `other` has `phaseEmoji: 🔨` and state `up`
- **THEN** both icons are that emoji at 50% saturation centered in a gray square, both rows show a green filled circle after the slug, neither decoration sets a color, and both labels are the slug alone

#### Scenario: Dark and light fills

- **WHEN** the color theme is dark, and then light
- **THEN** the square fill is `#3C3C3C` in the dark theme and `#D4D4D4` in the light theme, and the fallback mark is `#E6E6E6` then `#333333`

#### Scenario: No phase

- **WHEN** a record has no `phaseEmoji` and state `down`
- **THEN** the label is the slug, the icon is `vw-mini-icon.svg` centered in a gray square, and the row shows no green circle

#### Scenario: No phase and running

- **WHEN** a record has no `phaseEmoji` and state `up`
- **THEN** the icon is `vw-mini-icon.svg` centered in a gray square and the row shows a green filled circle after the slug without recoloring it

#### Scenario: Database only

- **WHEN** the record of `demo` is database-only and has `phaseEmoji: ▶️`
- **THEN** the label is the slug plus the database-only suffix, and the icon is that emoji

#### Scenario: Sorting by slug

- **WHEN** the records `zeta` with 🟢 and `alpha` with 🔨 are listed with `variant.sort` `name-asc`
- **THEN** the rows are `alpha` then `zeta` and neither label contains an emoji

#### Scenario: Update

- **WHEN** a phase is recorded for `demo` while the view is open
- **THEN** the icon of the `demo` row shows the new emoji without a reload and the label stays `demo`

#### Scenario: Loading replaces the icon

- **WHEN** play has started on `demo` and the ready check has not finished
- **THEN** the row shows the loading icon and does not show the phase emoji or the green circle
