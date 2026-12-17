# docs/readmes Specification

## Purpose

The repository README and the `variant-worktrees` extension README introduce the product story-first, link to the online documentation, and carry the extension description shown on the marketplaces.

## Requirements

### Requirement: Extension description

The `variant-vscode` manifest `description` SHALL be `Isolated work+db for agents+yourself :: watches, seed, implode :: cli, mcp & vscode`.

#### Scenario: Marketplace tagline

- **WHEN** the `variant-vscode` `package.json` is read
- **THEN** its `description` is `Isolated work+db for agents+yourself :: watches, seed, implode :: cli, mcp & vscode`

### Requirement: README tagline

Each of the two READMEs SHALL show the extension description as its tagline, in the lines before the first second-level heading.

#### Scenario: Tagline in both READMEs

- **WHEN** either README is read
- **THEN** the extension description appears before the first second-level heading

### Requirement: Documentation link first

The repository README and the `variant-vscode` package README SHALL each link to the online documentation at `https://jubr.github.io/variant-worktrees/` before any other prose section. The link SHALL be an absolute URL so it works on the extension marketplaces.

#### Scenario: Both READMEs open with the documentation link

- **WHEN** either README is read
- **THEN** the first link to `https://jubr.github.io/variant-worktrees/` appears before the first second-level heading

### Requirement: Story-first README

Each of the two READMEs SHALL tell why before how: the first second-level section SHALL explain the problem that variants solve, and a later section SHALL show how a variant is created, watched, and imploded with `variant create`, `variant watch`, and `variant implode`.

#### Scenario: Why precedes how

- **WHEN** either README is read
- **THEN** the first second-level heading is named `Why`
- **AND** the text `variant watch` first appears after that heading
- **AND** `variant implode` appears in the README

### Requirement: Extension README is user-facing

The `variant-vscode` package README SHALL NOT contain development information: no `bun install`, `bun run`, `bun test`, `task `, `F5`, or `Extension Development Host`, and no Development heading. It SHALL describe the CLI, `variants.yaml` configuration, the MCP server (started with `variant mcp`), and the chat renamer.

#### Scenario: No development information

- **WHEN** the `variant-vscode` package README is read
- **THEN** it contains none of `bun install`, `bun run`, `bun test`, `F5`, or `Extension Development Host`
- **AND** it has no heading named Development

#### Scenario: Product areas present

- **WHEN** the `variant-vscode` package README is read
- **THEN** it mentions `variants.yaml`, `variant mcp`, and `/chat-rename`
- **AND** it does not name a command `variant-mcp`

### Requirement: Repository README content

The repository README SHALL show the product, say how to install the CLI with `mise use packslip:jubr/variant-worktrees`, describe the human and agent workflow, and keep its `variants.yaml` configuration, CLI, MCP, and chat renamer sections. Its CLI section SHALL show every `variant` command and SHALL list the global flags (`-C`, `--json`, `--yaml`) in a "Global flags" subsection apart from the per-command flags. That subsection SHALL describe `-C <path>` as changing the directory before configuration is read, and SHALL NOT list `--chdir`. Contributor workflow SHALL be limited to a pointer to `CONTRIBUTING.md`.

#### Scenario: Install and contributor pointer

- **WHEN** the repository README is read
- **THEN** it contains `mise use packslip:jubr/variant-worktrees`
- **AND** it links to `CONTRIBUTING.md`
- **AND** it contains no `task lint` command

#### Scenario: Every command shown

- **WHEN** the CLI section of the repository README is read
- **THEN** it shows `variant status` and every other command the CLI lists

#### Scenario: Global flags apart

- **WHEN** the CLI section of the repository README is read
- **THEN** a "Global flags" subsection lists `-C`, `--json`, and `--yaml`
- **AND** that subsection does not list `--chdir`
- **AND** the per-command flags are not listed in that subsection

### Requirement: Extension README install command

The `variant-vscode` package README SHALL show how to install the CLI with `mise use packslip:jubr/variant-worktrees`.

#### Scenario: Packslip install line

- **WHEN** the `variant-vscode` package README is read
- **THEN** it contains `mise use packslip:jubr/variant-worktrees`

### Requirement: READMEs omit the github backend install command

The repository README and the `variant-vscode` package README SHALL NOT contain a Mise command that installs or runs the CLI from the `github:jubr/variant-worktrees` backend. The forbidden forms are `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, and `mise install github:jubr/variant-worktrees`, each with or without a version suffix.

#### Scenario: Neither README shows the github backend

- **WHEN** the repository README or the `variant-vscode` package README is read
- **THEN** it contains none of `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, or `mise install github:jubr/variant-worktrees`

### Requirement: Variant environment variables documented

The repository README and the configuration guide of the documentation site SHALL describe the `VARIANT_*` environment variables as a mapping between each variable and the `variants.yaml` setting or template placeholder it corresponds to, and say which direction it works in: read as an override (`VARIANT_<KEY>_PORT`, `VARIANT_<KEY>_URL`, `VARIANT_<KEY>_PID`, `VARIANT_OPEN`, `VARIANT_MIGRATE`, `VARIANT_ENV_SOURCE`, `VARIANT_STEP_<NAME>`) or set for the commands a variant runs (`VARIANT_SLUG`, `VARIANT_TARGET`, `VARIANT_CONFIG`, `VARIANT_<KEY>_PORT`, `VARIANT_<KEY>_URL`). The description SHALL state how `<KEY>` and `<NAME>` are derived: letters uppercased and every other character replaced by `_`.

#### Scenario: Every variable has a row

