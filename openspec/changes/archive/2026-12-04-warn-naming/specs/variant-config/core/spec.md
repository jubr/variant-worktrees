## MODIFIED Requirements

### Requirement: Local runtime state

The system SHALL keep a variant's operational state in `<variant>/.cache/variant/state.yaml` and a dump of the resolved runtime detection in `<variant>/.cache/variant/runtime.yaml`. `<variant>` is the worktree directory, or the main checkout when the slug is `main`. The system SHALL NOT write `variants.local.yaml` or `.cache/variants/<slug>.yaml`.

`state.yaml` SHALL hold only `slug`, `createdAt`, `dir`, `type`, `target`, and, when known, `mode` (`up` or `watch`), `log`, and `watches`. `createdAt` and each watch `startedAt`, when present, SHALL match `YYYY-MM-DD_HH:MM:SS`: a zero-padded local date, an underscore, and a zero-padded 24-hour time, with no timezone suffix. `watches` SHALL be a record keyed by watch key; each entry holds optional `port`, `pid`, `url` and `startedAt`. `state.yaml` SHALL NOT hold a database password or a watch command. `runtime.yaml` SHALL hold the resolved detection written whenever operational state is written: the resolved database settings, the resolved watches (directory, command, port, pid and url), and the configuration path. A database password MAY be present in `runtime.yaml`.

Both files SHALL be written only when their serialized content would change. An unchanged write SHALL leave the file and its modification time alone. A missing `state.yaml` SHALL mean no operational state for that directory, except the legacy read below. The repository SHALL git-ignore `.cache/`.

A recoverable problem while reading `state.yaml`, `runtime.yaml`, a legacy `variants.local.yaml`, or a legacy `.cache/variants/<slug>.yaml` SHALL NOT fail the read and SHALL NOT fail the command that triggered it. An unknown key SHALL be ignored and SHALL produce one warning `<file>: unknown key <path>`, the same text as an unknown key in `variants.yaml`. A value that fails validation SHALL be dropped, the smallest failing value only, and its siblings SHALL be kept; that drop SHALL produce one warning that names the file and the path. A file that cannot be read or is not YAML SHALL contribute no operational state and SHALL produce one warning that names the file. A `state.yaml` that exists but cannot be used SHALL NOT fall through to a legacy file. Each warning SHALL be part of the resolved configuration. The `variant` command SHALL print it on standard error as one line starting `warning:` and SHALL still run. Standard output SHALL NOT contain that warning.

When `state.yaml` is absent, the system SHALL still read a `variants.local.yaml` in that directory, and a `.cache/variants/<slug>.yaml` whose slug is that variant, and SHALL NOT write either legacy file. A `runtime.instances` record in a legacy file SHALL be read as `watches`. Every `${NAME}` in a string of a legacy file SHALL be replaced by the environment variable `NAME` when the file is read; an unset variable leaves the template unchanged, and a `db.port` that is then not numeric SHALL be left out of the resolved state and SHALL produce a warning that names the file and the path.

#### Scenario: State read

- **WHEN** `.cache/variant/state.yaml` sets `slug: demo` and `watches.fe.port: 62060`
- **THEN** the resolved operational state carries slug `demo` and an `fe` port of 62060

#### Scenario: Runtime read

- **WHEN** `.cache/variant/state.yaml` sets `slug: demo` and `watches.fe.port: 62060`
- **THEN** the resolved operational state carries slug `demo` and an `fe` port of 62060

#### Scenario: Created time read

- **WHEN** `state.yaml` sets `createdAt: 2026-11-04_12:22:05`
- **THEN** the resolved operational state carries that `createdAt`

#### Scenario: Start time read

- **WHEN** `state.yaml` sets `watches.fe.startedAt: 2026-11-04_12:30:00`, `pid: 123` and a `url`
- **THEN** the resolved `fe` watch carries that `startedAt`, `pid` and `url`

#### Scenario: Detection dump

- **WHEN** a watch is recorded for slug `demo`
- **THEN** `runtime.yaml` in that variant directory holds the resolved database settings, the watch command, and the configuration path

#### Scenario: Write on change

- **WHEN** the operational state is written twice with the same content
- **THEN** the second write leaves the modification time of `state.yaml` unchanged

#### Scenario: Log path read

- **WHEN** `state.yaml` sets `log: /work/_v-demo/variants.watch.log`
- **THEN** the resolved operational state carries that `log`

#### Scenario: No state file

- **WHEN** a variant directory has no `.cache/variant/state.yaml` and no legacy file
- **THEN** that directory contributes no operational state

#### Scenario: No local file

- **WHEN** no `state.yaml` and no legacy file exist
- **THEN** the resolved configuration has no runtime state

#### Scenario: Database port from the environment

- **WHEN** a legacy `runtime.db.port` is `'${POSTGRES_PORT}'` and `POSTGRES_PORT` is `5433`
- **THEN** the resolved port is 5433

