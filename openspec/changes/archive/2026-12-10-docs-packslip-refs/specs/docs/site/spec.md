## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Docs omit the github backend install command

Tracked files under `docs/` SHALL NOT contain a Mise command that installs or runs the CLI from the `github:jubr/variant-worktrees` backend. The forbidden forms are `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, and `mise install github:jubr/variant-worktrees`, each with or without a version suffix. The Commands page SHALL say that a Mise file that lists `github:jubr/variant-worktrees` is rewritten to `packslip:jubr/variant-worktrees`, that the version stays, and that the result says `github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees`. It SHALL say that when `packslip:jubr/variant-worktrees` is already listed the github line is removed and the result says it was ignored because `packslip:jubr/variant-worktrees` is present. The Installation page SHALL still show `mise x packslip:jubr/variant-worktrees@ -- variant init`.

#### Scenario: No github-backend install command in the docs

- **WHEN** tracked files under `docs/` are searched
- **THEN** none contain `mise use github:jubr/variant-worktrees`, `mise x github:jubr/variant-worktrees`, `mise link github:jubr/variant-worktrees`, or `mise install github:jubr/variant-worktrees`
- **AND** `docs/guide/commands.md` says a Mise file that lists `github:jubr/variant-worktrees` is rewritten to `packslip:jubr/variant-worktrees` and that the result says `github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees`
- **AND** `docs/guide/installation.md` contains `mise x packslip:jubr/variant-worktrees@ -- variant init`
