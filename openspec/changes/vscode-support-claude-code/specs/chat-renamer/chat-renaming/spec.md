## MODIFIED Requirements

### Requirement: Title event trigger

With setting `trigger` equal to `titleEvent` (the default), the renamer SHALL listen for Cursor's chat catalog title change event when the host provides it. On the first title event of a chat it SHALL read that chat's first prompt from Cursor's on-disk store and rename the chat when the prompt holds a rename request. Later title events of the same chat SHALL be ignored. A malformed request SHALL be logged and SHALL NOT rename. When the host does not provide that event and is not Cursor (such as VS Code), the renamer SHALL NOT fail its trigger setup, SHALL NOT show a warning, SHALL log one `info` line that the Cursor title event is not available, and SHALL leave the Cursor trigger off; the Claude Code source (`chat-renamer/claude-code-renaming`) SHALL NOT be affected. A Cursor build that lacks the event is a failure: the setup SHALL log an `error` and show a warning message, as before, and the Claude Code source SHALL still run.

#### Scenario: Pattern prompt renames a new chat

- **WHEN** a chat is created with the first prompt `/vw-spec-start abc` and Cursor reports its title
- **THEN** the chat is renamed `abc`

#### Scenario: Later title change is ignored

- **WHEN** the same chat reports a second title
- **THEN** no rename happens

#### Scenario: Host without the event

- **WHEN** the extension starts in VS Code, where `cursor.onDidChangeAgentHostSessionCatalogTitle` does not exist
- **THEN** no warning message is shown and nothing is logged above `info` for the missing event
- **AND** the setup resolves and the Claude Code source runs

#### Scenario: Cursor build without the event

- **WHEN** the extension starts in Cursor and `cursor.onDidChangeAgentHostSessionCatalogTitle` does not exist
- **THEN** one `error` line is logged and one warning message names the missing event
