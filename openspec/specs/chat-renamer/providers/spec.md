# chat-renamer/providers Specification

## Purpose
Lets the user switch the sources of chat events off one by one: a list of providers, all enabled by default and any provider added later enabled too, shown as checkboxes in the settings editor.

## Requirements

### Requirement: Providers are an opt-out list

The standalone extension SHALL contribute the setting `chat-renamer.providers.enabled` and Variant SHALL contribute `variant.providers.enabled`, each an object whose properties are the provider names `Claude Code Extension` and `Cursor/Grok Build IDE`, listed in that order (sorted by name), each a boolean with the default `true`. Both manifests SHALL contribute the same type, properties, order, defaults and description. A provider SHALL be enabled unless its value is `false`: a name that is missing from the value, as every provider added by a later version is for a user who saved the setting earlier, SHALL be enabled. A host MAY supply the object from `variants.yaml` as `chatRenamer.providers.enabled`; per name, a value the user set in the editor SHALL win over the host-supplied one, which SHALL win over the default. A value that is not an object SHALL be read as the default; a property that is not one of the provider names SHALL be ignored with one `warn` line naming it; a value that is not a boolean SHALL be read as `true` with one `warn` line. A change SHALL apply without a reload: setting a name to `false` SHALL stop that provider and release its watchers, hooks, timers and activity inputs, and setting it to `true` or removing it SHALL start it. The master `enable` setting SHALL still switch renaming off for every provider.

#### Scenario: Default

- **WHEN** nothing sets `providers.enabled`
- **THEN** both providers are enabled

#### Scenario: Opt out of Claude Code

- **WHEN** the user clears the checkbox of `Claude Code Extension`
- **THEN** no Claude Code session is followed, renamed, harvested or counted for awake, and Cursor chats are handled as before

#### Scenario: Opt out of Cursor

- **WHEN** the user clears the checkbox of `Cursor/Grok Build IDE` in Cursor
- **THEN** the Cursor title trigger, the hook trigger (a hook the renamer wrote is removed), the Cursor activity inputs of awake, the Cursor existing-chats run and the Cursor harvest are off, and Claude Code sessions are handled as before
- **AND** the rename commands stay registered

#### Scenario: A provider added later is enabled

- **WHEN** the user saved `{"Cursor/Grok Build IDE": false}` before the Claude Code provider existed
- **THEN** `Claude Code Extension` is enabled and the Cursor provider is not

#### Scenario: Unknown name

- **WHEN** the value holds `Claude Code Extension: true` and `Vim: false`
- **THEN** `Vim` is ignored with one `warn` line and Claude Code is followed

#### Scenario: Not a boolean

- **WHEN** the value of `Claude Code Extension` is the string `off`
- **THEN** the provider is enabled and one `warn` line names the property

#### Scenario: All disabled

- **WHEN** both names are `false`
- **THEN** no provider runs and no hook, watcher or caffeinate process is left behind

#### Scenario: Editor wins over the file

- **WHEN** `variants.yaml` sets `chatRenamer.providers.enabled` to `{"Claude Code Extension": false}` and the user set that name to `true` in the editor
- **THEN** `Claude Code Extension` is enabled

#### Scenario: Change without reload

- **WHEN** the user clears `Claude Code Extension` while a session is followed
- **THEN** its watchers are released at once and no later session is renamed

#### Scenario: Manifest copy

- **WHEN** the standalone manifest contributes `chat-renamer.providers.enabled`
- **THEN** the Variant manifest contributes `variant.providers.enabled` with the same type, properties, order and defaults

#### Scenario: Sorted

- **WHEN** the properties are read from a manifest
- **THEN** they are in ascending order of name
