## Why

Command options are prose on the Commands page and a separate Required column on the MCP server page, so the same flag is not scannable the same way on every surface. Nothing checks that each option, its type, and whether it is mandatory show up on Commands, the MCP server, and the CLI.

## What Changes

- **Commands.** Each command on `docs/guide/commands.md` gets an options table, one row per argument of that command, in the shape of the MCP parameter tables. The section order is one short paragraph on what the command does, then example command lines, then that table, then notes that do not fit in a cell. Option lists move into the table.
- **Mandatory mark.** On the options and parameters tables of Commands, the CLI page, and the MCP server page, drop the Required column. A mandatory type is followed by a space and an orange `*`. The opening of each page says which word applies: "Parameters marked * are mandatory." on the MCP server page, and "Options marked * are mandatory." on Commands and the CLI page. The `*` in that sentence is the same orange.
- **MCP groups.** The MCP server page (`docs/vscode/mcp.md`, sidebar title MCP Server) groups tools under *Basic commands* and *Lifecycle commands*, in the same membership and order as the Commands page.
- **Registry order.** The `commands` array lists lifecycle commands in the flow order the commands spec already requires: `create`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode`. `watch` moves to before `down`. Help, shell completions, and the MCP tool list follow that order.
- **Coverage test.** A docs test fails when an option is missing from a surface that documents its command, when the rows are in a different order, or when the documented type or mandatory mark disagrees with the command definition. Order is the logical argument order, not an alphabetical sort. Registry commands are checked on Commands and on the MCP server. CLI-only commands are checked on the CLI page.
- **MCP row order.** An MCP tool has no global flags. Where the command takes `slug` and `verbose`, the parameter table starts with `slug` and ends with `verbose`, with the other tool parameters between them in that same logical order. A parameter the tool fixes is left out of the sequence. It is not sorted back in.

Not in this change:

- Renaming `docs/vscode/mcp.md`.
- Copying basic and lifecycle option tables onto the CLI page. Those two sections stay lists of links. CLI-only commands get the tables.
- Repeating global flags (`-C`, `-s`, `--json`, `--yaml`, `--log-level`, `-v`, `--help`, `--version`) inside each command table, or reshaping the Global flags table.
- Changing command behavior, argument types, or which arguments a tool fixes itself (`detach` on `variant_watch` stays out of the MCP table and in the Commands table).

## Capabilities

### New Capabilities

### Modified Capabilities

- `docs/site`: Commands options are tables; parameter and option tables use an orange mandatory mark instead of a Required column; each command section leads with its job, then examples, then the table; the MCP server page groups tools into basic and lifecycle; a test checks every option's presence, logical order, type, and mandatory mark on Commands, MCP, and the CLI.

## Impact

- `packages/variant-api/src/commands.ts` and `commands.spec.ts`: registry order only. The socket refusal set stays `config`, `create`, `list`, `provision`, `up`, `down`, `watch`, `implode`.
- `docs/guide/commands.md`, `docs/guide/cli.md`, `docs/vscode/mcp.md`, `docs/.vitepress/theme/custom.css`.
- `scripts/docs-site.spec.ts` (the MCP heading order assertion changes with the groups).
- `CHANGELOG.md` and a line in `CONTRIBUTING.md` so a new command's options go in that table.
- Command behavior is unchanged apart from this list order.
