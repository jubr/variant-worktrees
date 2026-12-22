# docs/site Specification

## Purpose

The published documentation site loads its own styles and product logo on GitHub Pages and presents every page in the dark document shell.

## Requirements

### Requirement: Dark document shell

Guide pages and the MCP page SHALL render in a document shell with a left sidebar of grouped links, a top navigation bar that shows the product logo and a search control, and a right-hand outline on pages that have headings. The outline SHALL list the second- and third-level headings of the page. Fenced code SHALL include a copy control. The initial appearance SHALL be dark when the reader has no stored preference, and the page SHALL include a control that switches appearance. The dark page background SHALL be `#141414`. The brand accent SHALL be `#EC0000`.

#### Scenario: Installation page shows the shell

- **WHEN** the built installation page is read
- **THEN** it includes the sidebar, a search control, the navigation logo, an outline of its headings, and a copy control on a fenced code block
- **AND** the built page selects the dark appearance when no preference is stored
- **AND** the built stylesheet sets the dark page background to `#141414` and the brand accent to `#EC0000`

#### Scenario: Appearance can be switched

- **WHEN** the built installation page is read
- **THEN** it includes a dark/light appearance switch

#### Scenario: Outline covers second and third level

- **WHEN** the documentation site configuration is read
- **THEN** the outline levels are 2 and 3
- **AND** the built Configuration page has the third-level heading `variant.abbr` and the second-level heading Templates

### Requirement: Top navigation

The top navigation SHALL include links named Configuration, CLI, and MCP, and SHALL NOT include a link named Guide. Configuration SHALL open the configuration guide. CLI SHALL open the CLI page. MCP SHALL open the MCP server page. The top navigation SHALL include a search control and a dark/light appearance switch. The top navigation SHALL link to `https://github.com/jubr/variant-worktrees`. The top navigation SHALL show the repository root `package.json` version prefixed with `v`, and that version SHALL link to `https://github.com/jubr/variant-worktrees/releases`.

#### Scenario: Section links

- **WHEN** the built installation page is read
- **THEN** the top navigation includes Configuration, CLI, and MCP, and no Guide
- **AND** Configuration targets the configuration guide
- **AND** CLI targets `/guide/cli`
- **AND** MCP targets the MCP server page

#### Scenario: Search and dark/light switch

- **WHEN** the built installation page is read
- **THEN** the top navigation includes a search control and a dark/light appearance switch

#### Scenario: Repository, version, and releases

- **WHEN** the built installation page is read
- **THEN** the top navigation links to `https://github.com/jubr/variant-worktrees`
- **AND** it shows `v` followed by the `version` in the repository root `package.json`
- **AND** that version links to `https://github.com/jubr/variant-worktrees/releases`

### Requirement: Sidebar groups

The sidebar SHALL list Getting Started, then a Variant Worktrees group, then a VSCode / Cursor group, then Chat Renamer, then Development. Getting Started SHALL be a link to the site root above the Variant Worktrees group and SHALL NOT be an item inside that group. Variant Worktrees SHALL list Overview, then Installation, then Commands, then Configuration, then CLI, then Database, then Runtime, then Workspace. VSCode / Cursor SHALL list Extension, then the MCP server, then the Socket IPC page, and those three SHALL NOT be items of the Variant Worktrees group. Chat Renamer SHALL include the page named Extension and, under it, a configuration page, and SHALL sit above Development. Development SHALL list Building, then the library. The library SHALL NOT be an item of the Variant Worktrees group. The sidebar SHALL NOT link to a guide about replacing shell scripts.

#### Scenario: Installation page lists the groups in order

- **WHEN** the built installation page is read
- **THEN** the sidebar shows Getting Started, then Variant Worktrees, then VSCode / Cursor, then Chat Renamer, then Development
- **AND** Overview precedes Installation, which precedes Commands, which precedes Configuration, which precedes CLI, which precedes Database, which precedes Runtime, which precedes Workspace
- **AND** Workspace precedes the VSCode / Cursor group, which lists Extension, then the MCP server, then the Socket IPC page
- **AND** Chat Renamer lists its configuration page under the Extension page
- **AND** Development lists Building, then the library

### Requirement: Getting started

The getting started page SHALL open with a short introduction, then explain how a variant runs, then how to install the CLI in another project. It SHALL describe Variant Worktrees as a CLI, an MCP server, a VS Code extension, and a library. It SHALL show an agent workflow and a human workflow that run `variant watch` and `variant implode` for the slug `feature-forty-two`. It SHALL document `mise use packslip:jubr/variant-worktrees` and link to `https://mise.jdx.dev`. Beside that first mention of mise it SHALL say, in prose, that the packslip backend needs a Mise `min_version` and that this repository sets `2026.11.12`. It SHALL point at the configuration guide. Its requirements SHALL name the `variant` CLI and SHALL name PostgreSQL, MySQL, and SQLite as optional. Tracked files under `docs/` SHALL NOT contain `VARIANT_API_KEY` or `cleye`.

#### Scenario: Getting started shows both workflows

- **WHEN** the built getting started page is read
- **THEN** it contains `mise use packslip:jubr/variant-worktrees` and a link to `https://mise.jdx.dev`
- **AND** near that install command it names `min_version` and `2026.11.12`
- **AND** how a variant runs precedes that install command
- **AND** it contains `variant watch -s feature-forty-two` and `cd _v-feature-forty-two`
- **AND** it names PostgreSQL, MySQL, and SQLite as optional
- **AND** it links to the configuration guide

#### Scenario: Docs omit the removed names

- **WHEN** tracked files under `docs/` are searched
- **THEN** none contain `VARIANT_API_KEY` or `cleye`

### Requirement: Docs omit the github backend install command

Tracked files under `docs/` SHALL NOT contain a Mise command that installs or runs the CLI from the `github:jubr/variant-worktrees` backend. The forbidden forms are `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, and `mise install github:jubr/variant-worktrees`, each with or without a version suffix. The Commands page SHALL say that a Mise file that lists `github:jubr/variant-worktrees` is rewritten to `packslip:jubr/variant-worktrees`, that the version stays, and that the result says `github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees`. It SHALL say that when `packslip:jubr/variant-worktrees` is already listed the github line is removed and the result says it was ignored because `packslip:jubr/variant-worktrees` is present. The Installation page SHALL still show `mise x packslip:jubr/variant-worktrees@ -- variant init`.

#### Scenario: No github-backend install command in the docs

- **WHEN** tracked files under `docs/` are searched
- **THEN** none contain `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, or `mise install github:jubr/variant-worktrees`
- **AND** `docs/guide/commands.md` says a Mise file that lists `github:jubr/variant-worktrees` is rewritten to `packslip:jubr/variant-worktrees` and that the result says `github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees`
- **AND** `docs/guide/installation.md` contains `mise x packslip:jubr/variant-worktrees@ -- variant init`

