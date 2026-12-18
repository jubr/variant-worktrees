# variant-vscode/variants-tree Specification

## Purpose

The Variants view in the Explorer sidebar: a native tree that lists variants with their state and offers play, stop and implode inline.

## Requirements

### Requirement: Variants view in the Explorer

The extension SHALL contribute a view titled `Variant Worktrees` to the Explorer container. The contribution SHALL NOT start the section expanded. The section SHALL remain available with a workspace folder open so a person can expand it. On startup, the extension SHALL call `getVariantsAdoption` for the first workspace folder. It SHALL expand that section without focusing it and without moving focus when the result is `active` or `detected` and `variant.autoExpand` is not `false`. `variant.autoExpand` defaults to expanding in those two cases. When the result is `none`, startup SHALL NOT expand the section, including when `variant.autoExpand` is `true`. The extension SHALL NOT collapse a section the person has expanded. It SHALL list every variant record of the project of the first workspace folder and SHALL always include a row titled `main`. When the library returns no `main` record, that row SHALL still appear, in state `down`, and SHALL NOT be implodable. The `main` row SHALL be the first variant row, after the UI server item when that item exists, and `variant.sort` SHALL NOT move it. Each variant row SHALL use its slug as the label. A row SHALL show the icon of `The phase emoji is the row icon` and, as description, the uptime when the record has one. The tooltip SHALL name the state in words, the mode, the URL, the worktree, and whether implode would succeed. The state SHALL follow the rules of `variant-ui/variants-view`: `watching`, `up`, or `down`. The icon square SHALL be filled with `#3C3C3C` in a dark or high-contrast theme, `#D4D4D4` in a light theme, and `#C4C4C4` in a high-contrast light theme, and SHALL have no outline. A `watching` or `up` row SHALL show a green filled circle, the character 🟢, after the slug and SHALL NOT set a file-decoration color. A `down` row SHALL show no such circle. The slug SHALL stay the normal text color. The tooltip SHALL still name the state. With no config file the view SHALL show the introduction `Variant Worktrees is not initialized in this workspace.` as its `viewsWelcome` content, listing no variant rows, and that introduction SHALL include a button labelled `Onboard` that runs `variant.onboardingInit`. That introduction SHALL NOT show the extension icon. The introduction SHALL name the product `Variant Worktrees` and SHALL NOT call the product `Variant` or `variants`.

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
- **THEN** the view shows `Variant Worktrees is not initialized in this workspace.`, a button `Onboard`, and no variant rows
- **AND** that welcome shows no extension icon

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

### Requirement: Sort order

The view title SHALL show a Sort menu immediately to the left of Open in external browser. The menu SHALL offer `name-asc`, `name-desc`, `created-asc`, `created-desc`, `changed-asc`, and `changed-desc`, labelled `Name (A→Z)`, `Name (Z→A)`, `Created (old→new)`, `Created (new→old)`, `Changed (old→new)`, and `Changed (new→old)`. The Sort control's tooltip SHALL name the selected label, for example `Sort: Created (new→old)`. The menu SHALL show a check on the selected item and on no other item. Choosing one SHALL store it in the setting `variant.sort`, which defaults to `name-asc`, and the same setting changed from the Settings editor SHALL reorder the view. `name` orders by slug. `created` orders by `createdMs` and `changed` by `changedMs`. A missing time SHALL sort as older than every known time. Ascending SHALL be smaller first. An equal key SHALL break the tie by slug ascending. This order SHALL apply to every variant except `main`, which stays first. The UI server item SHALL stay above the variants.

#### Scenario: Default order

- **WHEN** `variant.sort` is unset and the variants are `zeta`, `main`, and `alpha`
- **THEN** the rows are `main`, `alpha`, `zeta`

#### Scenario: Menu placement

- **WHEN** the view title menu is read
- **THEN** the Sort menu is in the navigation group ahead of Open in external browser

#### Scenario: Changed descending

