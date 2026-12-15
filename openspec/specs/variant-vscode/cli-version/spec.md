# variant-vscode/cli-version Specification

## Purpose

Tells the person in the editor when the `variant` command that Mise provides for their workspace is too old for the extension, so a mismatch between the two releases does not fail without a trace.

## Requirements

### Requirement: Extension warns about an older variant command

When the extension activates with a workspace folder open, it SHALL run `mise x -- variant --version` in the workspace folder, with the Mise executable that the extension uses for its other Mise commands (the `variant.mise.binPath` setting when set, else the Mise that is found on the machine), and read the first token of the output as the version of that command. When the numeric `major.minor.patch` at the start of that token is lower than the minimum version the extension declares, the extension SHALL show one warning notification that names the version found and the minimum, and says that the `variant` command is to be updated. The notification SHALL have a button `mise upgrade`. When that button is pressed the extension SHALL run `mise upgrade --bump --no-global packslip:jubr/variant-worktrees` in the workspace folder with the same Mise executable, and tell the person when it succeeded or show Mise's message when it failed. When the Mise tool `packslip:jubr/variant-worktrees` of the workspace resolves to the version `bleed` (`mise ls --current --json packslip:jubr/variant-worktrees`), the notification SHALL say that a bleed build is the active one and that updating with Mise does not replace it. Anything after the numeric core, such as a branch or build suffix, SHALL be ignored in the comparison. The extension SHALL show at most one such notification per activation. It SHALL show nothing when no Mise executable is found, when Mise provides no `variant` command, when the command fails or does not answer within a few seconds, when the output has no version, or when the version is equal to or higher than the minimum. The check SHALL NOT delay or fail the activation. The minimum SHALL be the first release whose `variant` command and extension agree on the editor socket paths.

#### Scenario: Older command

- **WHEN** the extension declares the minimum `0.1.3` and `mise x -- variant --version` prints `0.1.2 (2026-12-11)` as its first token
- **THEN** one warning notification names `0.1.2` and `0.1.3`

#### Scenario: Upgrade button

- **WHEN** the notification is shown and the person presses `mise upgrade`
- **THEN** `mise upgrade --bump --no-global packslip:jubr/variant-worktrees` runs in the workspace folder
- **AND** a success is confirmed to the person

#### Scenario: Upgrade fails

- **WHEN** that command fails with a message
- **THEN** the person sees the message

#### Scenario: Bleed build is active

- **WHEN** the version found is below the minimum and the Mise tool resolves to `bleed`
- **THEN** the notification says that a bleed build is the active one and that a Mise update does not replace it

#### Scenario: Branch build of the minimum

- **WHEN** the minimum is `0.1.3` and `mise x -- variant --version` prints `0.1.3-fix-ipc-sock-length-4-ab12 (2026-12-14 10:00:00)`
- **THEN** no notification is shown

#### Scenario: Newer command

- **WHEN** the minimum is `0.1.3` and the command is `0.2.0`
- **THEN** no notification is shown

#### Scenario: No Mise or no variant

- **WHEN** no Mise executable is found, or `mise x -- variant` finds no `variant` command
- **THEN** no notification is shown
- **AND** the activation completes

#### Scenario: Command that does not answer

- **WHEN** `mise x -- variant --version` fails, or prints text without a version
- **THEN** no notification is shown

#### Scenario: Once per activation

- **WHEN** the extension has shown the notification and the check is asked again in the same activation
- **THEN** no second notification is shown

#### Scenario: No workspace folder

- **WHEN** the extension activates with no workspace folder
- **THEN** the command is not run