### Requirement: Building from source

Development SHALL include a Building page that documents building a checkout with Bun, `task bootstrap`, and `task build`.

#### Scenario: Building page names the toolchain

- **WHEN** the built Building page is read
- **THEN** it contains `Bun`, `task bootstrap`, and `task build`

### Requirement: Landing page uses the document shell

The landing page SHALL use the same sidebar and top navigation as the guide. It SHALL NOT hide the sidebar.

#### Scenario: Landing page shows the sidebar

- **WHEN** the built home page is read
- **THEN** it includes the sidebar and the navigation logo

### Requirement: No remote personal-site attribution

Tracked files under `docs/` and the built HTML SHALL NOT contain `zach.dev` or `statue.png`. The built site SHALL NOT include a fixed corner image.

#### Scenario: Sources omit the remote attribution

- **WHEN** tracked files under `docs/` are searched
- **THEN** none contain `zach.dev` or `statue.png`

#### Scenario: Built home page omits the remote attribution

- **WHEN** the built home page HTML is read
- **THEN** it does not contain `zach.dev` or `statue.png`
- **AND** it does not include a fixed corner image

### Requirement: Runtime page

A top-level Runtime page SHALL document how watches behave: how `up` and `watch` prepare a variant, ports, state files, the interactive keys, exit statuses, the environment read through Mise, the variables a command sees or reads as overrides, and what is detected when `variant.watches` is omitted. The Configuration page SHALL NOT repeat those sections. The Runtime page SHALL have a second-level heading Watching with the third-level headings Interactive keys, Reattaching and Exit status below it, followed by a second-level heading Up that holds what is specific to `up`. The Up section SHALL say that `up` goes through `create`, `provision` and `seed` like `watch`, SHALL NOT say that it recreates the database target, and SHALL show the disclaimer that `up` is not thoroughly tested as an info panel.

#### Scenario: Runtime holds the moved sections

- **WHEN** the built Runtime page is read
- **THEN** it has headings Runtime, Environment through Mise, Environment variables and When watches are omitted
- **AND** the built Configuration page has none of those headings

#### Scenario: Watching holds the attached-watch behavior

- **WHEN** the headings of the built Runtime page are listed in page order
- **THEN** Watching is a second-level heading and Interactive keys, Reattaching and Exit status are third-level headings directly below it
- **AND** Up is a second-level heading that follows the Exit status heading and precedes Environment through Mise

#### Scenario: Up goes through the same steps as watch

- **WHEN** the Up section of the built Runtime page is read
- **THEN** it names `create`, `provision` and `seed` and does not say that `up` recreates the database target
- **AND** it contains a VitePress info container with the disclaimer

### Requirement: Extension page

An Extension page, the first page of the VSCode / Cursor group, SHALL document the behavior of the VS Code extension: the Variants view and panel, onboarding, the MCP server it registers, and the chat renamer it embeds. It SHALL say that the panel has a variants list, a content frame and a watch log, and that a variant URL is shown only while that watch is running. It SHALL say that the extension keeps an output channel `Variant Worktrees - <slug>` for a variant's watch log, including a watch started from the CLI, and that the channel is removed when that variant is imploded. It SHALL say that a UI action's channel line ends with ` @ui`.

#### Scenario: Extension page documents the editor

- **WHEN** the built Extension page is read
- **THEN** it mentions the Variants view, Onboarding, the registered MCP server and the chat renamer

#### Scenario: Panel layout

- **WHEN** the built Extension page is read
- **THEN** it mentions the variants list, the content frame and the watch log
- **AND** it says a URL is shown only while the watch is running
- **AND** it names an output channel `Variant Worktrees - <slug>` that is removed when the variant is imploded
- **AND** it says a UI action's channel line ends with ` @ui`

### Requirement: Cross-links into the VSCode / Cursor group

Getting Started, Installation, Core, Configuration, Runtime and the library page SHALL link to the Extension page. Getting Started, Installation and the library page SHALL link to the MCP server page. Runtime SHALL link to the Socket IPC page. The Extension page SHALL link to the MCP server page and the Socket IPC page. The Extension, MCP server and Socket IPC pages SHALL each link to Installation. The Extension page SHALL link to Configuration and Runtime.

#### Scenario: Pages link into the group

- **WHEN** the built Getting Started, Installation, Core, Configuration, Runtime and library pages are read
- **THEN** each contains a link to `/guide/extension`
- **AND** the Getting Started, Installation and library pages also link to `/mcp`
- **AND** the Runtime page links to `/guide/socket-ipc`

#### Scenario: The group links back

- **WHEN** the built Extension, MCP server and Socket IPC pages are read
- **THEN** each links to `/guide/installation`
- **AND** the Extension page links to `/mcp`, `/guide/configuration` and `/guide/runtime`

### Requirement: Library page shows code

The library page SHALL consist of code examples with a one-line caption each, and SHALL link to Core for what a command does. Its configuration section SHALL be a list of deep links into the Configuration page and SHALL NOT repeat a sample `variants.yaml`.

#### Scenario: Library links into Core

- **WHEN** the built library page is read
- **THEN** it contains fenced code for `createVariantClient`
- **AND** it links to `/guide/core`

#### Scenario: Library configuration links to the options

- **WHEN** the configuration section of the built library page is read
- **THEN** it links to `/guide/configuration#variant-watches`, `/guide/configuration#variant-seed` and `/guide/configuration#variant-mise`
- **AND** it contains no fenced code

### Requirement: Configuration page structure

