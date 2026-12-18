# variant-ui/variants-view Specification

## Purpose

What the variants React app shows for each variant and how play, stop and implode behave per state, in the editor panel and in the browser.

## Requirements

### Requirement: Variant rows and states

The app SHALL list every variant record, one row each, with the slug, a state icon with a text label, the shown URL when the row has one, and the uptime when the record has one. The shown URL SHALL be the `url` of the first watch other than `variant-ui` whose `alive` is true, in the order of the record's watches. A URL whose watch is not alive SHALL NOT be shown. The orders are `name-asc`, `name-desc`, `created-asc`, `created-desc`, `changed-asc` and `changed-desc`. A host that reports none SHALL be treated as `name-asc`. `name` compares slugs, `created` compares `createdMs` and `changed` compares `changedMs`. A missing time SHALL sort as older than every known time. Ascending SHALL be smaller first. An equal key SHALL break the tie by slug ascending. A record whose slug is `main` SHALL be labelled `main` and SHALL stay the first variant row regardless of that order. The UI server row stays above the variants. The app SHALL NOT invent a `main` row when the records do not include one. The state SHALL be `watching` when `mode` is `watch` and a watch is alive, `up` when `mode` is `up` and a watch is alive, and `down` otherwise, which includes a recorded mode whose processes are all dead (the row then also says the record is stale). `down` SHALL use a hollow dot, `watching` SHALL use a filled green dot, and `up` SHALL use an icon of a different shape. The text label SHALL name the state, so the green fill is not the only signal. With no records the app SHALL show an empty state that names `variant create`.

#### Scenario: Watching row

- **WHEN** a record has `mode: watch` and a live watch, a URL and `uptimeSeconds: 125`
- **THEN** its row shows a filled green dot, the label `watching`, the URL and `2m 5s`

#### Scenario: Up row

- **WHEN** a record has `mode: up` and a live watch
- **THEN** its row shows the up icon, a different shape from the hollow and filled dots, and the label `up`

#### Scenario: Down row

- **WHEN** a record has no `mode`
- **THEN** its row shows a hollow dot and the label `down` and no URL

#### Scenario: Dead processes

- **WHEN** a record has `mode: watch` and every watch has `alive: false`
- **THEN** its row shows the down state and says the record is stale

#### Scenario: Stale url stays hidden

- **WHEN** a record has `mode: watch` and watch `fe` has `alive: false` and `url: http://demo.vw.localhost:62060`
- **THEN** the row does not show `http://demo.vw.localhost:62060`

#### Scenario: Alive watch wins over a dead one

- **WHEN** watch `be` has `alive: false` and a URL, and watch `fe` has `alive: true` and `url: http://demo.vw.localhost:62060`
- **THEN** the row shows `http://demo.vw.localhost:62060` and does not show the URL of `be`

#### Scenario: Ordering

- **WHEN** the records are `zeta`, `main` and `alpha` and the host reports no sort
- **THEN** the rows are `main`, `alpha`, `zeta`

#### Scenario: Changed descending

- **WHEN** the host reports `changed-desc` and `old` has `changedMs` earlier than `new`
- **THEN** `new` is listed before `old`, and `main` is listed before both when it is present

#### Scenario: No main record

- **WHEN** the records are `zeta` and `alpha` and the host reports no sort
- **THEN** the rows are `alpha`, `zeta` and there is no `main` row

#### Scenario: No variants

- **WHEN** the set of records is empty
- **THEN** the app shows the empty state and no rows

### Requirement: Controls per state

Each row SHALL always show its run control. Each row other than `main` SHALL always show its implode control. The run control SHALL be the play icon, with accessible name and tooltip `variant watch` plus the slug, when the state is `down`, and it SHALL start a watch. The run control SHALL be a square stop icon when the state is `watching` or `up`, and it SHALL bring the variant down. Exactly one of those two SHALL be shown. The implode control SHALL use an explosion icon and SHALL be the rightmost of these controls. The `main` row SHALL show no implode control. Every other row SHALL show the explosion. It SHALL be enabled when `implodeClean` is not false. It SHALL be muted and disabled when `implodeClean` is false, and its tooltip SHALL remain available while the pointer is over it. The enabled accessible name SHALL say implode would succeed. The muted accessible name SHALL say implode would fail, so the muting is not the only signal. A muted implode control SHALL NOT open the confirmation and SHALL NOT call `implode`. While an action of a row is pending, all controls of that row SHALL be disabled and the row SHALL show a busy indicator. Every control SHALL have an accessible name and be operable by keyboard.

#### Scenario: Down variant