- **WHEN** `variant.sort` is `changed-desc` and `old` was modified before `new`
- **THEN** `new` is listed before `old`, and `main` is listed before both when it is present

#### Scenario: Setting from the menu

- **WHEN** a person chooses `Created (old→new)` in the Sort menu
- **THEN** `variant.sort` becomes `created-asc` and the rows reorder

#### Scenario: Tooltip names the selection

- **WHEN** `variant.sort` is `created-desc`
- **THEN** the Sort control's tooltip is `Sort: Created (new→old)`

#### Scenario: Check on the selected item

- **WHEN** the Sort menu is opened and `variant.sort` is `name-asc`
- **THEN** `Name (A→Z)` has a check before it and the other five labels do not

### Requirement: Title launch

The Explorer **Variant Worktrees** section and the activity-bar **Variant Worktrees** tree SHALL each show one title launch control, immediately to the right of Sort, and SHALL NOT show separate title buttons for the panel and for the external browser. The control's icon SHALL be the external-link icon and its title SHALL be `Open in external browser`. The control SHALL have an alternate titled `Open Variants panel`. With Alt not held, the tooltip SHALL be two lines. The first line SHALL be `Open in external browser`. The second line SHALL be the host's Alt modifier label in brackets, then a space, then `Open Variants panel`. On macOS that second line SHALL be `[⌥] Open Variants panel`. Activating the control without Alt SHALL open the URL of the UI server of the project, with its token, in the external browser, and SHALL NOT open the Variants panel and SHALL NOT open an editor tab. When no UI server runs, activating the control without Alt SHALL start that server in the extension host, without running the `variant` command, and SHALL then open the new server's URL with its token. Stopping a server this extension started SHALL close it and SHALL NOT signal the extension host. `variant ui --stop`, while the extension hosts the server, SHALL NOT signal the extension host. While Alt is held, the tooltip SHALL be `Open Variants panel`, the icon SHALL be the panel icon, and activating the control SHALL open the Variants panel and SHALL NOT open the external browser. That panel opening SHALL NOT depend on a UI server.

#### Scenario: One launch control

- **WHEN** the title actions of either Variant Worktrees tree are read
- **THEN** one launch control is present and there is no separate title button for the panel and no separate title button for the external browser

#### Scenario: External browser

- **WHEN** a person activates the launch control without Alt and the UI server is running
- **THEN** the external browser opens the server URL with its token and the Variants panel does not open

#### Scenario: Resting tooltip

- **WHEN** a person points at the launch control without holding Alt
- **THEN** the tooltip's first line is `Open in external browser` and its second line is the host's bracketed Alt modifier label followed by `Open Variants panel`
- **AND** on macOS that second line is `[⌥] Open Variants panel`

#### Scenario: Panel while Alt is held

- **WHEN** a person holds Alt and activates the launch control, whether or not a UI server is running
- **THEN** the tooltip is `Open Variants panel`, the icon is the panel icon, the Variants panel opens, and the external browser does not open

#### Scenario: No server

- **WHEN** no UI server runs and a person activates the launch control without Alt
- **THEN** the extension starts the UI server in the extension host without running the `variant` command, and the external browser opens the new server's URL with its token

#### Scenario: Stop does not signal the extension host

- **WHEN** this extension started the UI server and a person stops that server from the tree
- **THEN** the server closes and the extension host process is not signaled

#### Scenario: CLI stop leaves the extension host alone

- **WHEN** this extension hosts the UI server and `variant ui --stop` runs
- **THEN** the extension host process is not signaled

### Requirement: Settings gear

The same two view titles SHALL show a gear icon as the rightmost title action, immediately to the right of the launch control. Activating it without Alt SHALL open the editor Settings with the search query `@ext:jubr.variant-worktrees`, listing the settings of the Variant Worktrees extension. It SHALL NOT open a browser and SHALL NOT require a UI server. The gear SHALL have an alternate. While Alt is held, the icon SHALL be the output icon, the tooltip SHALL be `Variant: Show Logs`, and activating the control SHALL run `variant.showLogs` and SHALL NOT open the Settings. The alternate SHALL NOT depend on a UI server or on the row under the pointer.