The Configuration page SHALL have the second-level sections *Variant options*, *Chat Renamer options*, *Database options*, *Custom Steps*, *Custom multi-tenancy steps*, *Templates* and *Unknown keys and migration*, in this order. *Variant options* SHALL give every key of `variant` in `variants.yaml` its own heading named `variant.<key>`, in alphabetical order, so other pages can link to it. Every sub-key of those options SHALL have a third-level heading of its own named with its full path (`variant.implode.maxDiffLines`, `variant.mise.binPath`, `variant.watches.<key>.dir`, `variant.steps.<name>.cmd`), directly after its parent and in alphabetical order. *Chat Renamer options* SHALL link to the Chat Renamer configuration page and has no heading per key. *Database options* SHALL have a third-level heading for every key of `db` and every key of `db.multi` (`db.ssl`, `db.multi.tenantsCmd`). The `variant.steps` section SHALL link to `overview#flow-of-steps`. *Templates* SHALL list every placeholder and environment form in a table with the columns Item, Meaning, Usage example and Usage value, and no column for the pass. *Unknown keys and migration* SHALL be the last section and SHALL NOT name a key or shape of an earlier version.

#### Scenario: Every option has an anchor

- **WHEN** the built Configuration page is read
- **THEN** each key of `variant` in the `variants.yaml` schema has a heading `variant.<key>`, for example `variant.abbr` and `variant.baseBranch`

#### Scenario: Options are alphabetical

- **WHEN** the `variant.<key>` headings of the Variant options section are listed in page order
- **THEN** they equal the same list sorted alphabetically

#### Scenario: Every sub-key has a heading

- **WHEN** the third-level headings of the built Configuration page are read
- **THEN** every sub-key path of `variant` in the `variants.yaml` schema has one, where a key below `watches` is written `variant.watches.<key>.<option>` and a key below `steps` is `variant.steps.<name>.<option>`
- **AND** the headings for every key of `db`, for `db.multi.schemaPrefix`, `db.multi.tenants` and `db.multi.tenantsCmd` exist
- **AND** all headings starting with `variant.` are in alphabetical order by full path, and so are those starting with `db.`

#### Scenario: Section order

- **WHEN** the second-level headings of the Configuration page are listed
- **THEN** they are Variant options, Chat Renamer options, Database options, Custom Steps, Custom multi-tenancy steps, Templates and Unknown keys and migration

#### Scenario: Chat Renamer options link to their page

- **WHEN** the Chat Renamer options section of the built Configuration page is read
- **THEN** it links to `/chat-renamer/configuration`
- **AND** it has no third-level heading

#### Scenario: Steps link to the flow of steps

- **WHEN** the `variant.steps` section of the built Configuration page is read
- **THEN** it links to `/guide/overview#flow-of-steps`

#### Scenario: Templates are listed in a table

- **WHEN** the Templates section of the built Configuration page is read
- **THEN** its table has the columns Item, Meaning, Usage example and Usage value, and no column Pass
- **AND** it has a row for each of `${slug}`, `${schema}`, `${storage}`, `${worktree}`, `${url}`, `${port}`, `${<watch>.port}`, `${abbr}`, `${multi.tenants}`, `${multi.schemaPrefix}`, `${NAME}`, `${NAME:-default}` and `$${`

### Requirement: Relocatable asset URLs

The built documentation site SHALL request its own stylesheets, scripts, favicons, and the navigation logo with URLs that are relative to the requesting page, so the same build works under any path. No such URL SHALL be root-absolute, and none SHALL contain the `/variant-worktrees/` prefix. Each of those URLs, resolved against its page, SHALL name a file in the build output. The site configuration SHALL set a relative base, SHALL keep the navigation logo path `/logo-256.png`, and SHALL keep `cleanUrls` off. Favicon links SHALL stay valid on pages of every depth.

#### Scenario: Home page assets are relative

- **WHEN** the built home page HTML is read
- **THEN** its stylesheet, script, favicon, and navigation logo URLs do not start with `/`
- **AND** each URL, resolved against the home page, is a file in the build output

#### Scenario: Nested pages resolve their assets

- **WHEN** the built `guide/installation.html` is read
- **THEN** its stylesheet, script, favicon, and navigation logo URLs do not start with `/`
- **AND** each URL, resolved against that page, is a file in the build output

#### Scenario: Site configuration is relocatable

- **WHEN** the documentation site configuration is read
- **THEN** its base is `./`
- **AND** the navigation logo is `/logo-256.png`
- **AND** `cleanUrls` is not enabled

### Requirement: Code does not use ligatures

Code on the documentation site, inline and fenced, SHALL show every character as typed. The built stylesheet SHALL turn font ligatures and contextual alternates off for `code` and `pre`, so `>=`, `<=`, `=>`, `!=` and `->` are not drawn as one glyph. The page text SHALL keep the typed characters.

#### Scenario: Stylesheet turns ligatures off for code

- **WHEN** the built stylesheet is read
- **THEN** a rule for `code` and `pre` sets `font-variant-ligatures` to `none`
- **AND** the same rule turns the `calt` and `liga` font features off

#### Scenario: Inline code keeps the typed characters

- **WHEN** the built Overview page is read
- **THEN** its inline code contains `VARIANT_STEP_<STEP>=no` with the characters `<`, `>` and `=` as text (escaped in HTML only)

### Requirement: Links target headings

A link from one documentation page to another SHALL target the heading that explains the topic whenever such a heading exists, as in `overview#flow-of-steps`, `core#init` and `configuration#variant-steps`. Every internal link that has a fragment SHALL name an `id` that exists in its built target page.

#### Scenario: No link has a dead fragment

- **WHEN** every internal link with a fragment in the built site is resolved against its target page
- **THEN** the target page contains an element with that `id`

#### Scenario: Pages link into the heading that explains the topic

- **WHEN** the built Getting Started, Configuration, Core, Installation, Extension and Socket IPC pages are read
- **THEN** Getting Started links to `/guide/overview#flow-of-steps`
- **AND** the `variant.steps` section of Configuration links to `/guide/overview#flow-of-steps`
- **AND** Core links to Configuration headings, not to the top of Configuration, where it names a key
- **AND** Socket IPC links to `/guide/runtime`, the Extension page links to `/guide/runtime#watching`

### Requirement: Internal links resolve

Every internal link in a built page of the documentation site (a link that is not to another origin), resolved against its page, SHALL name a file in the build output, and when it has a fragment, an element with that `id` in that file. This covers links in the page content, the navigation bar, the sidebar and the footer, including links written as raw HTML.

#### Scenario: Every internal link names a file