- **WHEN** a clean row other than `main` is `down`
- **THEN** play and the explosion control are shown and enabled, and stop is not shown

#### Scenario: Watching variant

- **WHEN** a clean row other than `main` is `watching`
- **THEN** the square stop and the explosion control are shown and enabled, and play is not shown

#### Scenario: Up variant

- **WHEN** a clean row other than `main` is `up`
- **THEN** the square stop and the explosion control are shown and enabled, and play is not shown

#### Scenario: Main has no implode

- **WHEN** the row is `main`
- **THEN** it shows no implode control

#### Scenario: Dirty implode icon

- **WHEN** `demo` has `implodeClean` false
- **THEN** its explosion control is the rightmost control, muted and disabled, and its accessible name says implode would fail

#### Scenario: Clean implode icon

- **WHEN** `demo` has no `implodeClean` or `implodeClean` true
- **THEN** its explosion control is enabled and not muted, and its accessible name says implode would succeed

#### Scenario: Disabled implode does nothing

- **WHEN** the muted explosion control of a row with `implodeClean` false is pressed
- **THEN** no confirmation opens and `implode` is not called

#### Scenario: Pending action

- **WHEN** play was pressed on `demo` and has not settled
- **THEN** every control of `demo` is disabled and a busy indicator shows, and other rows are unaffected

### Requirement: Implode confirmation

Pressing implode SHALL open a confirmation that names the variant and says its database target, its worktree, and its branch are removed. The app SHALL call `implode` with `confirm: true` only after the person accepts, and SHALL do nothing when the person cancels or dismisses it. The call SHALL NOT pass a branch choice, so the implode default applies.

#### Scenario: Accepted

- **WHEN** implode is pressed on `demo` and the person accepts
- **THEN** `implode("demo", true)` is called

#### Scenario: Confirmation names the branch

- **WHEN** implode is pressed on `demo`
- **THEN** the confirmation says the branch of `demo` is removed

#### Scenario: Cancelled

- **WHEN** implode is pressed on `demo` and the person cancels
- **THEN** no action is called

### Requirement: UI server row

When the `main` record has a watch `variant-ui` that is alive, the app SHALL show it as a separate row above the variants, in the same columns as a variant row, with that watch's URL in the url column. Activating that URL SHALL load it in the content pane and SHALL NOT navigate the variants page. The row SHALL have a stop control when the app is hosted outside the server it describes. A page served by that server SHALL show no stop control on its own row. A `variant-ui` watch that is not alive SHALL NOT be shown as this row.

#### Scenario: Shown in the editor

- **WHEN** the editor panel receives a `main` record with a live `variant-ui` watch at `http://ui.vw.localhost:62100`
- **THEN** a row for it shows that URL, and activating the URL loads it in the content pane without navigating the variants page
- **AND** the row has a stop control

#### Scenario: Shown in its own page

- **WHEN** the page served by that server shows the same record
- **THEN** the row shows the URL and no stop control

#### Scenario: Dead UI server is omitted

- **WHEN** `variant-ui` has `alive: false` and a stored URL
- **THEN** the app shows no UI server row and does not show that URL

### Requirement: Output and theming

Each row SHALL offer a show-output action that is enabled when the record has a `log`. Activating it SHALL call `showOutput` with the slug and SHALL follow that variant's log in the log pane. The app SHALL NOT show the log in a dialog. The app SHALL take its colours and fonts from the editor theme variables when the host provides them and otherwise follow the browser's light or dark preference, and text SHALL remain readable in both.

#### Scenario: Output available

- **WHEN** a record has `log: /work/_v-demo/variants.watch.log`
- **THEN** show-output is enabled and calls `showOutput("demo")`
- **AND** the log pane follows `demo`

#### Scenario: No log

- **WHEN** a record has no `log`
- **THEN** show-output is disabled

#### Scenario: No dialog

- **WHEN** show-output is activated for `demo`
- **THEN** no dialog is open

#### Scenario: Browser dark preference

- **WHEN** the page runs in a browser that prefers a dark scheme and no editor theme variables exist
- **THEN** it renders with a dark palette

### Requirement: The phase emoji leads the row

A row whose variant has a `phaseEmoji` SHALL show it as the first character of the row. When the list is expanded, one space and the slug follow (`🧪 demo`). When the list is collapsed, the initials follow and the slug is not shown. The emoji's tooltip SHALL name the spec phase (`phase`). A row without a phase emoji SHALL show the slug alone when the list is expanded, and the initials alone when the list is collapsed. The accessible name of the row SHALL stay the slug, and the emoji SHALL be hidden from assistive technology because the spec phase is named by the tooltip text. The order of rows SHALL use the slug.

