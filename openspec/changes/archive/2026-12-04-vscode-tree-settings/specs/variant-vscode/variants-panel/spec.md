## MODIFIED Requirements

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