#### Scenario: Rightmost gear

- **WHEN** the title actions of either Variant Worktrees tree are read
- **THEN** the gear is the last title action and the launch control is the action immediately before it

#### Scenario: Filtered settings

- **WHEN** a person activates the gear
- **THEN** the editor Settings opens with the search query `@ext:jubr.variant-worktrees`

#### Scenario: No server needed

- **WHEN** no UI server runs and a person activates the gear
- **THEN** the editor Settings still opens with that query and no browser opens

#### Scenario: Logs while Alt is held

- **WHEN** a person holds Alt (Option on macOS) and activates the gear of either tree, whether or not a UI server runs
- **THEN** the icon is the output icon, the tooltip is `Variant: Show Logs`, the Output panel shows the `Variant Worktrees` channel, and the Settings do not open

#### Scenario: Gear returns on release

- **WHEN** a person releases Alt
- **THEN** the control is the gear with the tooltip `Variant Worktrees settings` again

### Requirement: Show logs command

The extension SHALL contribute a command titled `Variant: Show Logs` with id `variant.showLogs` and the output icon. It SHALL be listed in the command palette whenever the extension is active, with or without a workspace folder. Running it SHALL show the Output panel with the **Variant Worktrees** log channel selected, the channel the extension writes its own and the library's log events to, also when the panel is hidden or shows another channel. It SHALL NOT create a second channel and SHALL NOT clear the channel. It SHALL NOT open a file, a browser, or the Settings. Running it again while that channel is shown SHALL leave it shown and SHALL NOT fail. Where the extension runs outside an editor host, running it SHALL do nothing and SHALL NOT fail.

#### Scenario: Palette

- **WHEN** a person opens the command palette and types `Variant: Show Logs`
- **THEN** the command is listed and running it shows the Output panel on the `Variant Worktrees` channel

#### Scenario: Another channel was shown

- **WHEN** the Output panel shows another channel and the command runs
- **THEN** the Output panel shows the `Variant Worktrees` channel

#### Scenario: No second channel

- **WHEN** the command runs twice
- **THEN** exactly one `Variant Worktrees` log channel exists and the earlier lines are still in it

#### Scenario: Run from another place

- **WHEN** any other contribution or extension runs `variant.showLogs` through the command API
- **THEN** the `Variant Worktrees` channel is shown without arguments

### Requirement: UI server item

When the `main` record has a `variant-ui` watch, the view SHALL show an item for it above the variants, labelled `UI server`, with the URL as description, an open-in-browser action and a stop action that stops that server.

#### Scenario: Server item

- **WHEN** the UI server runs at `http://ui.vw.localhost:62100`
- **THEN** the view shows a `UI server` item with that URL, and its stop action ends the server

#### Scenario: No server

- **WHEN** no `variant-ui` watch is recorded
- **THEN** the view shows no `UI server` item

### Requirement: Live updates

The view SHALL update from the state subscription of the library without polling of its own, so a change made by the CLI, an agent over MCP or another editor window shows in the view within five seconds.

#### Scenario: Started elsewhere

- **WHEN** `variant watch` runs in a terminal for `demo` while the view is open
- **THEN** the `demo` item changes to `watching` within five seconds

### Requirement: Host requirement

The extension SHALL declare that it needs VS Code 1.101 or a host built on a Node.js runtime of 22.13 or newer, because the library reads sqlite databases through `node:sqlite`. A host older than that SHALL NOT activate the extension.

#### Scenario: Declared engine

- **WHEN** the extension manifest is read
- **THEN** `engines.vscode` is `^1.101.0` and `@types/vscode` is not newer than that

### Requirement: Create variant

The view title SHALL show a command titled `Create variant`, with the add icon, in the navigation group immediately to the left of Sort. Activating it SHALL open an input box created with `createInputBox` whose title is `Create variant`. Accepting a slug SHALL run `create` with that slug. When `create` finishes, the section SHALL reload its rows and SHALL list the new variant. An empty value SHALL be rejected in the input and SHALL NOT run `create`. Dismissing the input SHALL NOT run `create` and SHALL leave the list unchanged.

