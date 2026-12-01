## 1. Names, validation and clone (variant-api)

- [ ] 1.1 Failing tests for `{main}` from URL forms, `{abbr}` (derived and explicit, invalid refused), `{root}` default and `--root`, and refusals before any write (`operations/bootstrap.spec.ts`)
- [ ] 1.2 Add `BootstrapOptions` and `BootstrapResult` types and `VariantClient.bootstrap`
- [ ] 1.3 Implement validation, root creation and `git clone` (no prompts, cleanup of a created root on failure) in `operations/bootstrap.ts`
- [ ] 1.4 Commit the task group (code and tests)

## 2. Symlinks and Mise file

- [ ] 2.1 Failing tests for default, custom and empty `symlinks`, `missing` and `exists` statuses (`debug` event for the default list, `warn` event for an explicit `--symlinks`), unsafe names, and `variant.root` resolving through the link
- [ ] 2.2 Failing tests for `{root}/mise.local.toml` (placeholders, `{abbr}` as database, existing file kept, trusted by Mise, clone not trusted)
- [ ] 2.3 Implement the link and Mise-file steps
- [ ] 2.4 Commit the task group

## 3. Init steps in the checkout

- [ ] 3.1 Failing tests: `miseTrust` `yes` (`mise trust --all` in the clone before init, nothing installed), `no` and the untrusted-configuration error that names `--mise-trust=yes`, inherited options, explicit `abbr` written to `variants.yaml`, clone with its own `variants.yaml` kept and `--force` replacing it, untrusted clone configuration error text, references to the root Mise variables in the written file
- [ ] 3.2 Add the internal `abbr` input to `InitOptions` and `renderInitConfig` (`variant-config`) with tests
- [ ] 3.3 Compose `initProject` in `bootstrapProject` (with the optional trust step) and return `miseTrust` and `init` in the result
- [ ] 3.4 Commit the task group

## 4. Command definition, CLI and MCP

- [ ] 4.1 Failing tests: registry order (`bootstrap` before `init`, section `basic`), mandatory `--url` (given, missing, empty, positional value refused), `--mise-trust` choice (`yes`, `no`, `true` rejected), other commands still reject stray values, `--help` marks `--url` and lists `--mise-trust`, text layout, `--json` and `--yaml`, MCP tool `variant_bootstrap` requiring `url`, shell completions unaffected
- [ ] 4.2 Add the definition ahead of `init` in `commands.ts`, the CLI check of required arguments and the help marker in `lifecycleCommand`, and the `text.ts` layout
- [ ] 4.3 Check the webview form generation and the extension socket for the new command (not routed to the editor)
- [ ] 4.4 Commit the task group

## 5. Documentation

- [ ] 5.1 `docs/guide/commands.md`: section `variant bootstrap` before `variant init`, explaining the steps and options, linking to the Workspace page
- [ ] 5.2 `docs/guide/cli.md` list, `docs/vscode/mcp.md` tool section, README CLI section and tools list
- [ ] 5.3 `docs/guide/workspace.md`: offer `variant bootstrap` in *Starting from this layout* and keep the manual steps below it
- [ ] 5.4 `docs/development/library.md` command definitions, `CHANGELOG.md` entry under Unreleased
- [ ] 5.5 Update `scripts/docs-site.spec.ts` and the other documentation tests for the new order and headings
- [ ] 5.6 Commit the docs

## 6. Verification

- [ ] 6.1 `task check:full`
- [ ] 6.2 `openspec validate --all --strict --no-interactive` and `openspec doctor --json`
- [ ] 6.3 `task bleed:cli`, then show in chat `variant bootstrap` on a local bare repository with its output