#### Scenario: Unset environment variable

- **WHEN** a legacy `runtime.db.port` is `'${POSTGRES_PORT}'` and `POSTGRES_PORT` is unset
- **THEN** the resolved state has no port for that database

#### Scenario: Reused database schema

- **WHEN** `state.yaml` sets `type: postgres` and `target: v_demo`
- **THEN** they validate
- **AND** a `port` of `-1` in a legacy `runtime.db` is omitted, the rest of that database block is kept, and one warning names the file and `runtime.db.port`

#### Scenario: Invalid local file

- **WHEN** `state.yaml` sets `slug: demo`, `watches.fe.pid` is `0`, and `watches.fe.startedAt` is not `YYYY-MM-DD_HH:MM:SS`
- **THEN** loading succeeds, slug `demo` is kept, that `pid` and `startedAt` are omitted, and one warning names each path

#### Scenario: Writing the runtime section

- **WHEN** operational state is written for a variant
- **THEN** `state.yaml` holds that state and `variants.local.yaml` is not created

#### Scenario: Legacy file still read

- **WHEN** a variant directory has no `state.yaml` and has `variants.local.yaml` with `runtime.slug: demo` and `runtime.watches.fe.port: 62060`
- **THEN** the resolved operational state carries slug `demo` and an `fe` port of 62060
- **AND** the read does not create `variants.local.yaml` or change it

#### Scenario: Legacy instances record

- **WHEN** a legacy `variants.local.yaml` sets `runtime.instances.fe.port: 62060` and no `runtime.watches`, and `state.yaml` is absent
- **THEN** the resolved operational state carries a `watches` record with an `fe` port of 62060

#### Scenario: Invalid state file

- **WHEN** `state.yaml` sets `slug: demo`, `watches.fe.port: 62060`, and an unknown key `colour`
- **THEN** loading succeeds, the resolved state has slug `demo` and port 62060 and no `colour`, and one warning is `<file>: unknown key colour`

#### Scenario: Old paths are not written

- **WHEN** create or watch records state for slug `demo`
- **THEN** `.cache/variant/state.yaml` exists in the variant directory and `variants.local.yaml` is not created

#### Scenario: Unknown key in the detection dump

- **WHEN** `state.yaml` is valid and `runtime.yaml` holds an unknown key
- **THEN** the operational state from `state.yaml` is kept and one warning names that key in `runtime.yaml`

#### Scenario: Unreadable operational file

- **WHEN** `state.yaml` exists and is not YAML, and a legacy `variants.local.yaml` in the same directory has a runtime slug
- **THEN** that directory contributes no operational state, one warning names `state.yaml`, and the legacy file is not read

#### Scenario: Operational warning reaches the user

- **WHEN** a user runs a `variant` command and `state.yaml` has an unknown key beside valid settings
- **THEN** stderr shows a line starting `warning:` that names the file and the key, standard output does not contain `warning:`, and the command runs as usual

### Requirement: The runtime state records the spec phase and its chats

The runtime state SHALL accept the keys `phase` and `chats`. `phase` SHALL be one of `start`, `start-done`, `iterate`, `iterate-done`, `pipeline`, `pipeline-done`, `wrapup` and `wrapup-done`. `chats.cursor` SHALL be a list of entries `{id, title, phase}` where `id` is a non-empty string, `title` is an optional non-empty string and `phase` is one of the same eight values; the order of the list SHALL be kept. Any other key in those places SHALL be ignored with one warning that names the file and the path, as for an unknown key of an operational file. Any other value SHALL be dropped with one warning that names the file and the path, and the rest of the file SHALL still be read. Both keys SHALL be written to `.cache/variant/state.yaml` and SHALL survive `clearRuntime`, which removes only `mode`, `log` and `watches`. The JSON schema of `variants.local.yaml` SHALL describe them.

#### Scenario: Round trip

- **WHEN** a runtime with `phase: iterate` and `chats.cursor: [{id: c1, phase: iterate}]` is written and read
- **THEN** the read runtime holds the same `phase` and `chats`

#### Scenario: Unknown phase

- **WHEN** `state.yaml` holds `slug: demo` and `phase: finished`
- **THEN** reading succeeds, the resolved state has slug `demo` and no `phase`, and one warning names the file and `phase`

#### Scenario: Unknown key beside a chat

- **WHEN** one `chats.cursor` entry has `id`, `phase`, and an unknown key
- **THEN** the entry keeps `id` and `phase`, the unknown key is absent, and one warning names that key

#### Scenario: Cleared runtime keeps them

- **WHEN** `clearRuntime` runs on a runtime with `mode`, `watches`, `phase: pipeline` and one chat
- **THEN** `phase` and `chats` remain and `mode` and `watches` are gone

#### Scenario: Order kept

- **WHEN** `chats.cursor` lists `c2` before `c1`
- **THEN** a read returns `c2` before `c1`
