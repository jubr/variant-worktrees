## Context

See proposal.md for why. The Commands page describes flags in prose. The MCP server page (`docs/vscode/mcp.md`) already has a parameter table per tool, with a Required column of `yes` or `no`. The CLI page documents CLI-only commands in prose and keeps *Basic commands* and *Lifecycle commands* as link lists. `scripts/docs-site.spec.ts` builds the site and asserts MCP tool headings in registration order, stopping at the next second-level heading, and asserts each tool table's first column.

Registry arguments live on `CommandDefinition.args` (`type`, `required`, optional `short`, and `choice` values). `mcpFixed` drops `detach` from `variant_watch`. CLI flag names are the argument name in kebab-case. CLI-only flags are the cleye flags of `ui`, `mcp`, `completions`, and `chat`. `describeCli()` also appends the global output flags and `-C` to every command.

## Goals / Non-Goals

**Goals:**

- One table shape for command options and MCP parameters, with the mandatory mark in the type cell.
- MCP tools grouped the way the Commands page groups commands.
- The built-site test is the check that every own option is present, with the registry type and the mandatory mark.

**Non-Goals:**

- A second copy of basic and lifecycle tables on the CLI link lists.
- Editing the Global flags table, or repeating those flags per command.
- Asserting that a description cell equals the registry description. Description cells carry the option facts. Notes that do not fit in one cell follow the table.
- Flattening `choice` to `string` the way the CLI flag model does. The docs show the choice values.
- Rewriting the CLI-page requirement that still names three CLI-only headings. `chat` is already a fourth heading; this change only adds its options table.

## Decisions

1. **Legend in the page opening, before the first second-level heading.** The CLI test rejects any paragraph under *Basic commands* and *Lifecycle commands*. A sentence there would fail that test. One sentence at the top still sits above every table. MCP uses "Parameters"; Commands and the CLI page use "Options".

2. **Orange through a `mandatory` span, two colors.** Light shell `#c2410c`, dark shell `#fb923c`, so the mark stays orange on `#F7F7F7` and on `#141414`. One hex fails one of those backgrounds. Inline styles would repeat the color on every row. The asterisk is `<span class="mandatory">*</span>` after one space, in the legend and in a mandatory type cell.

3. **MCP groups are second-level headings; tools stay third-level.** *Basic commands* then *Lifecycle commands*, same membership and order as the Commands page. Tool ids stay `variant_<name>`. Replacing *Available tools* avoids a third heading level. The docs-site helper that collects tool headings must walk both groups instead of stopping at the next `h2`.

4. **Registration order matches that flow.** `openspec/specs/variant-api/commands/spec.md` already lists lifecycle as `create`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode`. The array still has `down`, `deprovision`, `watch`, and `commands.spec.ts` pins that. Move the `watch` entry to before `down`. Flat order becomes `bootstrap`, `init`, `config`, `create`, `list`, `status`, `provision`, `up`, `watch`, `down`, `deprovision`, `implode`. Basic commands stay where they are. `LIFECYCLE_COMMANDS` is the socket refusal set and stays in its current order. Help, completions, and MCP tool listing read `commands`, so they follow the new order without a second list.

5. **Row identity.**
   - Commands: one row per `args` entry, in that order. The option cell is the kebab-case long flag. A `short` is the same cell, short first: `-s`, `--slug`. No value placeholder in the cell.
   - MCP: one row per argument the tool takes, camelCase name, same order, same type and mark. A `mcpFixed` name is absent.
   - CLI-only: one row per flag declared on that command, excluding flags added for every command (`-C`, `--json`, `--yaml`, `--log-level`, `-v`, `--help`, `--version`). Positionals (`phase`, the completions shell) stay in the prose and are not rows.
   - Type cell: `string`, `boolean`, or `number` as plain text. A `choice` is its values in order, each in code, joined by ` or ` (`` `yes` or `no` ``). A cleye `Boolean` is `boolean`; a cleye `String` is `string`. The asterisk is present only when `required` is true. CLI-only flags do not set `required`, so none of them get the mark.
   - The test compares row sequences. It does not sort names before comparing. Commands and MCP for one registry command are the same `args` sequence. MCP drops global flags, so a command that has `slug` and `verbose` starts with `slug` and ends with `verbose` there, as the tables do today. `mcpFixed` names are omitted in place (`detach` stays between `miseInstall` and `reprovision` on Commands, and is absent on MCP). The remaining MCP rows stay in that order.

6. **The check stays in `scripts/docs-site.spec.ts`.** It already builds the site and reads these tables. A source-only parser would not see the rendered span or the stylesheet colors. Section order is markdown block order, so that part of the check reads the source.

7. **Section order.** A Commands section and a CLI-only section open with one paragraph under 60 words, then one `bash` fence, then the options table. Flag-led lists move into Description cells. Anything that does not fit one cell follows the table: procedures, output samples, security notes. An MCP tool section opens with one paragraph under 60 words, then the parameter table, and does not add a command-line example. Parameter sentences that name one argument move into that row. Longer notes follow the table. No new heading inside a command section, so the outline stays the command list.

8. **Init steps are `yes|no` choices; the library booleans stay.** `variantsYaml`, `gitignore` and `miseVariant` are choices `yes` and `no` on `init` and `bootstrap`. `execute()` maps them to the library booleans `file`, `gitignore` and `mise` (`yes` is true, `no` is false, omitted stays omitted). The editor keeps calling `client.init` with those booleans. Docs tables follow the registry, so they show the new flags and `` `yes` or `no` ``.

9. **Old flag names are a CLI rewrite, not arguments.** Before cleye parses `init` or `bootstrap`, `--file` and `--mise` (including `=value`, a following `yes|no|true|false|1|0`, and `--no-file` / `--no-mise`) become `--variants-yaml` and `--mise-variant`. Stderr prints `warning: --file is deprecated; use --variants-yaml` (and the same for `--mise`). The rewrite does not run for `--help`. The flags are not on the command definition, so help, completions, docs and the MCP schema omit them. Both the old and the new flag with different values is an error and creates nothing. `--mise-trust` and `--mise-install` are not `--mise`.

10. **`true`, `false`, `1` and `0` normalize in `collectArgs` only.** A choice whose tokens are exactly `yes` and `no` maps those four onto `yes` or `no` before `execute()`. The `values` array stays `["yes", "no"]`, so help, docs and the MCP enum do not gain them. Any other token is still an error that names `yes, no`. `miseInstall` stays a string of `bg`, `sync` and `no`. Presence flags (`force`, `detach`, `verbose`, `reprovision`, `pullFf`) stay booleans.

## Risks / Trade-offs

- [The MCP heading helper stops at the next `h2`] → Update it in the same change as the page, or every tool test fails before the new assertions run.
- [HTML in a table cell is stripped by `firstCells`] → Assert the `mandatory` span on the raw cell, and compare type text only after stripping tags. Leave the MCP first column as the camelCase name so the existing first-cell check still applies.
- [The legend line is prose, so the sentence rule applies] → Keep each legend on one line under 100 characters.
- [`choice` rendered as values, while the CLI flag model calls it `string`] → The test reads `ArgDefinition.type` and `values`, not `flagSpecsFor`'s flattened type.
- [Light and dark oranges differ] → Scope each hex under the shell that uses it, and assert both in the built stylesheet.

## Migration Plan

Reorder `commands`, then edit the three markdown pages and `custom.css`, and update the docs-site assertions. Command and tool anchors do not change. Rollback is reverting that commit. No data or release step.
