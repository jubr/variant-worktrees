## 1. Docs tests first

- [ ] 1.1 In `scripts/docs-site.spec.ts`, collect MCP tool headings from *Basic commands* and *Lifecycle commands* instead of stopping at the next `h2` under *Available tools*. Assert those groups, their order, and that no heading is *Available tools*. Verify `mise x -- bun test scripts/docs-site.spec.ts` fails because the page still has *Available tools* and registration order.
- [ ] 1.2 Assert the three page openings, the `Option`/`Parameter`/`Type`/`Description` headers, no `Required` column, type text, the `mandatory` span only on required types, choice values, `-s` before `--slug`, `detach` only on Commands, CLI-only rows without global flags or positionals, and `#c2410c` / `#fb923c` in the built stylesheet. Drive the rows from `args` (`type`, `required`, `values`, `short`, `mcpFixed`) and from each CLI-only command's own flags, excluding flags `describeCli()` adds to every command. A failure names the option. Verify the same test fails naming `--url` and the missing Commands tables.

## 2. Mandatory mark

- [ ] 2.1 In `docs/.vitepress/theme/custom.css`, color `.vp-doc .mandatory` as `#c2410c` and `.dark .vp-doc .mandatory` as `#fb923c`. Verify both rules are in that file.

## 3. Commands page

- [ ] 3.1 In `docs/guide/commands.md`, add `Options marked <span class="mandatory">*</span> are mandatory.` to the opening, before the first `h2`, on one line under 100 characters. Under every command, add an Option / Type / Description table, one row per argument in definition order, kebab-case long flag, short flag first when present, choice values in code joined by ` or `, and the span after one space only when `required` is true. Keep the existing prose. Verify the bootstrap, status, and watch rows pass in `mise x -- bun test scripts/docs-site.spec.ts`.

## 4. MCP server page

- [ ] 4.1 In `docs/vscode/mcp.md`, add `Parameters marked <span class="mandatory">*</span> are mandatory.` to the opening on one line under 100 characters. Replace *Available tools* with *Basic commands* and *Lifecycle commands* in Commands-page order. Drop the Required column. Keep camelCase parameter names, one row per argument the tool takes, the same type and mark rules, and no row for an argument the tool fixes. Verify the group headings and the `variant_create`, `variant_implode`, and `variant_watch` rows pass in `mise x -- bun test scripts/docs-site.spec.ts`.

## 5. CLI page

- [ ] 5.1 In `docs/guide/cli.md`, add the same Options sentence to the opening, before the first `h2`. Add an options table under `variant ui`, `variant mcp`, `variant completions`, and `variant chat` for that command's own flags only. Leave *Basic commands*, *Lifecycle commands*, and the Global flags table as they are. Verify the `variant mcp`, `variant chat`, and `variant completions` rows pass, and the link-list sections still contain no paragraph, in `mise x -- bun test scripts/docs-site.spec.ts`.

## 6. Notes

- [ ] 6.1 In `CONTRIBUTING.md`, say that a command's options are that table (parameters on the MCP server page), with the mandatory mark instead of a Required column. Verify the sentence is in the "Documenting new commands" section and `mise x -- bun test scripts/docs-sentences.spec.ts` passes.
- [ ] 6.2 Add an Unreleased changelog bullet for the tables, the orange mark, and the MCP groups. Verify `CHANGELOG.md` contains it under `## Unreleased`.

## 7. Verify

- [ ] 7.1 Run `mise x -- bun test scripts/docs-site.spec.ts scripts/docs-sentences.spec.ts` and confirm both pass.
- [ ] 7.2 Run `mise x -- openspec validate --all --strict --no-interactive` and confirm it passes.
