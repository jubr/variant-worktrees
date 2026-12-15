## ADDED Requirements

### Requirement: --chat-phase and its phases are completed

The generated scripts for `zsh`, `bash`, and `fish` SHALL offer the global option `--chat-phase` for every library command (the lifecycle and basic commands) and SHALL complete the eight phases (`start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup`, `wrapup-done`) as its value. They SHALL NOT offer it for `chat`, `ui`, `mcp` or `completions`, which ignore it. The values are rendered from the same model as the flags, so a phase added to the phases of `variant chat phase` is completed without another edit.

#### Scenario: Flag on a lifecycle command

- **WHEN** a user completes `variant create --` in a shell that loaded the script
- **THEN** `--chat-phase` is among the offered flags

#### Scenario: Phases after the flag

- **WHEN** a user completes `variant create --chat-phase st`
- **THEN** `start` and `start-done` are offered

#### Scenario: Not on chat

- **WHEN** a user completes `variant chat --`
- **THEN** `--chat-phase` is not offered
