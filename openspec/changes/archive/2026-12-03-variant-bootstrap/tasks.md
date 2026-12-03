## 1. Names, validation and clone (variant-api)

- [x] 1.1 Failing tests for `{main}` from URL forms, `{abbr}` (derived and explicit, invalid refused), `{root}` default and `--root`, and refusals before any write (`operations/bootstrap.spec.ts`)
- [x] 1.2 Add `BootstrapOptions` and `BootstrapResult` types and `VariantClient.bootstrap`
- [x] 1.3 Implement validation, root creation and `git clone` (no prompts, cleanup of a created root on failure) in `operations/bootstrap.ts`
- [x] 1.4 Commit the task group (code and tests)

## 2. Symlinks and Mise file

- [x] 2.1 Failing tests for default, custom and empty `symlinks`, `missing` and `exists` statuses (`debug` event for the default list, `warn` event for an explicit `--symlinks`), unsafe names, and `variant.root` resolving through the link
- [x] 2.2 Failing tests for `{root}/mise.local.toml` (placeholders, `{abbr}` as database, existing file kept, trusted by Mise, clone not trusted)
- [x] 2.3 Implement the link and Mise-file steps
- [x] 2.4 Commit the task group

## 3. Init steps in the checkout

- [x] 3.1 Failing tests: `miseTrust` `yes` (`mise trust --all` in the clone before init, nothing installed), `no` and the untrusted-configuration error that names `--mise-trust=yes`, inherited options, explicit `abbr` written to `variants.yaml`, clone with its own `variants.yaml` kept and `--force` replacing it, untrusted clone configuration error text, references to the root Mise variables in the written file
- [x] 3.2 Add the internal `abbr` input to `InitOptions` and `renderInitConfig` (`variant-config`) with tests
- [x] 3.3 Compose `initProject` in `bootstrapProject` (with the optional trust step) and return `miseTrust` and `init` in the result
- [x] 3.4 Commit the task group

## 4. Command definition, CLI and MCP

- [x] 4.1 Failing tests: registry order (`bootstrap` before `init`, section `basic`), mandatory `--url` (given, missing, empty, positional value refused), `--mise-trust` choice (`yes`, `no`, `true` rejected), other commands still reject stray values, `--help` marks `--url` and lists `--mise-trust`, text layout, `--json` and `--yaml`, MCP tool `variant_bootstrap` requiring `url`, shell completions unaffected
- [x] 4.2 Add the definition ahead of `init` in `commands.ts`, the CLI check of required arguments and the help marker in `lifecycleCommand`, and the `text.ts` layout
- [x] 4.3 Check the webview form generation and the extension socket for the new command (not routed to the editor)
- [x] 4.4 Commit the task group

## 5. Documentation

- [x] 5.1 `docs/guide/commands.md`: section `variant bootstrap` before `variant init`, explaining the steps and options, linking to the Workspace page
- [x] 5.2 `docs/guide/cli.md` list, `docs/vscode/mcp.md` tool section, README CLI section and tools list
- [x] 5.3 `docs/guide/workspace.md`: offer `variant bootstrap` in *Starting from this layout* and keep the manual steps below it
- [x] 5.4 `docs/development/library.md` command definitions, `CHANGELOG.md` entry under Unreleased
- [x] 5.5 Update `scripts/docs-site.spec.ts` and the other documentation tests for the new order and headings
- [x] 5.6 Commit the docs

## 6. Verification

- [x] 6.1 `task check:full`
- [x] 6.2 `openspec validate --all --strict --no-interactive` and `openspec doctor --json`
- [x] 6.3 `task bleed:cli`, then show in chat `variant bootstrap` on a local bare repository with its output

## 7. Temporary directories

- [x] 7.1 Failing tests: one `warn` event naming the root and `mise trust` for a root in a temporary directory (`--mise-trust` `yes` and `no`), none elsewhere, nothing else changed, and the warning on standard error of the CLI
- [x] 7.2 Share `isTemporaryDirectory` with `levelForDirectory` and log the warning in `bootstrapProject`
- [x] 7.3 Document it in `docs/guide/commands.md` and the changelog
- [x] 7.4 Commit

## 8. Checkout directory

- [x] 8.1 Failing tests: `mainDir` names `{main}` (clone, links, abbreviation, result), invalid values and an empty one refused before any write, a URL without a name accepted with it, registry order and MCP inputs, CLI `--main-dir` with the `bs` / `bun-slim` / `--mise-trust yes` command line ending in `{dir}/bs/bun-slim`
- [x] 8.2 Add `mainDir` to `BootstrapOptions`, `bootstrapProject`, the definition (after `root`) and the docs (Commands, MCP, README, library, changelog)
- [ ] 8.3 Commit

## 9. Progress output and branch

- [x] 9.1 Failing tests: `onProgress` events in order and before their step, `branch` (checked out, default, unknown, invalid), the present-tense lines and the hidden credentials, the streamed CLI output in order without a summary, `--branch` in registry, MCP and help
- [x] 9.2 Add `branch` and `onProgress` (`BootstrapProgress`), report each step in `bootstrapProject`, print them in `lifecycleCommand` (text only), replace the result layout by `renderBootstrapProgress`
- [x] 9.3 Update Commands, MCP, README and changelog
- [x] 9.4 Commit

## 10. Relative paths and the remote branch

- [x] 10.1 Failing tests: the remote default branch in `start` (and none when the remote cannot be asked), `directory` in `start`, relative paths from `git checkout` on with the full path on `Initializing`, the CLI output without a full path but that line
- [x] 10.2 Ask `git ls-remote --symref` for the default branch, add `directory` to the start event, and relativize in `renderBootstrapProgress`
- [x] 10.3 Update the Commands sample output and the changelog
- [x] 10.4 Commit
