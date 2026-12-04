## MODIFIED Requirements

### Requirement: Commands groups lifecycle commands

The Commands page SHALL have the second-level sections *Basic commands* and *Lifecycle commands*, in this order, matching the `section` of each command (`basic`, `lifecycle`). *Basic commands* SHALL hold `bootstrap`, `init`, `config`, `list` and `status` as third-level headings, in this order. The section of `bootstrap` SHALL explain each of its steps (the clone, the links, the Mise file, the init steps) and the meaning of `--root`, `--abbr` and `--symlinks`, and SHALL link to the *Starting from this layout* section of the Workspace page (`/guide/workspace#starting-from-this-layout`) and to `/guide/commands#variant-init`. *Lifecycle commands* SHALL open with an introduction saying that these commands move a variant through the flow of steps, and SHALL hold `create`, `provision`, `up`, `watch`, `down`, `deprovision` and `implode` as third-level headings in the order of the flow of steps. The text of every command heading SHALL be the command line in inline code, ``variant <name>``, so its id is `variant-<name>` and `commands#variant-create` is the deep link of `create`. The page intro SHALL say what the two sections hold and SHALL point to the CLI page for the commands only the CLI offers (`ui`, `mcp`, `completions`), which the page SHALL NOT otherwise mention as headings.

#### Scenario: Commands are grouped

- **WHEN** the headings of the built Commands page are listed in page order
- **THEN** the second-level headings are Basic commands and Lifecycle commands
- **AND** the third-level headings below Basic commands are `variant bootstrap`, `variant init`, `variant config`, `variant list`, `variant status`
- **AND** the third-level headings below Lifecycle commands are `variant create`, `variant provision`, `variant up`, `variant watch`, `variant down`, `variant deprovision`, `variant implode`

#### Scenario: Headings follow the section tag

- **WHEN** the registered commands are grouped by their `section`
- **THEN** the third-level headings of each Commands section are `variant <name>` for the commands of that section

#### Scenario: Command headings have prefixed ids

- **WHEN** the built Commands page is read
- **THEN** the heading of `create` has the id `variant-create` and a code element with the text `variant create`

#### Scenario: The intro points to the CLI page

- **WHEN** the intro of the built Commands page is read
- **THEN** it links to `/guide/cli`

### Requirement: Workspace page

A page *Workspace*, the last page of the Variant Worktrees group, SHALL describe an ideal workspace for the tool. It SHALL show an ASCII tree whose root directory is `vw` and which holds the main checkout, one or two `_v-*` variant worktrees as siblings of it, `AGENTS.md`, `CONTRIBUTING.md` and `.agents` as symlinks into the main checkout (marked as such), and a `_ref` directory that `.cursorindexingignore` names. It SHALL give the reasoning for the layout, including why the worktrees are siblings of the primary checkout on `main`. Its section *Starting from this layout* SHALL show `variant bootstrap --url <repository>` as the way to create the layout for a new project, say that it replaces the manual steps that the section lists after it, and link to `/guide/commands#variant-bootstrap`.

#### Scenario: Workspace page shows and explains the layout

- **WHEN** the built Workspace page is read
- **THEN** it has a fenced tree that starts at `vw` and shows `_ref`, `.cursorindexingignore`, the three symlinks and at least one `_v-` directory
- **AND** it explains why the worktrees are siblings of the main checkout

#### Scenario: Workspace page offers bootstrap

- **WHEN** the section *Starting from this layout* of the built Workspace page is read
- **THEN** it shows a `variant bootstrap` command line and links to `/guide/commands#variant-bootstrap`

### Requirement: CLI page lists the commands and holds the CLI-only ones

The CLI page SHALL have the second-level sections *Basic commands*, *Lifecycle commands*, *CLI-only commands* and *Global flags*, in this order, and *Global flags* SHALL be the last second-level section. It SHALL NOT have a section of its own for the slug. *Basic commands* and *Lifecycle commands* SHALL each be only a list of one link per command of that `section` (`bootstrap`, `init`, `config`, `list`, `status`; then `create`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode`), each an inline-code link ``[`variant <name>`](./commands#variant-<name>)`` into the Commands page. They SHALL hold no intro text, no description and nothing but those links. *CLI-only commands* SHALL have the third-level headings ``variant mcp``, ``variant ui`` and ``variant completions``, one for each command of section `cli`, each holding the full documentation of that command, with the ids `variant-mcp`, `variant-ui` and `variant-completions`. The Commands page SHALL NOT document those three, and the CLI page SHALL NOT have the sections *MCP server* or *Completions*. *Global flags* SHALL say that the flags work on every command, before or after its name, and SHALL have a table with a row for each of `-C <path>`, `-s <slug>` / `--slug <slug>`, `--json`, `--yaml`, `--log-level`, `-v`, `--help` and `--version`. The `-s` row SHALL say that a command which takes no slug ignores it and that a missing slug is the one of the current worktree branch. The `-v` row SHALL give `-v`, `-vv` and `-vvv` as `info`, `debug` and `trace`. The `--log-level` row SHALL NOT mention `warning`. The page and the other documentation SHALL NOT show a slug as a positional argument.

#### Scenario: Heading structure

- **WHEN** the second-level headings of the built CLI page are listed
- **THEN** Basic commands precedes Lifecycle commands, which precedes CLI-only commands, which precedes Global flags, and Global flags is the last
- **AND** the third-level headings below CLI-only commands are `variant mcp`, `variant ui`, `variant completions`
- **AND** no heading is named Slug

#### Scenario: Global flags table

- **WHEN** the table below Global flags of the built CLI page is read
- **THEN** it has rows for `-C`, `-s`, `--json`, `--yaml`, `--log-level`, `-v`, `--help` and `--version`
- **AND** the `-v` row names `-vv` and `-vvv`
- **AND** the `--log-level` row does not contain `warning`

#### Scenario: No positional slug in the documentation

- **WHEN** the Markdown under `docs/` and the README are searched for a command line of `create`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode` or `status` that gives a slug without `-s`
- **THEN** none is found

#### Scenario: Basic and lifecycle lists are deep links into Commands

- **WHEN** the content below Basic commands and Lifecycle commands of the built CLI page is read
- **THEN** the first is a list of exactly the links `/guide/commands#variant-bootstrap`, `variant-init`, `variant-config`, `variant-list`, `variant-status`
- **AND** the second is a list of exactly the links `/guide/commands#variant-create`, `variant-provision`, `variant-up`, `variant-watch`, `variant-down`, `variant-deprovision`, `variant-implode`
- **AND** every link text is the inline code `variant <name>` of its target
- **AND** neither has text other than the links

#### Scenario: Lists follow the registry

- **WHEN** a command is added to the registry with a `section` and not to the matching list or heading
- **THEN** the documentation test fails and names the command

#### Scenario: CLI-only content moved

- **WHEN** the built Commands and CLI pages are read
- **THEN** the CLI page has no heading MCP server or Completions
- **AND** the Commands page has no heading `variant ui`, `variant mcp` or `variant completions`