#### Scenario: Button placement

- **WHEN** the view title menu is read
- **THEN** Create variant is in the navigation group immediately ahead of Sort

#### Scenario: Accept creates and reloads

- **WHEN** a person accepts `demo` in the Create variant input
- **THEN** `create` runs for `demo` and the section lists `demo` without a manual refresh

#### Scenario: Empty value

- **WHEN** a person accepts an empty value in the Create variant input
- **THEN** the input rejects it and `create` does not run

#### Scenario: Dismiss

- **WHEN** a person dismisses the Create variant input
- **THEN** `create` does not run and the list is unchanged

### Requirement: Variants tree on the activity bar

The extension SHALL contribute a view container titled `Variant` to the activity bar. Its icon SHALL be `vw-mini-icon.svg`, and the packaged extension SHALL contain that file. That container SHALL hold one tree view, titled `Variant Worktrees`. The host SHALL categorize that view's focus command with the container title, so the command palette shows `Variant: Focus on Variant Worktrees View` and SHALL NOT show `Variant Worktrees: Focus on Variant Worktrees View`. The view SHALL be available whenever a workspace folder is open, including while the Explorer section shows the onboarding dialog, and SHALL NOT be shown when no workspace folder is open. It SHALL list the same rows, in the same order, with the same icons, descriptions, and tooltips as the Explorer **Variant Worktrees** tree. It SHALL show the same welcome content, the same title actions, and the same item actions. A change to the list or to a row SHALL appear in both views. An action started from either view SHALL run once and update both. Pressing `Onboard` in the activity-bar view SHALL open the initialization dialog in the Explorer section and SHALL NOT replace the activity-bar view with that dialog. Startup SHALL NOT focus this activity-bar container, including when it expands the Explorer section. The extension SHALL NOT contribute a Variant Worktrees container to the panel area that holds the terminal. The webview opened by **Variant: Open Variants Panel** SHALL remain a separate surface.

#### Scenario: Activity bar container beside the Explorer

- **WHEN** a workspace folder is open
- **THEN** the activity bar has a view container titled `Variant` whose icon is `vw-mini-icon.svg` and whose tree is titled `Variant Worktrees`
- **AND** the Explorer still has its Variant Worktrees section

#### Scenario: Focus command prefix

- **WHEN** the command palette lists the activity-bar view's focus command
- **THEN** the command is `Variant: Focus on Variant Worktrees View`

#### Scenario: Same rows

- **WHEN** the project lists `main` and `demo`
- **THEN** the activity-bar view lists `main` then `demo`, the same order as the Explorer section

#### Scenario: Action from the activity bar view

- **WHEN** a person presses play on `demo` in the activity-bar view while `demo` is `down`
- **THEN** one detached watch of `demo` starts
- **AND** both the activity-bar view and the Explorer section show `demo` as `watching`

#### Scenario: Same welcome

- **WHEN** no `variants.yaml` or `variants.yml` is found for the workspace folder
- **THEN** the activity-bar view shows the same introduction and `Onboard` button as the Explorer section, and no variant rows

#### Scenario: Onboard from the activity bar view

- **WHEN** a person presses `Onboard` in the activity-bar view
- **THEN** the initialization dialog shows in the Explorer section
- **AND** the activity-bar view does not show that dialog

#### Scenario: Onboarding leaves the activity bar view

- **WHEN** the Explorer section is showing the onboarding dialog
- **THEN** the activity-bar view still shows the variants tree or its introduction

#### Scenario: Startup does not select the activity bar container

- **WHEN** startup expands the Explorer section because adoption is `active` and `variant.autoExpand` is not `false`
- **THEN** the editor keeps focus
- **AND** the activity-bar container is not focused

#### Scenario: No folder

- **WHEN** no workspace folder is open
- **THEN** the activity-bar view is not shown

