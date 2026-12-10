## ADDED Requirements

### Requirement: Release commits the slim and variant size tables

A run of the release workflow that creates a GitHub release SHALL, after the `variant` executables exist and before it creates the tag, rewrite the two size tables of `docs/development/bun-standalone-slim.md` and of `README.md`.

The runtime table SHALL be the markdown size table copied character for character from the release notes of `bun-slim-v<X.Y.Z>-<N>` on `jubr/bun-slim`, where `<X.Y.Z>` is the exact Bun version pinned in `mise.toml` and `<N>` is the highest build number of that version. Both files SHALL name that release and link to `https://github.com/jubr/bun-slim/releases/tag/bun-slim-v<X.Y.Z>-<N>`. The notes of `bun-slim-v1.4.5-3` hold this table, and a copy SHALL keep every character of it:

```markdown
| Target | Upstream Bun | `bun-alone` | vs. upstream | `bun-slim` | vs. upstream |
| --- | ---: | ---: | ---: | ---: | ---: |
| linux-x64 | 102.7 MiB | 75.1 MiB | -26.9% | 58.0 MiB | -43.6% |
| linux-arm64 | 102.7 MiB | 73.2 MiB | -28.7% | 55.6 MiB | -45.8% |
| darwin-x64 | 93.3 MiB | 65.0 MiB | -30.4% | 47.8 MiB | -48.7% |
| darwin-arm64 | 85.2 MiB | 55.7 MiB | -34.7% | 41.5 MiB | -51.3% |
```

The variant table SHALL use that same header row, alignment row, and target order. For a target whose compile embedded the slim runtime of that same release, the code bundle SHALL be the compiled `variant` byte size minus the slim runtime byte size from that release, and each size cell SHALL be that runtime's byte size plus the bundle. A mebibyte cell SHALL be the byte size divided by 1048576, one decimal, then ` MiB`. A percent cell SHALL be the signed change from the upstream `variant` size, one decimal, then `%`. When that release has no upstream size for the target, the upstream cell and both percent cells SHALL be `-`. When the compile did not embed that slim runtime, every size cell and percent cell of that target SHALL be `-`. Windows executables SHALL NOT add a row.

Each table SHALL sit between its own pair of markers, `<!-- bun-slim-sizes:start -->` / `<!-- bun-slim-sizes:end -->` and `<!-- variant-sizes:start -->` / `<!-- variant-sizes:end -->`, in both files. A missing marker pair, or release notes with no size table, SHALL stop the run before it creates the release.

When either file changed, the run SHALL commit only those two files, the subject SHALL contain `[skip ci]`, and the run SHALL push the commit to `main` and create the release tag on that commit. When neither file changed, the run SHALL create the release tag on the commit that started the run and SHALL NOT commit. A dry run SHALL NOT commit or push. A run that finds the version already released SHALL NOT commit or push. The per-platform kilobyte step summary SHALL still be written.

#### Scenario: Notes are copied character for character

- **WHEN** the selected release notes contain the `bun-slim-v1.4.5-3` size table
- **THEN** both markdown files contain that table with the same header, alignment row, and four target rows, and no cell rewritten

#### Scenario: Variant row adds the code bundle

- **WHEN** the linux-x64 compile embedded the selected slim runtime, the upstream runtime is 209715200 bytes, the alone runtime is 157286400 bytes, the slim runtime is 104857600 bytes, and the compiled `variant` is 115343360 bytes
- **THEN** the linux-x64 row of the variant table is `| linux-x64 | 210.0 MiB | 160.0 MiB | -23.8% | 110.0 MiB | -47.6% |`

#### Scenario: Missing upstream size

- **WHEN** the linux-x64 compile embedded the selected slim runtime, the release has no upstream size, the alone runtime is 157286400 bytes, the slim runtime is 104857600 bytes, and the compiled `variant` is 115343360 bytes
- **THEN** the linux-x64 row of the variant table is `| linux-x64 | - | 160.0 MiB | - | 110.0 MiB | - |`

#### Scenario: Compile did not embed the slim runtime

- **WHEN** the linux-x64 compile embedded the default Bun runtime
- **THEN** the linux-x64 row of the variant table is `| linux-x64 | - | - | - | - | - |`
- **AND** the runtime table is still the table from the release notes

#### Scenario: Publishing run commits and tags the tables

- **WHEN** the workflow publishes a version, the tables differ from the two files, and the markers are present
- **THEN** it commits only `docs/development/bun-standalone-slim.md` and `README.md`
- **AND** the commit subject contains `[skip ci]`
- **AND** the release tag points at that commit

#### Scenario: Tables already match

- **WHEN** the workflow publishes a version and both files already contain the tables it would write
- **THEN** it does not commit
- **AND** the release tag points at the commit that started the run

#### Scenario: Dry run

- **WHEN** a maintainer dispatches the release workflow as a dry run
- **THEN** it does not commit or push

#### Scenario: Already released

- **WHEN** the release workflow finds the version already released
- **THEN** it does not commit or push

#### Scenario: Notes have no size table

- **WHEN** the selected release notes contain no size table
- **THEN** the workflow does not create the release

#### Scenario: A marker pair is missing

- **WHEN** either markdown file lacks one of the two marker pairs
- **THEN** the workflow does not create the release

#### Scenario: The kilobyte step summary still runs

- **WHEN** a platform job compiled a `variant` executable
- **THEN** that job's step summary still receives the kilobyte size table
