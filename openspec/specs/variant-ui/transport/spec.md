# variant-ui/transport Specification

## Purpose

The contract between the variants React app and whatever hosts it, so the same app runs in an editor webview and in a browser tab and behaves the same in both.

## Requirements

### Requirement: Host contract

The app SHALL get everything from a transport supplied by its host: the current set of variant records, notice of every change to that set, a connection state, the actions `watch(slug)`, `down(slug)`, `implode(slug, confirm)` and `showOutput(slug)`, and a log follow. `followLog(slug)` SHALL deliver the current text of that variant's log and then each later addition, with ANSI sequences intact, until `unfollowLog()` or until a follow of another slug replaces it. A follow of a variant with no log SHALL deliver no text and SHALL NOT fail the row. Only one follow SHALL be active. The app SHALL NOT use any other channel. An action SHALL settle with success or with an error message. The app SHALL run unchanged over any transport that satisfies this contract.

#### Scenario: Same app, two hosts

- **WHEN** the same records are supplied by an editor-message transport and by an HTTP transport
- **THEN** the app renders the same rows and the same controls

#### Scenario: Action error

- **WHEN** an action settles with the error `Variant demo is not merged into main`
- **THEN** the app shows that message on the row of the variant and keeps the row's previous state

#### Scenario: Records change

- **WHEN** the transport notifies a new set of records
- **THEN** the app shows the new set without a reload

#### Scenario: Follow delivers the tail and a later line

- **WHEN** the app follows `demo` and the log later gains a line
- **THEN** the app receives the text from before that line and then the new line, ANSI sequences included

#### Scenario: No log does not fail the row

- **WHEN** the app follows a variant that has no log
- **THEN** it receives no text and the row shows no error

#### Scenario: A new follow replaces the old one

- **WHEN** the app follows `demo` and then follows `other`
- **THEN** later lines of `demo` are not delivered

### Requirement: Connection state

The transport SHALL report `connected`, `connecting` or `disconnected`. While `disconnected`, the app SHALL keep the last records visible, mark them as stale, and disable every action. When the transport reconnects, the app SHALL replace the records with the transport's current set and enable the actions again.

#### Scenario: Server goes away

- **WHEN** the HTTP transport loses its event stream
- **THEN** the rows stay visible, a "disconnected" notice shows, and play, stop and implode are disabled

#### Scenario: Reconnect

- **WHEN** the event stream returns
- **THEN** the notice disappears and the rows show the current records