### Requirement: Welcome when no variants exist

When `variant.noVariants` is set, the Explorer **Variant Worktrees** view and the activity-bar view SHALL keep that text as `viewsWelcome` and SHALL show `Variant Worktrees is not initialized, but no worktrees have been created yet.` and a button labelled `Onboard` that runs `variant.create`. They SHALL list no variant rows. That welcome SHALL NOT show the extension icon. That button SHALL open the same Create variant input as the view title's Create variant command. It SHALL NOT run `variant.onboardingInit`.

#### Scenario: Empty welcome

- **WHEN** `variant.noVariants` is set
- **THEN** both views show `Variant Worktrees is not initialized, but no worktrees have been created yet.`, a button `Onboard`, and no variant rows
- **AND** that welcome does not show the extension icon beside the sentence

#### Scenario: Onboard opens Create variant

- **WHEN** a person presses `Onboard` in that welcome
- **THEN** the Create variant input opens
- **AND** `variant.onboardingInit` does not run

### Requirement: Unreachable database in the trees

When the library reports that the configured database cannot be contacted, the Explorer **Variant Worktrees** tree and the activity-bar **Variant Worktrees** tree SHALL keep their variant rows, including `main`. They SHALL show a row above those variants whose label is `Database unreachable`, with a warning icon, a description that names the database and the host, and a tooltip that is the contact warning. The label, description, and tooltip SHALL NOT contain a SQL statement or `Failed query`. The row SHALL disappear when the database can be contacted again. A read that fails for another reason SHALL still be shown as it is today.

#### Scenario: Rows stay, warning leads

- **WHEN** variant `demo` has a state file and the configured database `app` at host `127.0.0.1` cannot be contacted
- **THEN** both trees list `Database unreachable` first, then the variant rows including `main` and `demo`
- **AND** the warning row's description contains `app` and `127.0.0.1`, and its tooltip does not contain `SELECT`

#### Scenario: Warning row leaves

- **WHEN** the database can be contacted again
- **THEN** neither tree shows `Database unreachable`

### Requirement: One warning notification

When the configured database becomes unreachable, the editor SHALL show one non-modal warning notification whose text is the contact warning. Further refreshes while it stays unreachable SHALL NOT show another. After contact returns, a later loss of contact SHALL show one notification again. The notification SHALL NOT contain a SQL statement.

#### Scenario: Once per outage

- **WHEN** the database cannot be contacted and the tree refreshes three times before contact returns
- **THEN** one warning notification is shown, and its text does not contain `SELECT`

#### Scenario: A new outage notifies again

- **WHEN** contact returns and is then lost again
- **THEN** a second warning notification is shown

### Requirement: Library logs on the Variant Worktrees channel

The extension SHALL write each library log event to the existing **Variant Worktrees** log channel at the same level: `trace` as trace, `debug` as debug, `info` as info, `warn` as warning, and `error` as error. It SHALL NOT open a second channel for those events.

#### Scenario: Contact warning reaches the channel

- **WHEN** the library emits the database contact warning
- **THEN** the **Variant Worktrees** log channel receives it as a warning
- **AND** no other log channel is created for it

### Requirement: Implode modal names the branch

The native implode confirmation SHALL name the variant and SHALL say that the database target, the worktree, and the branch are removed. Accepting it SHALL call `implode` without a branch choice, so the implode default applies.

#### Scenario: Modal names the branch

- **WHEN** a person presses the explosion control on a clean `demo`
- **THEN** the modal detail says the branch of `demo` is removed

### Requirement: Active file selects its variant

