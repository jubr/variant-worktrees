# variant-vscode/variants-panel Specification

## Purpose

An editor panel that shows the variants React app in a webview, and a command that opens the web page of a running UI server.

## Requirements

### Requirement: Variants panel

The command `Variant: Open Variants Panel` SHALL open one webview panel that renders the variants app and wires it to the extension through the editor-message transport, so the panel shows the same records, the same `variant.sort` order and runs the same actions as the Variants view. Changing `variant.sort` while the panel is open SHALL reorder it. Running the command again SHALL reveal the existing panel. The webview SHALL load only scripts and styles from the extension's own files, under a content security policy with a per-load nonce, and SHALL use the editor theme variables. The policy SHALL allow frames to load `http` and `https` URLs and SHALL NOT allow the page's scripts to connect to other origins. Closing the panel SHALL end its subscription and SHALL stop delivery of the log to the webview. It SHALL NOT dispose the output channel `Variant Worktrees - <slug>`.

#### Scenario: Open

- **WHEN** the command runs
- **THEN** a panel opens that lists the same variants as the Variants view

#### Scenario: Reveal instead of duplicate

- **WHEN** the command runs while the panel is open
- **THEN** that panel is revealed and no second panel opens

#### Scenario: Sort follows the setting

- **WHEN** `variant.sort` changes to `name-desc` while the panel is open
- **THEN** the panel lists the variants in that order

#### Scenario: Same actions

- **WHEN** a person presses play in the panel on `demo`
- **THEN** a detached watch of `demo` starts and both the panel and the Variants view show `watching`

#### Scenario: Restricted content

- **WHEN** the panel's HTML is generated
- **THEN** it has a content security policy that allows scripts only with the nonce and only from the extension's own files
- **AND** that policy allows frames from `http` and `https` URLs
- **AND** that policy does not allow connections to other origins

#### Scenario: Close

- **WHEN** the panel is closed
- **THEN** its state subscription ends
- **AND** the webview receives no further log lines
- **AND** the output channel `Variant Worktrees - demo` stays

### Requirement: Open the web page

The command `Variant: Open Variants in Browser` SHALL open the URL of the UI server of the project, with its token, in the external browser. When no server runs, it SHALL start one in the extension host, without running the `variant` command, and SHALL then open that server's URL with its token. Stopping a server this extension started SHALL close it and SHALL NOT signal the extension host.

#### Scenario: Server running

- **WHEN** the UI server is alive and the command runs
- **THEN** the external browser opens its URL with the token

#### Scenario: No server

- **WHEN** no UI server runs and the command runs
- **THEN** the extension starts the UI server in the extension host without running the `variant` command, and the external browser opens the new server's URL with its token

#### Scenario: Stopping from the view

- **WHEN** a person presses stop on the `variant-ui` row in the panel and this extension started that server
- **THEN** the server closes, the row disappears, and the extension host process is not signaled

### Requirement: Panel actions end with @ui

A lifecycle action the panel starts SHALL write its channel lines so each ends with ` @ui`. A line the action reports SHALL end the same way. The text SHALL NOT contain ` [ui]`. The panel SHALL NOT also send a socket log request for those lines.

#### Scenario: Play from the panel

- **WHEN** a person presses play in the panel on `demo`
- **THEN** the channel lines for that action end with ` @ui`
- **AND** none of them contain ` [ui]`

### Requirement: Panel log follow

While the webview follows a variant's log, the extension SHALL deliver the current tail and then each later addition from the same read that feeds the output channel `Variant Worktrees - <slug>`, with ANSI sequences intact. A variant with no log SHALL produce no text and SHALL NOT be reported as a failed action. Following another slug SHALL stop delivery of the previous slug to the webview and SHALL leave that slug's output channel in place. Closing the panel SHALL stop delivery to the webview and SHALL NOT dispose the channel.

#### Scenario: Tail and a later line

- **WHEN** the webview follows `demo` and the log file then gains a line
- **THEN** the webview receives the tail from before that line and then the new line

#### Scenario: Another slug leaves the channel

- **WHEN** the webview follows `demo` and then follows `other`
- **THEN** later lines of `demo` are not delivered to the webview
- **AND** the output channel `Variant Worktrees - demo` stays

#### Scenario: No log file

- **WHEN** the webview follows a variant that has no log
- **THEN** the webview receives no log text and no error notification

#### Scenario: Close stops delivery

- **WHEN** the panel is closed while it follows `demo` and the log file then gains a line
- **THEN** the webview does not receive that line
- **AND** the output channel `Variant Worktrees - demo` does receive it