#### Scenario: Emoji before the slug

- **WHEN** a record has `slug: demo`, `phase: iterate-done` and `phaseEmoji: 🧪` and the list is expanded
- **THEN** the text of its row begins with `🧪 demo`
- **AND** the emoji's tooltip is `iterate-done`

#### Scenario: Accessible name is the slug

- **WHEN** the same row is looked up by accessible name
- **THEN** its name is `demo`

#### Scenario: No phase

- **WHEN** a record has no `phaseEmoji` and the list is expanded
- **THEN** the row shows `demo` alone

#### Scenario: Collapsed row keeps the emoji and drops the slug

- **WHEN** a record has `slug: vscode-tree-settings`, `phaseEmoji: 🧪` and the list is collapsed
- **THEN** the row shows `🧪` and `vts`
- **AND** it does not show `vscode-tree-settings`

#### Scenario: Update

- **WHEN** the host delivers a new set where `demo` has another `phaseEmoji`
- **THEN** the row shows the new emoji

### Requirement: List columns

The expanded list SHALL be a left-aligned table of four columns, in this order: name, state, buttons, url. The name cell SHALL hold the phase emoji when the row has one, the slug, and the schema names when the record has them. The state cell SHALL hold the state icon, the state label, the stale note when the record is stale, and the uptime when the record has one. The buttons cell SHALL hold the run control, the show-output control, and the implode control, in that order. The implode control of every row other than `main` SHALL share one horizontal position, and the `main` row SHALL leave that position empty. The url cell SHALL hold the shown URL, or the figure dash `‒` (U+2012) when the row has no shown URL. The figure dash SHALL NOT be a link. Columns SHALL NOT overlap.

#### Scenario: Four columns

- **WHEN** the expanded list shows `demo` in state `watching` with shown URL `http://demo.vw.localhost:62060` and `uptimeSeconds: 125`
- **THEN** the name cell shows `demo`, the state cell shows `watching` and `2m 5s`, the buttons cell shows stop, show-output and implode, and the url cell shows `http://demo.vw.localhost:62060`

#### Scenario: Missing url is a figure dash

- **WHEN** an expanded row has no shown URL
- **THEN** its url cell is `‒` and is not a link

#### Scenario: Main leaves the implode slot empty

- **WHEN** the expanded list shows `main` and `demo`
- **THEN** `demo`'s implode control lines up with an empty implode slot on `main`, and the url cells of both rows share one column

### Requirement: List pane chrome

The list SHALL sit in a pane of its own. Expanded, that pane SHALL show the product icon and the version of the variants app at the top left, and a collapse button at the top right. The product icon SHALL be the same 32×32 artwork as the page favicon. The collapse button's accessible name SHALL be `Collapse variants`. Collapsed, the pane SHALL show the mini icon and an expand button whose accessible name is `Expand variants`, and its width SHALL be the minimum that fits that icon and the initials. The collapsed header SHALL NOT show the version. The initials of a slug SHALL be the abbreviation derived for a directory of that name: words split at every character that is not a letter or digit and at every lowercase-to-uppercase boundary, the first letter or digit of each word, lowercased. A slug with no letter or digit SHALL show `app`. `vscode-tree-settings` is `vts`, `main` is `m`, and `moreStuff` is `ms`. A collapsed row whose state is `watching` or `up` and which has a shown URL SHALL underline those initials. Activating that underlined row SHALL load the shown URL in the content pane and SHALL follow that variant's log. A collapsed row with no shown URL SHALL NOT be underlined, and activating it SHALL NOT load a frame. Activating the shown URL of an expanded row SHALL do the same as activating an underlined collapsed row, and SHALL NOT navigate the variants page.

#### Scenario: Collapse and expand

- **WHEN** a person activates `Collapse variants` and then `Expand variants`
- **THEN** the list first shows initials at the minimum width and then shows the four columns again

#### Scenario: Version sits with the product icon

- **WHEN** the list is expanded
- **THEN** the header shows the version of the variants app beside the product icon

#### Scenario: Collapsed header hides the version

- **WHEN** the list is collapsed
- **THEN** the header shows the mini icon and does not show the version

#### Scenario: Initials

- **WHEN** the list is collapsed and a row's slug is `vscode-tree-settings`
- **THEN** the row shows `vts`

#### Scenario: Initials follow the project abbreviation

- **WHEN** the list is collapsed and a row's slug is `moreStuff`
- **THEN** the row shows `ms`

#### Scenario: Nothing to abbreviate