- **WHEN** every internal `href` of every built HTML page is resolved against its page
- **THEN** each resolves to a file in the build output, where a path without extension or with a trailing slash names the `.html` file or the `index.html` of that path

#### Scenario: The check sees links the build does not

- **WHEN** the test collects links from the built pages
- **THEN** it includes the navigation and sidebar links and at least one link in the page content

### Requirement: Configuration schema is documented

Every property path below the top-level sections `db`, `variant` and `chatRenamer` of the `variants.yaml` JSON schema (`packages/variant-config/variants.yaml.schema.json`, which the `variant-config` and `chat-renamer-config` packages generate) SHALL have a heading of its own on the Configuration page or the Chat Renamer configuration page, named with the full path. A path through a user-chosen name SHALL be written with a placeholder: `<key>` for a watch and `<name>` for a step. The former per-variant state schema `variants.local.yaml.schema.json` is exempt.

#### Scenario: Every schema path has a heading

- **WHEN** all property paths of the `variants.yaml` JSON schema are listed (objects and leaves, such as `db.ssl`, `db.multi.tenantsCmd`, `variant.supervise.readyTimeoutSeconds` and `chatRenamer.awake.cmd`)
- **THEN** each one is the text of a heading of the built Configuration page or the built Chat Renamer configuration page

#### Scenario: A key without documentation fails

- **WHEN** a property is added to the schema and no heading is added
- **THEN** the documentation test fails and names the path

### Requirement: Configuration keys are links

Every inline-code mention in the documentation of a full key path that has a heading on the Configuration page or the Chat Renamer configuration page, such as `variant.baseBranch`, `variant.mise.binPath`, `variant.watches.<key>.dir`, `db.multi`, `chatRenamer.trigger` or `chatRenamer.awake.when`, SHALL be a link to that heading. A heading is exempt from this, and so is fenced code.

#### Scenario: A mentioned key links to its heading

- **WHEN** the built pages are read
- **THEN** each inline `code` element outside a heading and outside fenced code whose text is the path of a heading of the Configuration or the Chat Renamer configuration page is the content of a link to that heading
- **AND** the check finds at least one such mention on each of Overview, Runtime, Core, Library and Extension

#### Scenario: Chat Renamer pages link to the Chat Renamer keys

- **WHEN** the built Chat Renamer overview page mentions `chatRenamer.trigger`
- **THEN** the mention links to `/chat-renamer/configuration#chatrenamer-trigger`

### Requirement: Overview steps are short and link to commands

