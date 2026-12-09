## ADDED Requirements

### Requirement: Init documents the workspace migration

The `variant init` section of the Commands page SHALL explain `--bootstrap` (`yes` or `no`, default `no`): with `yes`
the directory is not renamed or removed, its entries move into `{main}`, `{main}` is the last segment of the `origin`
URL or else the directory's basename, unless `--main-dir` names it, and `--symlinks`, `mise.local.toml`, and `--mise-trust` then follow
`variant bootstrap` before the other init steps run in `{main}`. That section SHALL say that `mise.local.toml`,
`.specstory`, `_ref`, `_reference`, and names that start with `_v-` stay at the folder. That section SHALL link to the Workspace page. The
Workspace page SHALL say that `variant init --bootstrap=yes` migrates a checkout that is already the open folder, that
the folder is not renamed, and SHALL link to `/guide/commands#variant-init`.

#### Scenario: Commands page

- **WHEN** the `variant init` section of the built Commands page is read
- **THEN** it contains `--bootstrap`, `--symlinks`, `--main-dir`, `--mise-trust`, and `mise.local.toml`
- **AND** it contains `.specstory`, `_ref`, `_reference`, and `_v-`
- **AND** it says the folder is not renamed
- **AND** it links to `/guide/workspace`

#### Scenario: Workspace page

- **WHEN** the built Workspace page is read
- **THEN** it contains `variant init --bootstrap=yes`
- **AND** it links to `/guide/commands#variant-init`
- **AND** it says the open folder is not renamed
