## MODIFIED Requirements

### Requirement: Runtime state discovery
The system SHALL offer a function that finds the local runtime states of all variants of a workspace. It SHALL read exactly `<root>/<prefix>*/.cache/variant/state.yaml`, where `<root>` is the resolved variant root and `<prefix>` the resolved `variant.prefix`, and `<main>/.cache/variant/state.yaml`, where `<main>` is the directory of the primary git worktree (a sibling of the prefixed directories, or the root itself when the root holds the main checkout). It SHALL search no other directories. It SHALL return the directory and the operational state of each file that has one. A recoverable problem in a searched file (an unknown key, a value that fails validation, or a file that cannot be read or is not YAML) SHALL follow [variant-config/core | Local runtime state](../../../../../specs/variant-config/core/spec.md#requirement-local-runtime-state): the valid remainder is returned, a file that cannot be used is not returned, and the problem is a warning rather than a skipped variant or a failed search. Environment overrides SHALL NOT apply to the returned states. When `state.yaml` is absent in a directory that would otherwise be searched, the function SHALL use the legacy read of `variants.local.yaml` in that same directory, and SHALL NOT search `.cache/variants/` as a directory of its own. A `state.yaml` that exists but cannot be used SHALL NOT fall through to that legacy read.

#### Scenario: Prefixed worktrees

- **WHEN** the root holds `_v-demo` and `_v-other`, each with a `.cache/variant/state.yaml` carrying a `slug`, and the prefix is `_v-`
- **THEN** the function returns both, each with its directory

#### Scenario: Main checkout

- **WHEN** the primary worktree is `<root>/app` and it holds a `.cache/variant/state.yaml` with `slug: main`
- **THEN** the function returns it together with the prefixed worktrees

#### Scenario: Root is the main checkout

- **WHEN** the primary worktree is the root itself and the root holds a `.cache/variant/state.yaml`
- **THEN** the function returns it

#### Scenario: Other directories ignored

- **WHEN** `<root>/scratch/.cache/variant/state.yaml` and `<root>/_v-demo/packages/x/.cache/variant/state.yaml` exist
- **THEN** neither is returned

#### Scenario: Custom prefix

- **WHEN** the prefix is `_work-` and the root holds `_v-old` and `_work-demo`, each with a state file
- **THEN** only `_work-demo` and the main checkout are searched

#### Scenario: Invalid file

- **WHEN** one `state.yaml` holds `slug: demo` and an unknown key, and another file is valid
- **THEN** both are returned, the first still carries slug `demo` and not the unknown key, and one warning names that file and that key

#### Scenario: Unreadable file

- **WHEN** one `state.yaml` is not YAML and another is valid
- **THEN** only the valid one is returned, one warning names the unreadable file, and the search does not fail

#### Scenario: Legacy file

- **WHEN** `_v-demo` has no `state.yaml` and has `variants.local.yaml` with `runtime.slug: demo`
- **THEN** the function returns `demo`

#### Scenario: File without runtime

- **WHEN** a searched `state.yaml` has watches and no `slug`
- **THEN** it is returned with those watches
