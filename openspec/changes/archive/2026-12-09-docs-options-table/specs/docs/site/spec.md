## MODIFIED Requirements

### Requirement: MCP tools have a heading each

The MCP server page SHALL group its tools under the second-level sections *Basic commands* and *Lifecycle commands*, in that order, and SHALL NOT use a second-level heading *Available tools*. *Basic commands* SHALL hold `variant_bootstrap`, `variant_init`, `variant_config`, `variant_list` and `variant_status` as third-level headings, in that order. *Lifecycle commands* SHALL hold `variant_create`, `variant_provision`, `variant_up`, `variant_watch`, `variant_down`, `variant_deprovision` and `variant_implode` as third-level headings, in that order. That membership and order SHALL match the Commands page: the same commands, with `variant ` written as `variant_`. Each tool section SHALL link to the section of the same command in Commands (`variant_init` to `/guide/commands#variant-init`), with the link text ``variant <command>``, SHALL state only what differs from that command, and SHALL show a table of the parameters the tool takes. Arguments a tool fixes itself SHALL NOT be in the table. The page SHALL NOT have a Testing section.

#### Scenario: One heading per registered tool

- **WHEN** the second-level headings of the built MCP page are listed
- **THEN** *Basic commands* precedes *Lifecycle commands*
- **AND** none is named Available tools
- **AND** the third-level headings below Basic commands are `variant_bootstrap`, `variant_init`, `variant_config`, `variant_list`, `variant_status`
- **AND** the third-level headings below Lifecycle commands are `variant_create`, `variant_provision`, `variant_up`, `variant_watch`, `variant_down`, `variant_deprovision`, `variant_implode`

#### Scenario: No Testing section

- **WHEN** the headings of the built MCP page are listed
- **THEN** none is named Testing

#### Scenario: Each tool links to Core and lists its parameters

- **WHEN** the section of a tool in the built MCP page is read
- **THEN** it links to the Commands heading of the command of that name, and the link text is `variant <name>`
- **AND** its table has one row per argument the tool takes
- **AND** the table has no row for an argument the tool fixes

## ADDED Requirements

### Requirement: Command options and MCP parameters share one table shape

The Commands page, the CLI page, and the MCP server page SHALL each open, before the first second-level heading, with one sentence that names the mandatory mark. On the MCP server page that sentence SHALL be "Parameters marked * are mandatory." On the Commands page and the CLI page it SHALL be "Options marked * are mandatory." The `*` in each sentence SHALL be orange.

Each command on the Commands page SHALL have one options table, with one row per argument of that command, in definition order. The columns SHALL be Option, Type, and Description. The option cell SHALL be the long flag in kebab-case. When the argument has a short flag, the cell SHALL show that short flag first and the long flag second (`-s`, `--slug`). The cell SHALL NOT include a value placeholder.

Each tool table on the MCP server page SHALL use the columns Parameter, Type, and Description, with one row per argument the tool takes, in that same definition order. The parameter cell SHALL be the argument name the tool takes, in camelCase. An MCP table SHALL NOT contain a global flag. Where the command takes `slug`, that parameter SHALL be the first row. Where the command takes `verbose`, that parameter SHALL be the last row. Omitting an argument the tool fixes SHALL leave the other rows in place. Rows SHALL NOT be reordered alphabetically.

The Commands table and the MCP table of one command SHALL list the same arguments in the same order, aside from an argument the tool fixes and aside from global flags, which belong to neither table. A CLI-only options table SHALL list that command's own flags in declaration order.

Each CLI-only command SHALL have one options table under its heading, with the columns Option, Type, and Description, and one row per flag that belongs to that command. Flags that apply to every command, and positional words such as the completions shell and `phase`, SHALL NOT be rows of that table. The Global flags table SHALL keep its Flag and Effect columns.

None of these option or parameter tables SHALL have a Required column. A `string`, `boolean`, or `number` type SHALL be that word as plain text. A choice SHALL show its values in definition order, each in code, joined by ` or `. A mandatory type SHALL be followed by a space and an orange `*`. A type that is not mandatory SHALL NOT contain that asterisk. The asterisk SHALL be a `span` of class `mandatory`. The light document shell SHALL color it `#c2410c` and the dark document shell SHALL color it `#fb923c`.

A repository test SHALL fail when a command argument is missing from its Commands table, when an argument the tool takes is missing from its MCP table, when a CLI-only command's own flag is missing from its CLI table, when those rows are not in definition order, or when a type cell or its mandatory mark disagrees with that argument or flag. The test SHALL compare the rows in order and SHALL NOT sort them first.

