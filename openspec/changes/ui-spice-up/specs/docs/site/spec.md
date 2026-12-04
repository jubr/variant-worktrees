## MODIFIED Requirements

### Requirement: Extension page

An Extension page, the first page of the VSCode / Cursor group, SHALL document the behavior of the VS Code extension: the Variants view and panel, onboarding, the MCP server it registers, and the chat renamer it embeds. It SHALL say that the panel has a variants list, a content frame and a watch log, and that a variant URL is shown only while that watch is running.

#### Scenario: Extension page documents the editor

- **WHEN** the built Extension page is read
- **THEN** it mentions the Variants view, Onboarding, the registered MCP server and the chat renamer

#### Scenario: Panel layout

- **WHEN** the built Extension page is read
- **THEN** it mentions the variants list, the content frame and the watch log
- **AND** it says a URL is shown only while the watch is running

## ADDED Requirements

### Requirement: variant ui describes the browser page

The `variant ui` section of the CLI page SHALL say that the browser page shows the product favicon, a variants list, a content frame and a watch log.

#### Scenario: CLI page names the browser layout

- **WHEN** the `variant ui` section of the built CLI page is read
- **THEN** it mentions the favicon, the variants list, the content frame and the watch log