Each builtin step of the Overview that is also a command (`create`, `provision`, `watch`, `down`, `deprovision`, `implode`) SHALL be a minimal explanation of what the step does, of at most 60 words, with no list, no table, no flag or option list and no configuration example. It SHALL end with the sentence ``More details at Commands [`variant <command>`](commands#variant-<command>).``, linking to the section of that command in Commands. That sentence SHALL be the last line of the explanation's paragraph, with no blank line before it, not a paragraph of its own. What the step no longer says SHALL be in that Commands section. A step that is not a command, `seed`, SHALL keep its full explanation and full configuration example, and SHALL link to the headings of the keys it uses, such as `variant.steps`. The Overview SHALL show `VARIANT_STEP_<STEP>=no` as typed.

#### Scenario: Command steps are short and end with a Core link

- **WHEN** the section of each of `create`, `provision`, `watch`, `down`, `deprovision` and `implode` in the built Overview page is read
- **THEN** it has at most 60 words before the sentence `More details at Commands` and contains no list, table or fenced code
- **AND** that sentence is in the last paragraph of the section, which also holds the explanation, and it ends with a link whose text is `variant <command>` and whose target is `/guide/commands#variant-<command>`, and a period

#### Scenario: The seed step keeps its explanation and example

- **WHEN** the section `seed` of the built Overview page is read
- **THEN** it contains fenced YAML that sets the `seed` step
- **AND** it links to the Configuration heading of `variant.steps`
- **AND** it has no `More details at` sentence

#### Scenario: Custom steps keep their examples

- **WHEN** the built Configuration page is read
- **THEN** its Custom Steps and Custom multi-tenancy steps sections each contain fenced YAML
- **AND** the multi-tenancy section links to the Configuration headings of `db.multi`

#### Scenario: Core carries what the Overview drops

- **WHEN** the built Commands page is read
- **THEN** its `variant provision` and `variant deprovision` sections link to the Configuration headings of `variant.steps` and `db.multi`
- **AND** its `variant watch` section names `--reprovision`

### Requirement: MCP tools have a heading each

The MCP server page SHALL group its tools under the second-level sections *Basic commands*, *Lifecycle commands*, and *Chat*, in that order, and SHALL NOT use a second-level heading *Available tools*. *Basic commands* SHALL hold `variant_bootstrap`, `variant_init`, `variant_config`, `variant_list` and `variant_status` as third-level headings, in that order. *Lifecycle commands* SHALL hold `variant_create`, `variant_provision`, `variant_up`, `variant_watch`, `variant_down`, `variant_deprovision` and `variant_implode` as third-level headings, in that order. That membership and order of *Basic commands* and *Lifecycle commands* SHALL match the Commands page: the same commands, with `variant ` written as `variant_`. *Chat* SHALL hold `variant_chat_phase` as its only third-level heading. Each tool section under *Basic commands* and *Lifecycle commands* SHALL link to the section of the same command in Commands (`variant_init` to `/guide/commands#variant-init`), with the link text ``variant <command>``, SHALL state only what differs from that command, and SHALL show a table of the parameters the tool takes. The `variant_chat_phase` section SHALL link to ``variant chat`` on the CLI page (`/guide/cli#variant-chat`), SHALL state that the caller passes the chat id, that the tool call does not include it, that the tool does not read `CURSOR_CONVERSATION_ID` or `CLAUDE_CODE_SESSION_ID`, and SHALL show a table of the parameters the tool takes. Arguments a tool fixes itself SHALL NOT be in the table. The page SHALL NOT have a Testing section.

#### Scenario: One heading per registered tool

- **WHEN** the second-level headings of the built MCP page are listed
- **THEN** *Basic commands* precedes *Lifecycle commands*
- **AND** *Chat* follows *Lifecycle commands*
- **AND** none is named Available tools
- **AND** the third-level headings below Basic commands are `variant_bootstrap`, `variant_init`, `variant_config`, `variant_list`, `variant_status`
- **AND** the third-level headings below Lifecycle commands are `variant_create`, `variant_provision`, `variant_up`, `variant_watch`, `variant_down`, `variant_deprovision`, `variant_implode`
- **AND** the third-level headings below Chat are `variant_chat_phase`

#### Scenario: No Testing section

- **WHEN** the headings of the built MCP page are listed
- **THEN** none is named Testing

#### Scenario: Each tool links to Core and lists its parameters

- **WHEN** the section of a tool under Basic commands or Lifecycle commands in the built MCP page is read
- **THEN** it links to the Commands heading of the command of that name, and the link text is `variant <name>`
- **AND** its table has one row per argument the tool takes
- **AND** the table has no row for an argument the tool fixes

#### Scenario: Chat phase links to the CLI page and names the chat id source

- **WHEN** the `variant_chat_phase` section of the built MCP page is read
- **THEN** it links to `/guide/cli#variant-chat` and the link text is `variant chat`
- **AND** the parameter rows are `slug`, `phase`, `chatId`, `title`
- **AND** `phase` and `chatId` carry the mandatory mark
- **AND** `slug` and `title` do not
- **AND** the `chatId` description tells the caller to pass the unchanged output of `printenv CURSOR_CONVERSATION_ID` and says the tool call does not include the chat id

### Requirement: Chat Renamer configuration page structure

The Chat Renamer configuration page SHALL be structured like the Configuration page: it SHALL open with an Options section, SHALL give every key of `chatRenamer` in the `variants.yaml` schema a third-level heading named `chatRenamer.<key>` and every sub-key a third-level heading named with its full path (`chatRenamer.awake.when`), in alphabetical order, and SHALL end with the editor settings that are not `variants.yaml` keys.

#### Scenario: Every chat renamer key has a heading

- **WHEN** the built Chat Renamer configuration page is read
- **THEN** each key and sub-key of `chatRenamer` in the `variants.yaml` schema has a third-level heading of its full path, for example `chatRenamer.trigger` and `chatRenamer.awake.graceDelaySecs`

#### Scenario: The defaults of activationPatterns are shown

- **WHEN** the `chatRenamer.activationPatterns` section of the built Chat Renamer configuration page is read
- **THEN** its YAML snippet lists exactly the default activation patterns of `chat-renamer-config`, in order

#### Scenario: Chat renamer headings are alphabetical

- **WHEN** the `chatRenamer.` headings of the Options section are listed in page order
- **THEN** they equal the same list sorted alphabetically by full path

### Requirement: No earlier configuration shapes in the docs

The documentation SHALL NOT name configuration keys or shapes of earlier versions. Files that use them SHALL keep loading, without any mention in the docs.

#### Scenario: Docs omit the earlier names

- **WHEN** tracked files under `docs/` are searched
- **THEN** none contain `variant.instances`, `variant.reservedPorts`, `reservedPorts`, `variants.local.yaml` or `.cache/variants/`
- **AND** none says that `{{...}}` templates, a list of `steps` or a `run` key without `cmd` still load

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

### Requirement: Sentences are on separate lines

Prose in the Markdown files under `docs/`, and in `CONTRIBUTING.md` and `AGENTS.md` at the repository root, SHALL put each sentence on a line of its own, which Markdown renders as one paragraph. Consecutive sentences MAY share a line while the line stays below 100 characters. This applies to paragraphs and list items, and not to headings, tables, fenced code, HTML or front matter. A repository test SHALL fail for a file whose prose differs from what the rule produces, and a script SHALL rewrite a file to comply.

#### Scenario: A long sentence has its own line

- **WHEN** a paragraph holds two sentences of which the combined line would be 100 characters or more
- **THEN** they are on two lines

#### Scenario: Short sentences share a line

- **WHEN** two consecutive sentences together are shorter than 100 characters
- **THEN** a file that puts them on separate lines fails the test

#### Scenario: Every docs file complies

- **WHEN** the rule is applied to each tracked Markdown file under `docs/`
- **THEN** the result equals the file

#### Scenario: The contributor files comply

- **WHEN** the rule is applied to `CONTRIBUTING.md` and `AGENTS.md`
- **THEN** the result equals the file
- **AND** the script that rewrites the docs rewrites those two files as well

### Requirement: Installation offers the extension first

The installation page SHALL describe installing Variant Worktrees into the reader's existing project as three numbered steps and SHALL NOT repeat what `variant init` does. Step 1 SHALL tell how to install mise (Homebrew and `mise.run`) and SHALL tell the reader to activate it with `mise activate`. Step 2 SHALL offer two ways, in this order. Way 2a, *Extension for VSCode and Cursor*, SHALL say it is tested with Cursor, SHALL name the **Variant Worktrees** extension, SHALL name installing it from the Extensions view of the editor as a way, SHALL link to its pages on the Visual Studio Marketplace and Open VSX, SHALL say that the extension can run the init logic, and SHALL send the reader to its **Onboarding** instructions. Way 2b SHALL show `mise x packslip:jubr/variant-worktrees@ -- variant init` run from the project directory (with a prompt of the form `my-project/ $`), SHALL show example output of that command, and SHALL link to the `variant init` section of Commands (`/guide/commands#variant-init`) for what `init` does and for its flags. Step 3 SHALL tell the reader to review `variants.yaml` and SHALL show an example of it. The page SHALL NOT document installing the TypeScript library or the MCP server; the Development section SHALL. No tracked file under `docs/` SHALL contain `npm install`, `npx` or `bun add`.

#### Scenario: Extension flavor comes first

- **WHEN** the built installation page is read
- **THEN** the extension way precedes the `variant init` way
- **AND** it names the **Variant Worktrees** extension, Cursor and Onboarding, and Homebrew and `mise.run`
- **AND** it links to `https://marketplace.visualstudio.com/items?itemName=jubr.variant-worktrees` and `https://open-vsx.org/extension/jubr/variant-worktrees`

#### Scenario: Steps are in order

- **WHEN** the built installation page is read
- **THEN** its second-level headings are, in order, the mise installation, the extension (*Extension for VSCode and Cursor*), the `variant init` way and the review of `variants.yaml`
- **AND** the extension way precedes the `variant init` way
- **AND** it names Homebrew, `mise.run` and `mise activate`

#### Scenario: Extension way

- **WHEN** the extension section of the built installation page is read
- **THEN** it names the **Variant Worktrees** extension, Cursor and Onboarding, and says it can run the init logic
- **AND** it links to `https://marketplace.visualstudio.com/items?itemName=jubr.variant-worktrees` and `https://open-vsx.org/extension/jubr/variant-worktrees`

#### Scenario: init way links instead of repeating

- **WHEN** the `variant init` section of the built installation page is read
- **THEN** it contains `mise x packslip:jubr/variant-worktrees@ -- variant init` and example output in fenced code
- **AND** it links to `/guide/commands#variant-init`
- **AND** the page does not contain the words `.gitignore` or `mise.toml` outside fenced code

#### Scenario: variants.yaml is reviewed

- **WHEN** the last section of the built installation page is read
- **THEN** it contains fenced YAML with a `variant:` key
- **AND** it links to the Configuration page

### Requirement: db.multi points to the multi-tenancy steps

The `db.multi` section of the Configuration page SHALL link to the heading *Custom multi-tenancy steps* of the Configuration page (`/guide/configuration#custom-multi-tenancy-steps`).

#### Scenario: db.multi links the worked example

- **WHEN** the section `db.multi` of the built Configuration page is read
- **THEN** it links to `/guide/configuration#custom-multi-tenancy-steps`

### Requirement: Palette Commands

The Extension page and the Chat Renamer Extension page SHALL each have a second-level section *Palette Commands* that lists every command the extension shows in the command palette, by its title, and says what it does.

#### Scenario: Both extension pages list their commands

- **WHEN** the built Extension page and the built Chat Renamer Extension page are read
- **THEN** each has the heading *Palette Commands*

### Requirement: Workspace page

A page *Workspace*, the last page of the Variant Worktrees group, SHALL describe an ideal workspace for the tool. It SHALL show an ASCII tree whose root directory is `vw` and which holds the main checkout, one or two `_v-*` variant worktrees as siblings of it, `AGENTS.md`, `CONTRIBUTING.md` and `.agents` as symlinks into the main checkout (marked as such), and a `_ref` directory that `.cursorindexingignore` names. It SHALL give the reasoning for the layout, including why the worktrees are siblings of the primary checkout on `main`. Its section *Starting from this layout* SHALL show `variant bootstrap --url <repository>` as the way to create the layout for a new project, say that it replaces the manual steps that the section lists after it, and link to `/guide/commands#variant-bootstrap`.

#### Scenario: Workspace page shows and explains the layout

- **WHEN** the built Workspace page is read
- **THEN** it has a fenced tree that starts at `vw` and shows `_ref`, `.cursorindexingignore`, the three symlinks and at least one `_v-` directory
- **AND** it explains why the worktrees are siblings of the main checkout

#### Scenario: Workspace page offers bootstrap

- **WHEN** the section *Starting from this layout* of the built Workspace page is read
- **THEN** it shows a `variant bootstrap` command line and links to `/guide/commands#variant-bootstrap`

### Requirement: Site layout

The pages of the site SHALL live in directories that match the sidebar: `index.md` is Getting Started and the landing page, `guide/` holds the Variant Worktrees pages (Overview, Installation, Commands, Configuration, CLI, Database, Runtime, Workspace), `vscode/` holds Extension, MCP server and Socket IPC, `chat-renamer/` holds the Chat Renamer pages, and `development/` holds Building and the library. The Commands page is `guide/commands`. What belongs to the command line itself (the global flags, which include the slug, and the shell completions) SHALL be on `guide/cli`. The library page SHALL hold the command definitions. Where another requirement names a page by an earlier URL or as Core, the page of this layout applies.

#### Scenario: Pages are where the sidebar says

- **WHEN** the built site is listed
- **THEN** it has `index.html`, `guide/commands.html`, `guide/cli.html`, `guide/database.html`, `vscode/extension.html`, `vscode/mcp.html`, `vscode/socket-ipc.html` and `development/library.html`
- **AND** it has no `guide/index.html`, `guide/core.html` or `cli-vscode-webview.html`
- **AND** the built library page has the heading Command definitions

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

### Requirement: Command links carry the command line

Every link in the documentation to the heading of a command (`/guide/commands#variant-<name>` or `/guide/cli#variant-<name>`) SHALL have as its text the inline code of that heading, ``variant <name>``, and not the bare name. This includes links inside the Commands and the CLI page. No link SHALL use a bare command anchor such as `commands#create`.

#### Scenario: Link text matches the heading

- **WHEN** the built pages are read
- **THEN** each link whose target is a heading of the Commands page or of the CLI-only commands has a single code element as its content, and its text equals the text of the target heading

#### Scenario: No bare command anchors

- **WHEN** tracked Markdown under `docs/` and the README are searched
- **THEN** none links to `commands#create`, `commands#init` or another `commands#<bare name>`, nor to `cli#mcp-server` or `cli#completions`

### Requirement: Configuration options are separated by a rule

On the Configuration page, every option heading (the third-level headings of *Variant options* and *Database options*) except the first below its section heading SHALL be preceded by a horizontal rule that carries the class `option-sep`. The stylesheet SHALL give that rule and the option heading that follows it less vertical space than a regular rule and a regular third-level heading have.

#### Scenario: A rule precedes each option

- **WHEN** the built Configuration page is read
- **THEN** each third-level heading of Variant options and Database options other than the first of each section is directly preceded by an `hr` element with the class `option-sep`

#### Scenario: The rule is tighter than the default

- **WHEN** the built stylesheet is read
- **THEN** a rule for `hr.option-sep` sets a vertical margin smaller than the VitePress default of 24px, and a rule for the heading after it sets a top margin smaller than 32px

### Requirement: Overview starts with Installation and ends with next steps

The Overview SHALL have a second-level section *Installation* directly before *Flow of Steps*, as a short explanation that links to the Installation page (`/guide/installation`). The *Flow of Steps* SHALL begin with `create`. The Overview SHALL NOT contain the sections *Custom Steps* and *Custom multi-tenancy steps*; the Configuration page holds them. The last section of the Overview SHALL be the second-level heading *Next steps*. It SHALL be a list whose items each say in a phrase what the reader does or finds there, with a link, and SHALL link to: the Extension (`/vscode/extension`); the Workspace page (`/guide/workspace`) for setting up a workspace around a Git project; the options of `variants.yaml` (`/guide/configuration#variant-options`); the commands of the command line (`/guide/cli` and `/guide/commands`); and Runtime (`/guide/runtime`).

#### Scenario: Installation comes before the flow

- **WHEN** the built Overview page is read
- **THEN** the second-level heading *Installation* is directly followed by the second-level heading *Flow of Steps*
- **AND** the *Installation* section links to `/guide/installation`
- **AND** the first third-level heading below *Flow of Steps* is `create`

#### Scenario: Custom steps moved out

- **WHEN** the built Overview page is read
- **THEN** it has no heading *Custom Steps* and no heading *Custom multi-tenancy steps*

#### Scenario: Next steps end the page

- **WHEN** the built Overview page is read
- **THEN** its last second-level heading is *Next steps*
- **AND** that section is a list whose items link to `/vscode/extension`, `/guide/workspace`, `/guide/configuration#variant-options`, `/guide/cli`, `/guide/commands` and `/guide/runtime`

### Requirement: Custom steps are documented on the Configuration page

The Configuration page SHALL hold the second-level section *Custom Steps*, directly after *Database options*. It SHALL show a step `migrations` with `cmd`, `dir`, `env`, `filterLinesRegex` and `runAfter: seed` in fenced YAML, and SHALL say that `runBefore` and `runAfter` name a builtin step or another custom step, linking to the headings of those keys. It SHALL say that several steps with the same `runBefore` or the same `runAfter` run in the order in which they are written in `variants.yaml`. It SHALL show a step `custom1` with `runAfter: watch` and say that `variant watch` then runs create, provision, seed, watch and custom1. The second-level section *Custom multi-tenancy steps* SHALL follow it, directly before *Templates*, show the multi-tenant example (`schemaPrefix`, `tenantsCmd`, `provision`, `seed`, `migrations` and `deprovision`) in fenced YAML, and link to the headings of `db.multi` and `db.multi.schemaPrefix`.

#### Scenario: Custom steps show their order

- **WHEN** the section *Custom Steps* of the built Configuration page is read
- **THEN** it contains fenced YAML with `runAfter: seed`
- **AND** it says that several steps with the same `runBefore` or `runAfter` run in the order they are defined
- **AND** it contains fenced YAML with a step `custom1` and `runAfter: watch`, and names create, provision, seed, watch and custom1 in that order

#### Scenario: Multi-tenancy steps keep their example

- **WHEN** the section *Custom multi-tenancy steps* of the built Configuration page is read
- **THEN** it contains fenced YAML that sets `provision`, `seed`, `migrations` and `deprovision`
- **AND** it links to the Configuration headings of `db.multi` and `db.multi.schemaPrefix`

### Requirement: Database page

The Database page, `guide/database`, SHALL open with a short introduction that says how the database is found (explicit `db` in `variants.yaml`, else Mise and process environment values, else SQLite), that a variant gets a PostgreSQL or MySQL schema or a SQLite file of its own, and that `variant create` prints it. It SHALL have the second-level sections *PostgreSQL*, *MySQL and MariaDB* and *SQLite*, in this order. Each section SHALL show an explicit `db` block of `variants.yaml` in fenced YAML and a file layout in a fenced `text` tree that names `variants.yaml`, `mise.toml` and `mise.local.toml`, and SHALL say that `mise.local.toml` holds the values that must not be committed and is not committed. *PostgreSQL* and *MySQL and MariaDB* SHALL show the `[env]` table of `mise.local.toml` in fenced TOML with the password, and the `db` block SHALL refer to it as `${POSTGRES_PASSWORD}` or `${MYSQL_PASSWORD}`, never as the value. They SHALL also show the variant's connection as `variant create` prints it, with the password as `***`, and the autodetected form where `variants.yaml` has no `db` at all. *MySQL and MariaDB* SHALL say that MariaDB is the type `mysql` and name `MARIADB_*` and `mariadb://`. *SQLite* SHALL say that `db.database` is the full absolute or relative file name, that `${slug}` stands for the slug, that a relative name is resolved in the worktree of the variant, and that without any setting the file is `.cache/variants/${slug}.sqlite`, and SHALL show the layout of a main checkout with one variant worktree and the file in each. It SHALL show `SQLITE_DATABASE` in `mise.local.toml` as the detected form. The page SHALL NOT contain a real credential, and every password in an example SHALL be a placeholder.

#### Scenario: Sections in order

- **WHEN** the second-level headings of the built Database page are listed
- **THEN** they are PostgreSQL, MySQL and MariaDB, SQLite, in that order

#### Scenario: Secrets live in mise.local.toml

- **WHEN** the PostgreSQL section of the built page is read
- **THEN** it has a fenced YAML `db` block with `password: ${POSTGRES_PASSWORD}`, a fenced `text` layout that lists `mise.local.toml`, and a fenced TOML block whose `[env]` table sets `POSTGRES_PASSWORD`
- **AND** the YAML block does not contain the password value

#### Scenario: Create output

- **WHEN** the PostgreSQL section is read
- **THEN** it shows a `database:` line of the form `postgres://<user>:***@<host>:<port>/<database>`

#### Scenario: SQLite file layout

- **WHEN** the SQLite section is read
- **THEN** it says that `db.database` is the full file name, absolute or relative, and shows a tree in which the main checkout and a `_v-` worktree each hold `.cache/variants/<slug>.sqlite`

### Requirement: Configuration page documents SQLite database files

The Configuration page SHALL document `db.database` for every type: the database name for PostgreSQL and MySQL, and for SQLite the full file name, absolute or relative, with the note that a relative name is resolved in the worktree of the variant and `${slug}` stands for the slug. It SHALL link to the Database page. It SHALL NOT have a heading `db.filename` and SHALL say, in *Unknown keys and migration*, that `db.filename` was renamed `db.database` and is rewritten by the migration.

#### Scenario: SQLite note

- **WHEN** the `db.database` section of the built Configuration page is read
- **THEN** it says that for SQLite the value is the full absolute or relative file name, mentions `${slug}`, and links to `database`

#### Scenario: No filename heading

- **WHEN** the third-level headings of the Database options section are listed
- **THEN** none is `db.filename` and `db.database` is among them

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

### Requirement: Init documents the workspace migration

The `variant init` section of the Commands page SHALL explain `--bootstrap` (`yes` or `no`, default `no`): with `yes`
the directory is not renamed or removed, its entries move into `{main}`, `{main}` is the last segment of the `origin`
URL or else the directory's basename, unless `--main-dir` names it, and `--symlinks`, `mise.local.toml`, and `--mise-trust` then follow
`variant bootstrap` before the other init steps run in `{main}`. That section SHALL say that `mise.local.toml`,
`.specstory`, `_ref`, `_reference`, and names that start with `_v-` stay at the folder. That section SHALL say that linked git worktrees move next to `{main}` and keep their directory names, and that a locked worktree that would have to move, or a destination that is taken, refuses before anything moves. That section SHALL link to the Workspace page. The
Workspace page SHALL say that `variant init --bootstrap=yes` migrates a checkout that is already the open folder, that
the folder is not renamed, that linked git worktrees move next to the checkout and keep their names, and SHALL link to `/guide/commands#variant-init`.
The `variant_init` section of the MCP server page SHALL say that `layout` includes the linked worktrees.

#### Scenario: Commands page

- **WHEN** the `variant init` section of the built Commands page is read
- **THEN** it contains `--bootstrap`, `--symlinks`, `--main-dir`, `--mise-trust`, and `mise.local.toml`
- **AND** it contains `.specstory`, `_ref`, `_reference`, and `_v-`
- **AND** it says the folder is not renamed
- **AND** it contains `linked git worktrees move next to` and `keep their names`
- **AND** it contains `locked` and `before anything moves`
- **AND** it links to `/guide/workspace`

#### Scenario: Workspace page

- **WHEN** the built Workspace page is read
- **THEN** it contains `variant init --bootstrap=yes`
- **AND** it links to `/guide/commands#variant-init`
- **AND** it says the open folder is not renamed
- **AND** it contains `linked git worktrees move next to`

#### Scenario: MCP server page

- **WHEN** the `variant_init` section of the built MCP server page is read
- **THEN** the paragraph that contains `layout` also contains `linked worktrees`

### Requirement: Bun standalone slim size tables

The Bun standalone slim page (`docs/development/bun-standalone-slim.md`, published as `development/bun-standalone-slim.html`) SHALL show two size tables for one `jubr/bun-slim` release.

The page SHALL name that release as `bun-slim-v<X.Y.Z>-<N>` and SHALL link to `https://github.com/jubr/bun-slim/releases/tag/bun-slim-v<X.Y.Z>-<N>`. `<X.Y.Z>` SHALL be the exact Bun version pinned in `mise.toml`. `<N>` SHALL be the highest build number of that version on `jubr/bun-slim`.

The first table SHALL be the markdown size table in that release's notes, character for character: the same header row, the same alignment row, and the same target rows, with no added column and no reformatted cell.

The second table SHALL use that same header row, that same alignment row, and the same targets in the same order. A size cell SHALL be the compiled `variant` executable for that target with that runtime embedded, in mebibytes with one decimal (`1 MiB` = 1048576 bytes) and a ` MiB` suffix. A percent cell SHALL be the signed change from the upstream `variant` size to that cell, one decimal, with a `%` suffix. The page SHALL NOT contain a size table whose columns are `Runtime inside` or `Saved vs. default Bun`.

The page SHALL still link to `https://github.com/jubr/bun-slim` and to `docs/slim/compiler.md`, `docs/slim/bun-standalone.md`, and `docs/slim/bun-slim.md` on the `slim` branch of that repository.

#### Scenario: Built page shows both tables in one shape

- **WHEN** the built `development/bun-standalone-slim.html` is read
- **THEN** it contains two tables whose cells include `Upstream Bun`, `bun-alone`, `vs. upstream`, and `bun-slim`
- **AND** each table lists `linux-x64`, then `linux-arm64`, then `darwin-x64`, then `darwin-arm64`

#### Scenario: The single-platform kilobyte table is gone

- **WHEN** the built `development/bun-standalone-slim.html` is read
- **THEN** it does not contain `Saved vs. default Bun`

#### Scenario: The page still points at bun-slim

- **WHEN** the built `development/bun-standalone-slim.html` is read
- **THEN** it links to `https://github.com/jubr/bun-slim`
- **AND** it links to `compiler.md`, `bun-standalone.md`, and `bun-slim.md` under `docs/slim/` on that repository

### Requirement: The Global flags table lists --chat-phase

The table of *Global flags* on the CLI page SHALL have a row `--chat-phase <phase>`, after the `-s` row, that lists the eight phases, says that the report runs once the worktree exists for `create`, `provision`, `up` and `watch` and before the command for the others, that text output prints the line of `variant chat phase` and `--json` and `--yaml` print nothing extra, and that a failed report does not fail the command. The Commands page options tables SHALL NOT have the row. Every example in the documentation that shows the text output of `variant create` SHALL show the `maintree:` line under `worktree:`.

#### Scenario: Row present

- **WHEN** the built CLI page is read
- **THEN** the Global flags table has a `--chat-phase` row directly after the `-s` row, and names `start-done` and `wrapup-done`

#### Scenario: Not a command option

- **WHEN** the options tables of the Commands page are read
- **THEN** none has a `--chat-phase` row

#### Scenario: Create examples

- **WHEN** a documentation example shows the output of `variant create`
- **THEN** the line after `worktree:` starts with `maintree:`

### Requirement: variant ui describes the browser page

The `variant ui` section of the CLI page SHALL say that the browser page shows the product favicon, a variants list, a content frame and a watch log, and that the list header shows the product icon and the app version.

#### Scenario: CLI page names the browser layout

- **WHEN** the `variant ui` section of the built CLI page is read
- **THEN** it mentions the favicon, the variants list, the content frame and the watch log
- **AND** it says the list header shows the product icon and the app version

### Requirement: CLI chat table shows the quiet mark

The phase table under `variant chat` on the CLI page SHALL keep the eight phases and their emoji. The `wrapup-done` row SHALL sit on the right-hand done side of that table. The emoji cell of `wrapup-done` SHALL show 🎁 and SHALL append ✔️, so the done column names both the present of the wrap-up chat and the quiet mark of the other listed chats.

#### Scenario: wrapup-done cell names both marks

- **WHEN** the phase table under `variant chat` of the built CLI page is read
- **THEN** the `wrapup-done` row is on the right-hand side of the table
- **AND** its emoji cell contains 🎁 and ✔️