The Explorer **Variant Worktrees** tree and the activity-bar **Variant Worktrees** tree SHALL select the variant row whose directory contains the active text editor's file. The directory of `main` SHALL be the main checkout. The directory of every other variant row SHALL be that variant's worktree. A file matches a directory when its path is that directory or a path inside it, and a directory that is only a string prefix of a sibling path SHALL NOT match. When more than one directory matches, the longest directory SHALL win. The selection SHALL run when the active text editor changes, when the editor window gains focus, when the trees are created while a text editor is already active, and when the row list changes while that file stays active. The selection SHALL highlight that row and SHALL NOT move keyboard focus. It SHALL NOT focus the Explorer section or the activity-bar container. A tree that is not visible SHALL NOT be made visible for this selection, and a collapsed Explorer section SHALL NOT be expanded for it. When such a tree becomes visible, it SHALL select the row the active file matches, still without moving keyboard focus. The UI server item and the Database unreachable row SHALL NOT be selected because of a file path. A file that matches no variant directory SHALL clear the selection in each visible tree and SHALL NOT move keyboard focus. An active editor that is not a file SHALL leave the current selection unchanged. A cursor move inside the same file SHALL NOT change the selection. Focus leaving the text editor without another file becoming active SHALL NOT change the selection. A selection the person makes by hand SHALL remain until one of the runs above selects a row or clears the selection because the file matches no variant directory.

#### Scenario: File in a worktree

- **WHEN** the active editor's file is `/work/_v-demo/src/a.ts` and `demo`'s worktree is `/work/_v-demo`
- **THEN** each visible Variant Worktrees tree selects the `demo` row
- **AND** the editor keeps keyboard focus

#### Scenario: File in the main checkout

- **WHEN** the active editor's file is `/work/app/src/a.ts` and the main checkout is `/work/app`
- **THEN** each visible Variant Worktrees tree selects the `main` row
- **AND** the editor keeps keyboard focus

#### Scenario: Longer worktree wins

- **WHEN** the main checkout is `/work`, `demo`'s worktree is `/work/_v-demo`, and the active file is `/work/_v-demo/src/a.ts`
- **THEN** each visible tree selects `demo`
- **AND** it does not select `main`

#### Scenario: Sibling path is not the worktree

- **WHEN** `demo`'s worktree is `/work/_v-demo`, the main checkout is `/work/app`, and the active file is `/work/_v-demo-extra/a.ts`
- **THEN** the trees do not select `demo`

#### Scenario: Active editor changes

- **WHEN** the active editor changes from a file in the main checkout to `/work/_v-demo/src/a.ts`
- **THEN** each visible tree selects `demo`

#### Scenario: Window gains focus

- **WHEN** the editor window gains focus and the active file is `/work/_v-demo/src/a.ts`
- **THEN** each visible tree selects `demo`
- **AND** the editor keeps keyboard focus

#### Scenario: Already active when the trees exist

- **WHEN** the trees are created and the active file is already `/work/_v-demo/src/a.ts`
- **THEN** each visible tree selects `demo` without waiting for another focus change
- **AND** the editor keeps keyboard focus

#### Scenario: Row appears while the file stays active

- **WHEN** the active file is `/work/_v-demo/src/a.ts` and the `demo` row is absent, then that row is listed
- **THEN** each visible tree selects `demo`

#### Scenario: Hidden tree stays hidden

- **WHEN** the activity-bar tree is not visible and the active file is `/work/_v-demo/src/a.ts`
- **THEN** the activity-bar container is not focused and that tree is not shown
- **AND** when that tree becomes visible it selects `demo` without taking keyboard focus

#### Scenario: Collapsed section stays collapsed

- **WHEN** the Explorer section is collapsed and the active file is `/work/_v-demo/src/a.ts`
- **THEN** the section stays collapsed and is not focused

#### Scenario: Startup select does not take focus

- **WHEN** startup creates the trees, the Explorer section expands because adoption is `active`, and the active file is `/work/_v-demo/src/a.ts`
- **THEN** the visible Explorer tree selects `demo`
- **AND** the editor keeps focus
- **AND** the activity-bar container is not focused

#### Scenario: File outside every variant

- **WHEN** `demo` is selected and the active editor changes to `/other/notes.txt`, which is in no variant directory
- **THEN** each visible tree selects nothing
- **AND** the editor keeps keyboard focus

#### Scenario: Editor is not a file

