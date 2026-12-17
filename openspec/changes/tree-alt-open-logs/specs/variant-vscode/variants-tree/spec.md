## ADDED Requirements

### Requirement: Show logs command

The extension SHALL contribute a command titled `Variant: Show Logs` with id `variant.showLogs` and the output icon. It SHALL be listed in the command palette whenever the extension is active, with or without a workspace folder. Running it SHALL show the Output panel with the **Variant Worktrees** log channel selected, the channel the extension writes its own and the library's log events to, also when the panel is hidden or shows another channel. It SHALL NOT create a second channel and SHALL NOT clear the channel. It SHALL NOT open a file, a browser, or the Settings. Running it again while that channel is shown SHALL leave it shown and SHALL NOT fail. Where the extension runs outside an editor host, running it SHALL do nothing and SHALL NOT fail.

#### Scenario: Palette

- **WHEN** a person opens the command palette and types `Variant: Show Logs`
- **THEN** the command is listed and running it shows the Output panel on the `Variant Worktrees` channel

#### Scenario: Another channel was shown

- **WHEN** the Output panel shows another channel and the command runs
- **THEN** the Output panel shows the `Variant Worktrees` channel

#### Scenario: No second channel

- **WHEN** the command runs twice
- **THEN** exactly one `Variant Worktrees` log channel exists and the earlier lines are still in it

#### Scenario: Run from another place

- **WHEN** any other contribution or extension runs `variant.showLogs` through the command API
- **THEN** the `Variant Worktrees` channel is shown without arguments

## MODIFIED Requirements

### Requirement: Settings gear

The same two view titles SHALL show a gear icon as the rightmost title action, immediately to the right of the launch control. Activating it without Alt SHALL open the editor Settings with the search query `@ext:jubr.variant-worktrees`, listing the settings of the Variant Worktrees extension. It SHALL NOT open a browser and SHALL NOT require a UI server. The gear SHALL have an alternate. While Alt is held, the icon SHALL be the output icon, the tooltip SHALL be `Variant: Show Logs`, and activating the control SHALL run `variant.showLogs` and SHALL NOT open the Settings. The alternate SHALL NOT depend on a UI server or on the row under the pointer.

#### Scenario: Rightmost gear

- **WHEN** the title actions of either Variant Worktrees tree are read
- **THEN** the gear is the last title action and the launch control is the action immediately before it

#### Scenario: Filtered settings

- **WHEN** a person activates the gear
- **THEN** the editor Settings opens with the search query `@ext:jubr.variant-worktrees`

#### Scenario: No server needed

- **WHEN** no UI server runs and a person activates the gear
- **THEN** the editor Settings still opens with that query and no browser opens

#### Scenario: Logs while Alt is held

- **WHEN** a person holds Alt (Option on macOS) and activates the gear of either tree, whether or not a UI server runs
- **THEN** the icon is the output icon, the tooltip is `Variant: Show Logs`, the Output panel shows the `Variant Worktrees` channel, and the Settings do not open

#### Scenario: Gear returns on release

- **WHEN** a person releases Alt
- **THEN** the control is the gear with the tooltip `Variant Worktrees settings` again