- **WHEN** the README and `docs/guide/configuration.md` are read
- **THEN** each of them names `VARIANT_SLUG`, `VARIANT_TARGET`, `VARIANT_CONFIG`, `VARIANT_<KEY>_PORT`, `VARIANT_<KEY>_URL`, `VARIANT_<KEY>_PID`, `VARIANT_OPEN`, `VARIANT_MIGRATE`, `VARIANT_ENV_SOURCE` and `VARIANT_STEP_<NAME>`

#### Scenario: Mapping to settings

- **WHEN** the mapping is read
- **THEN** `VARIANT_SLUG` is tied to `${slug}`, `VARIANT_TARGET` to `${schema}`, `VARIANT_<KEY>_PORT` to `${<key>.port}` and `runtime.watches.<key>.port`, `VARIANT_OPEN` to `variant.open`, `VARIANT_MIGRATE` to the rewrite of migrated configuration files (`0` turns it off), `VARIANT_ENV_SOURCE` to `env.sourceFile` and `VARIANT_STEP_<NAME>` to the step `name`

### Requirement: Extension README has no relative images

The `variant-vscode` package README SHALL NOT embed an image by a repository-relative path, because the extension pages of the marketplaces do not resolve it and render a broken image. The extension icon stays the manifest `icon`.

#### Scenario: No relative image

- **WHEN** the `variant-vscode` package README is read
- **THEN** it contains no markdown image whose target is not an absolute `https://` URL

### Requirement: Configuration examples match the schema

Every `yaml` code block in the repository README, the `variant-vscode` package README and the guides under `docs/` that shows a `variants.yaml` (a top-level `db`, `variant` or `chatRenamer` key) SHALL load against the current schema without errors and without warnings. In them `up`, `watch` and `seed` SHALL appear only where the schema defines them: `up` and `watch` inside an entry of `variant.watches`, `seed` as a step of `variant.steps`. `up` and `watch` SHALL NOT appear directly below the top level or below `variant`. A repository test SHALL fail when such a block does not load or warns.

#### Scenario: Examples load cleanly

- **WHEN** the `yaml` blocks of the READMEs and the guides that show a `variants.yaml` are loaded
- **THEN** none of them fails validation and none of them yields a warning

#### Scenario: Describe your project once

- **WHEN** the "Describe your project once" example is read
- **THEN** it keys its entries under `variant.watches`, and `up`, `watch` and `seed` appear only where the schema defines them

### Requirement: README links are absolute and verified

Every link in `README.md`, the `variant-vscode` README and the `chat-renamer-vscode` README SHALL be an absolute URL (`https://…`), because those files are shown on GitHub, npm and the marketplace, where relative links break. A link to the documentation site SHALL name a page and, when it has a fragment, a heading that exists in the built site. A link to a file or directory of the repository SHALL be an absolute link to `https://github.com/jubr/variant-worktrees`. A script SHALL rewrite relative links to absolute ones, and a repository test SHALL fail for a relative link or a documentation link that does not resolve. The READMEs SHALL NOT name configuration keys or shapes of earlier versions, and no more than the documentation says.

#### Scenario: No relative link

- **WHEN** the links of the three READMEs are listed
- **THEN** each starts with `https://`, and none starts with `./`, `../` or `/`

#### Scenario: Documentation links resolve

- **WHEN** each link to `https://jubr.github.io/variant-worktrees/` in the three READMEs is mapped onto the built site
- **THEN** its page exists and its fragment, if any, is an `id` of that page

#### Scenario: Mise is the way to install

- **WHEN** the three READMEs are searched
- **THEN** none contains `npm install`, `npx` or `bun add`

#### Scenario: Earlier names are not mentioned

- **WHEN** the three READMEs are searched
- **THEN** none contains `variant.instances`, `reservedPorts`, `variants.local.yaml` or `.cache/variants/`

### Requirement: README Bun slim section

The repository README SHALL have a second-level section headed `Bun slim` immediately after `Packages` and immediately before `Contributing`. Before the size tables, the section SHALL have one short paragraph. That paragraph SHALL say why: the runtime that ships with Bun includes a bundler, a package manager, and a test runner, and `variant` uses none of them. It SHALL say how: a release embeds a smaller runtime from `jubr/bun-slim` instead. The section SHALL link to `https://github.com/jubr/bun-slim` and to `https://jubr.github.io/variant-worktrees/development/bun-standalone-slim.html`. It SHALL contain the same two size tables as the Bun standalone slim page, character for character, including the line that names the slim release. The paragraph SHALL NOT name `task package:cli` or `VARIANT_BUN_RUNTIME`. The `variant-vscode` package README SHALL NOT have a `Bun slim` section.

#### Scenario: The section sits after Packages

- **WHEN** the second-level headings of the repository README are listed in order
- **THEN** `Bun slim` follows `Packages` and precedes `Contributing`

#### Scenario: Links and both tables

- **WHEN** the `Bun slim` section of the repository README is read
- **THEN** it links to `https://github.com/jubr/bun-slim`
- **AND** it links to `https://jubr.github.io/variant-worktrees/development/bun-standalone-slim.html`
- **AND** its two size tables equal the two size tables of `docs/development/bun-standalone-slim.md`

#### Scenario: Intro says why and how

- **WHEN** the `Bun slim` section of the repository README is read, before the first size table
- **THEN** it names a bundler, a package manager, and a test runner, and says `variant` uses none of them
- **AND** it says a release embeds a smaller runtime from bun-slim
- **AND** it does not contain `task package:cli` or `VARIANT_BUN_RUNTIME`

#### Scenario: The extension README has no Bun slim section

- **WHEN** the `variant-vscode` package README is read
- **THEN** it has no second-level heading `Bun slim`