- **WHEN** the list is collapsed and a row's slug is `___`
- **THEN** the row shows `app`

#### Scenario: Underlined running row opens the frame

- **WHEN** the list is collapsed and `demo` is `watching` with shown URL `http://demo.vw.localhost:62060`
- **THEN** the initials `d` are underlined
- **AND** activating the row loads `http://demo.vw.localhost:62060` in the content pane and follows the log of `demo`
- **AND** the variants page stays put

#### Scenario: Down row is not underlined

- **WHEN** the list is collapsed and `demo` is `down`
- **THEN** its initials are not underlined
- **AND** activating the row does not load a frame

#### Scenario: Expanded url opens the frame

- **WHEN** a person activates the shown URL of an expanded `watching` row
- **THEN** the content pane loads that URL, the log pane follows that variant, and the variants page stays put

### Requirement: Content frame

The content pane SHALL show the URL activated from the list in a frame. The frame's accessible name SHALL include the slug of that variant. Replacing the selection SHALL point the frame at the new URL. Before any URL is activated the content pane SHALL have no frame.

#### Scenario: Frame follows the activated url

- **WHEN** a person activates `http://demo.vw.localhost:62060` for `demo` and then the shown URL of `other`
- **THEN** the frame shows `other`'s URL and its accessible name includes `other`

#### Scenario: Nothing selected

- **WHEN** the app has just loaded and no URL has been activated
- **THEN** the content pane has no frame

### Requirement: Watch log pane

The log pane SHALL follow the variant selected by a shown-URL activation or by show-output. It SHALL show the log text the host has delivered, including text that arrives later, with ANSI SGR color, bold, dim, italic, underline and reset rendered and with the escape sequences themselves not shown. A filter field SHALL sit at the top right of the pane, with accessible name `Filter log`. A query SHALL hide every line whose text, with ANSI sequences removed, does not contain the query, ignoring case. An empty query SHALL show every line. The filter SHALL NOT stop the follow. While the end of the log is in view, text that arrives SHALL keep the end in view. While the person has scrolled away from the end, the position SHALL stay until the end is in view again. A selected variant with no log text SHALL leave the pane empty of log text. The filter field SHALL still be shown.

#### Scenario: Later lines appear

- **WHEN** the log pane follows `demo` and the host then delivers another line
- **THEN** that line is shown with the earlier text

#### Scenario: ANSI color

- **WHEN** a delivered line contains a green SGR sequence, the word `ready`, and a reset
- **THEN** `ready` is shown in green
- **AND** the escape sequences are not shown as text

#### Scenario: Filter

- **WHEN** the log contains the lines `listening` and `error: port` and the person types `ERR` in `Filter log`
- **THEN** `error: port` is shown and `listening` is not
- **AND** clearing the field shows both lines

#### Scenario: Scrolled away

- **WHEN** the person has scrolled away from the end and another line arrives
- **THEN** the pane does not jump to the end

### Requirement: Pane grippers

The list pane, the content pane and the log pane SHALL each be resizable by a gripper. One gripper SHALL sit between the list and the right-hand stack, and one between the content pane and the log pane. Each gripper SHALL have an accessible name and SHALL move by pointer and by keyboard. The expanded list width, whether the list is collapsed, and the content/log split SHALL persist in `localStorage` and SHALL be restored on reload in the same origin. The content/log split SHALL be half and half until a person moves that gripper. When exactly one of the content pane and the log pane has content, the empty pane SHALL be 10 percent of their combined height and the other 90 percent, and the stored split SHALL NOT apply. Content in the content pane SHALL mean a frame is showing a URL. Content in the log pane SHALL mean at least one character of log text. The filter field SHALL NOT count as content. When both panes have content, or neither does, the stored split SHALL apply. Collapsing the list SHALL keep the stored expanded width and SHALL use the collapsed minimum width until the list is expanded again.

#### Scenario: Reload keeps the sizes

- **WHEN** a person widens the list, moves the content/log gripper, collapses the list, and reloads the page
- **THEN** the list is collapsed
- **AND** expanding it restores the widened width
- **AND** the content/log split is the one the person moved to

#### Scenario: One pane empty

- **WHEN** a frame is showing a URL and the log pane has no log text
- **THEN** the log pane is 10 percent of the right-hand stack and the content pane is 90 percent

#### Scenario: Log only

- **WHEN** the log pane has log text and no frame is showing
- **THEN** the content pane is 10 percent and the log pane is 90 percent

#### Scenario: Both filled use the stored split

- **WHEN** both panes have content and the stored split gives the content pane 40 percent
- **THEN** the content pane is 40 percent of the right-hand stack
