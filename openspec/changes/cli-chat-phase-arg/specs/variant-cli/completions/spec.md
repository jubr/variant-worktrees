## ADDED Requirements

### Requirement: Completion offers --chat-phase and its phases

Every generated script SHALL offer the global option `--chat-phase` for `variant` and for every subcommand except `chat`, and after `--chat-phase` SHALL offer the eight phases of `variant chat phase` as its values. The help of the option SHALL say that it reports a spec phase as early as the variant exists.

#### Scenario: Option offered

- **WHEN** the script for any supported shell is generated
- **THEN** it offers `--chat-phase` for `create`, `watch` and `status`

#### Scenario: Phases completed

- **WHEN** a completion is requested after `variant create --chat-phase `
- **THEN** the eight phases are offered