#### Scenario: The opening names the mark

- **WHEN** the opening of each built page, before its first second-level heading, is read
- **THEN** the MCP server page contains "Parameters marked * are mandatory."
- **AND** the Commands page and the CLI page each contain "Options marked * are mandatory."
- **AND** each of those asterisks is a `mandatory` span

#### Scenario: A mandatory option carries the mark on its type

- **WHEN** the options table of `variant bootstrap` on the built Commands page is read
- **THEN** the `--url` row's type cell is `string` followed by a space and a `mandatory` asterisk
- **AND** the table's header cells are Option, Type, and Description
- **AND** no header cell is Required

#### Scenario: An optional parameter has no asterisk

- **WHEN** the parameters table of `variant_create` on the built MCP page is read
- **THEN** the `slug` row's type cell is `string` and contains no asterisk
- **AND** the header cells are Parameter, Type, and Description

#### Scenario: A choice shows its values

- **WHEN** the parameters table of `variant_implode` on the built MCP page is read
- **THEN** the `branchRm` row's type cell shows `yes` or `no`, each in code, and contains no asterisk

#### Scenario: A short flag shares the option cell

- **WHEN** the options table of `variant status` on the built Commands page is read
- **THEN** the slug row's option cell shows `-s` and `--slug`, with `-s` first

#### Scenario: Create lists the same arguments in the same order

- **WHEN** the options table of `variant create` and the parameters table of `variant_create` are read
- **THEN** the Commands rows are `--slug`, `--from`, `--pull-ff`, `--mise-install`, `--verbose`, in that order
- **AND** the MCP rows are `slug`, `from`, `pullFf`, `miseInstall`, `verbose`, in that order
- **AND** neither table contains `-C`, `--json`, `--yaml`, `--log-level`, `-v`, `--help`, or `--version`

#### Scenario: A fixed tool argument stays off the MCP table

- **WHEN** the parameters table of `variant_watch` on the built MCP page is read
- **THEN** its rows are `slug`, `from`, `pullFf`, `miseInstall`, `reprovision`, `verbose`, in that order, and it has no `detach` row
- **AND** the options table of `variant watch` on the built Commands page is `--slug`, `--from`, `--pull-ff`, `--mise-install`, `--detach`, `--reprovision`, `--verbose`, in that order
- **AND** the `--detach` row's type is `boolean` and contains no asterisk

#### Scenario: CLI-only flags are rows and global flags are not

- **WHEN** the options table under `variant mcp` on the built CLI page is read
- **THEN** it has a `--config` row whose type is `string` and contains no asterisk
- **AND** it has no row for `-C`, `--json`, `--yaml`, `--log-level`, `-v`, `--help`, or `--version`
- **AND** the options table under `variant chat` has rows for `--chat-id` and `--title` and no row for `phase`
- **AND** the options table under `variant completions` has a `--list-slugs` row and no row for `zsh`, `bash`, or `fish`

#### Scenario: The mark is orange in both shells

- **WHEN** the stylesheet of the built site is read
- **THEN** the light shell colors `mandatory` as `#c2410c`
- **AND** the dark shell colors `mandatory` as `#fb923c`

#### Scenario: The test matches the registry

- **WHEN** a command argument, a tool parameter, or a CLI-only flag is added, reordered, or its type or required flag changes, and the tables are left unchanged
- **THEN** the repository test fails and names that option

### Requirement: A command section leads with its job, then examples, then the options table

Each third-level command section on the Commands page, and each CLI-only command on the CLI page, SHALL open with one paragraph of at most 60 words that says what the command does, then one fenced `bash` block of example command lines, then that command's options table. A list item SHALL NOT begin with a flag. Option-by-option explanations SHALL be Description cells. Text that does not fit in one cell SHALL follow the table.

Each tool section on the MCP server page SHALL open with one paragraph of at most 60 words, then that tool's parameter table. It SHALL NOT open with a command-line example. A note that does not fit in one cell SHALL follow the table.

A repository test SHALL fail when a command section does not follow that order.

#### Scenario: Bootstrap leads with the job

- **WHEN** the `variant bootstrap` section of the Commands page is read
- **THEN** the first block is a paragraph of at most 60 words
- **AND** the next block is a `bash` example
- **AND** the next block is the options table

#### Scenario: Option lists are rows

- **WHEN** a command section on the Commands page or a CLI-only command is read
- **THEN** no list item begins with a flag

#### Scenario: An MCP tool leads with what differs

- **WHEN** a tool section on the MCP server page is read
- **THEN** the first block is a paragraph of at most 60 words
- **AND** the next block is the parameter table
