## MODIFIED Requirements

### Requirement: Variants panel

The command `Variant: Open Variants Panel` SHALL open one webview panel that renders the variants app and wires it to the extension through the editor-message transport, so the panel shows the same records, the same `variant.sort` order and runs the same actions as the Variants view. Changing `variant.sort` while the panel is open SHALL reorder it. Running the command again SHALL reveal the existing panel. The webview SHALL load only scripts and styles from the extension's own files, under a content security policy with a per-load nonce, and SHALL use the editor theme variables. The policy SHALL allow frames to load `http` and `https` URLs and SHALL NOT allow the page's scripts to connect to other origins. Closing the panel SHALL end its subscription and SHALL stop any log follow the panel started.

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
- **AND** it stops reading a log it was following

## ADDED Requirements

### Requirement: Panel log follow

While the webview follows a variant's log, the extension SHALL read that variant's log file and post the current tail and then each later addition to the webview, with ANSI sequences intact. A variant with no log SHALL produce no text and SHALL NOT be reported as a failed action. Following another slug SHALL stop the previous read. Closing the panel SHALL stop the read.

#### Scenario: Tail and a later line

- **WHEN** the webview follows `demo` and the log file then gains a line
- **THEN** the webview receives the tail from before that line and then the new line

#### Scenario: No log file

- **WHEN** the webview follows a variant that has no log
- **THEN** the webview receives no log text and no error notification

#### Scenario: Close stops the read

- **WHEN** the panel is closed while it follows `demo`
- **THEN** the extension stops reading that log
