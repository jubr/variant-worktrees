## MODIFIED Requirements

### Requirement: Static app

`GET /` and every other path outside `/api` SHALL serve the built variants app, with `index.html` for paths that are not files. The served `index.html` SHALL link a 32×32 icon and a 16×16 icon as the page's favicons, and those files SHALL be the same artwork as the docs site's favicons of those sizes. Responses for the app SHALL carry a content security policy that allows scripts and styles only from the server itself and that allows frames to load `http` and `https` URLs. The policy SHALL NOT allow scripts from other origins.

#### Scenario: Index

- **WHEN** a client with a valid token requests `/`
- **THEN** the response is the app's `index.html`

#### Scenario: Client route

- **WHEN** a client requests `/variants/demo`
- **THEN** the response is the app's `index.html`

#### Scenario: Favicon

- **WHEN** a client requests the icon paths linked from `index.html`
- **THEN** each response is the PNG of that size, the same artwork as the docs favicon of that size

#### Scenario: Policy

- **WHEN** the app is served
- **THEN** the response has a `Content-Security-Policy` header that denies scripts from other origins
- **AND** the header allows frames from `http` and `https` URLs

## ADDED Requirements

### Requirement: Log follow

`GET /api/variants/<slug>/log/follow` SHALL stream the variant's log as server-sent events. The first event SHALL be the current tail, at most the last 2000 lines, and each later event SHALL be text appended to the log after that, with ANSI sequences unchanged. A comment line SHALL be sent every 15 seconds while the stream is open. A variant without a log SHALL answer 404 and send no event. The one-shot `GET /api/variants/<slug>/log` SHALL stay as it is.

#### Scenario: Tail then a new line

- **WHEN** a client opens `/api/variants/demo/log/follow` and the log later gains a line
- **THEN** the first event is the tail from before that line and a later event is the new line

#### Scenario: ANSI is preserved

- **WHEN** the log contains an SGR sequence
- **THEN** that sequence is in the event bytes

#### Scenario: No log

- **WHEN** `demo` has no log and a client opens `/api/variants/demo/log/follow`
- **THEN** the response is 404

#### Scenario: One-shot tail is unchanged

- **WHEN** a client requests `GET /api/variants/demo/log?lines=50`
- **THEN** the body is the last 50 lines, as the log tail requirement says

### Requirement: Browser actions log as ui

When the server runs `watch`, `down`, or `implode`, it SHALL send three kinds of line to the editor socket as `log` requests: an info line naming the action when it starts, each line the action reports, and an info line naming the action finished or, when it fails, that it failed. Each request SHALL have origin `ui`, level `info`, and the variant's slug. A missing socket or a failed write SHALL NOT fail the action and SHALL NOT change its HTTP result. The lines SHALL NOT be discarded on the server by an empty callback.

#### Scenario: Reported line is marked

- **WHEN** the server starts a watch of `demo`, the action reports `nothing was started`, and the editor socket is listening
- **THEN** the socket receives a log request with origin `ui`, level `info`, message `nothing was started`, and slug `demo`
- **AND** it also receives a start line `watch` and a finish line `watch finished`, both with origin `ui` and slug `demo`

#### Scenario: Missing socket still runs the action

- **WHEN** the server starts a watch of `demo` and no editor socket is listening
- **THEN** the watch still starts and the response is 200
