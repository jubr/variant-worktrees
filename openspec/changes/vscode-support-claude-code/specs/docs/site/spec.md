## MODIFIED Requirements

### Requirement: MCP tools have a heading each

The MCP server page SHALL group its tools under the second-level sections *Basic commands*, *Lifecycle commands*, and *Chat*, in that order, and SHALL NOT use a second-level heading *Available tools*. *Basic commands* SHALL hold `variant_bootstrap`, `variant_init`, `variant_config`, `variant_list` and `variant_status` as third-level headings, in that order. *Lifecycle commands* SHALL hold `variant_create`, `variant_provision`, `variant_up`, `variant_watch`, `variant_down`, `variant_deprovision` and `variant_implode` as third-level headings, in that order. That membership and order of *Basic commands* and *Lifecycle commands* SHALL match the Commands page: the same commands, with `variant ` written as `variant_`. *Chat* SHALL hold `variant_chat_phase` as its only third-level heading. Each tool section under *Basic commands* and *Lifecycle commands* SHALL link to the section of the same command in Commands (`variant_init` to `/guide/commands#variant-init`), with the link text ``variant <command>``, SHALL state only what differs from that command, and SHALL show a table of the parameters the tool takes. The `variant_chat_phase` section SHALL link to ``variant chat`` on the CLI page (`/guide/cli#variant-chat`), SHALL state that the caller passes the chat id, that the tool call does not include it, that the tool does not read `CURSOR_CONVERSATION_ID` or `CLAUDE_CODE_SESSION_ID`, and SHALL show a table of the parameters the tool takes. Arguments a tool fixes itself SHALL NOT be in the table. The page SHALL NOT have a Testing section.

#### Scenario: One heading per registered tool

- **WHEN** the second-level headings of the built MCP page are listed
- **THEN** *Basic commands* precedes *Lifecycle commands*
- **AND** *Chat* follows *Lifecycle commands*
- **AND** none is named Available tools
- **AND** the third-level headings below Basic commands are `variant_bootstrap`, `variant_init`, `variant_config`, `variant_list`, `variant_status`
- **AND** the third-level headings below Lifecycle commands are `variant_create`, `variant_provision`, `variant_up`, `variant_watch`, `variant_down`, `variant_deprovision`, `variant_implode`
- **AND** the third-level headings below Chat are `variant_chat_phase`

#### Scenario: No Testing section

- **WHEN** the headings of the built MCP page are listed
- **THEN** none is named Testing

#### Scenario: Each tool links to Core and lists its parameters

- **WHEN** the section of a tool under Basic commands or Lifecycle commands in the built MCP page is read
- **THEN** it links to the Commands heading of the command of that name, and the link text is `variant <name>`
- **AND** its table has one row per argument the tool takes
- **AND** the table has no row for an argument the tool fixes

#### Scenario: Chat phase links to the CLI page and names the chat id source

- **WHEN** the `variant_chat_phase` section of the built MCP page is read
- **THEN** it links to `/guide/cli#variant-chat` and the link text is `variant chat`
- **AND** the parameter rows are `slug`, `phase`, `chatId`, `title`, `editor`
- **AND** `phase` and `chatId` carry the mandatory mark
- **AND** `slug`, `title` and `editor` do not
- **AND** the `chatId` description tells the caller to pass the unchanged output of `printenv CURSOR_CONVERSATION_ID` and says the tool call does not include the chat id