- **WHEN** `demo` is selected and the active editor is not a file
- **THEN** `demo` stays selected

#### Scenario: Cursor moves in the same file

- **WHEN** `demo` is selected for `/work/_v-demo/src/a.ts` and the cursor moves inside that file
- **THEN** `demo` stays selected
- **AND** neither tree takes keyboard focus

#### Scenario: Focus leaves the text editor

- **WHEN** `demo` is selected and focus moves to the terminal without another file becoming active
- **THEN** `demo` stays selected

#### Scenario: Hand selection holds

- **WHEN** the trees have selected `demo` for the active file and the person selects `alpha` without changing that file
- **THEN** `alpha` stays selected
- **AND** when the active editor then changes to a file in `/work/_v-demo`, each visible tree selects `demo`

#### Scenario: UI server is not the file's row

- **WHEN** the UI server item is shown and the active file is in the main checkout
- **THEN** each visible tree selects `main`
- **AND** it does not select the UI server item

### Requirement: Actions read the current configuration

Play, stop and implode, and the panel's watch, down and implode, SHALL run on the `variants.yaml` of their working directory as it is when the action starts. A `variants.yaml` that was created or changed since the previous action in that directory, by `variant init`, by the configuration migration, or by hand, SHALL be read by the next action without reloading the editor window. An unchanged file SHALL NOT be read again for every action.

#### Scenario: Watches added after the first use

- **WHEN** a person presses play on `main` while `variants.yaml` has no watch with a `watch` command, adds `watch: npm run watch` to a watch in that file, and presses play again
- **THEN** the second play starts that watch
- **AND** the editor window was not reloaded

#### Scenario: Init then play

- **WHEN** the Variants view has loaded a folder without `variants.yaml`, the onboarding runs `init`, and a person then presses play on `main`
- **THEN** the watches of the written `variants.yaml` start

#### Scenario: Unchanged file

- **WHEN** two actions run in the same directory and `variants.yaml` did not change between them
- **THEN** the second action reuses what the first one loaded

### Requirement: The phase emoji is the row icon

A row whose record has a `phaseEmoji` SHALL use that emoji as its icon, drawn at 50% saturation inside the icon square with a 2px inset (1pt). Every such emoji SHALL use one text anchor: `x` 8, `y` 8.5, `text-anchor` middle, `dominant-baseline` central, and `font-size` 12. A variation selector SHALL NOT change that anchor. The emoji SHALL NOT be put in the label. The label SHALL be the slug, and a `dbOnly` suffix SHALL still follow the slug. A row without a `phaseEmoji` SHALL use the monochrome variant mark `vw-mini-icon.svg` as its icon, centered in that same square with a 2px inset (1pt) and painted so it reads on the fill (`#E6E6E6` in a dark theme, `#FFFFFF` in high contrast, `#333333` in a light theme, `#292929` in high-contrast light), and SHALL show the slug alone as its label. The square SHALL be filled with `#3C3C3C` in a dark or high-contrast theme, `#D4D4D4` in a light theme, and `#C4C4C4` in a high-contrast light theme, and SHALL have no outline. A change of color theme SHALL rewrite that square without a reload. A `watching` or `up` row SHALL show a green filled circle after the slug, the character 🟢, and SHALL NOT set a file-decoration color, so the slug stays the normal text color. A `down` row, including a stale record, SHALL show no circle. These icon rules apply to every variant row, including `main`. The tooltip SHALL name the spec phase besides the run state when the record has a phase. Sorting and the rule that `main` comes first SHALL use the slug, not the label. A change of `phaseEmoji` while the view is open SHALL update the icon without a reload. While the row shows the loading icon, that icon SHALL replace the phase or fallback icon and the row SHALL show no green circle.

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

#### Scenario: One anchor

- **WHEN** the icon document is produced for ▶️, for ▶, for 🔨, and for an emoji that is not a default phase emoji
- **THEN** each document places that text at `x` 8 and `y` 8.5, with `text-anchor` middle, `dominant-baseline` central, and `font-size` 12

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
