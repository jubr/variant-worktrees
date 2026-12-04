## MODIFIED Requirements

### Requirement: One stdio server for the first workspace folder

When the extension activates with at least one workspace folder and the host offers a registration API, it SHALL register one stdio MCP server. On Cursor the registered name SHALL be `mcp`. The command SHALL be the editor executable. The arguments SHALL be the bundled script `dist/mcp.mjs` inside the extension, then `--cwd`, then the filesystem path of the first workspace folder. The environment override SHALL be `ELECTRON_RUN_AS_NODE` set to `1` and SHALL contain no other variables. A further workspace folder SHALL NOT add another server. Registration SHALL NOT create or edit an `mcp.json` file.

#### Scenario: Cursor receives one server

- **WHEN** the extension activates with workspace folders `/repo` and `/other` and the Cursor registration function exists
- **THEN** that function is called once with name `mcp`, command the editor executable, arguments ending in `dist/mcp.mjs`, `--cwd`, and `/repo`, and environment `{ ELECTRON_RUN_AS_NODE: "1" }`

#### Scenario: No configuration file is written

- **WHEN** the extension activates in a workspace that has no `mcp.json`
- **THEN** the server is still registered and no `mcp.json` is created

### Requirement: Cursor is the only registration on Cursor

When `vscode.cursor.mcp.registerServer` is a function, the extension SHALL register with that function and SHALL NOT call `vscode.lm.registerMcpServerDefinitionProvider`. When that Cursor registration happened, deactivation SHALL call `vscode.cursor.mcp.unregisterServer` with `mcp`.

#### Scenario: Cursor skips the VS Code provider

- **WHEN** the extension activates with a workspace folder and `vscode.cursor.mcp.registerServer` is a function
- **THEN** `registerServer` is called once and `registerMcpServerDefinitionProvider` is not called

#### Scenario: Deactivate drops the Cursor server

- **WHEN** the extension registered the Cursor server and then deactivates
- **THEN** `unregisterServer` is called with `mcp`
