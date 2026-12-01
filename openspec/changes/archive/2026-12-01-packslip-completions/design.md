## Context

`packslip.yaml` signs six bare executables (`variant-<version>-<os>-<arch>[.exe]`) with `jdx/packslip`, using `artifacts: dist/*` and `bin: variant`; this change moves `bin` into `release.toml`. The CLI already prints completions with `variant completions zsh|bash|fish` without a config, a database or a git repository.

packslip resource docs (<https://packslip.dev/docs/resources/>):

- `completion` resources have sources `archive`, `asset`, `repo`, `exec`. The artifacts are bare executables, and an `archive` entry never applies to a bare executable. The tool generates the completions, so `exec` is the fit.
- An `exec` command's first word must be a `bin` name of the release. It is split on whitespace, no shell. An `exec` completion must list its `shells` and put `{shell}` in its command or `env`.
- Consumers generate `exec` completions on demand and cache them. An `exec` entry is not separately signed: it is pinned by the verified executable.

release.toml with the action (<https://packslip.dev/docs/publishing/>): pass `manifest: release.toml`, check the repository out first. The action always passes `--project`, `--version`, `--tag`, `--commit`, `--url-base`, `--notes-url`, `--source-repo`, which replace the file's values. The action's `bin` input is passed as `--bin`.

## Goals / Non-Goals

**Goals:**

- Signed bundle declares `completion` for `bash`, `zsh`, `fish` of the `variant` executable.
- The signing job keeps `contents: read`, gains no new permission, and still downloads only the six executables.

**Non-Goals:**

- No static completion scripts, `cli-spec`, man page, SBOM, or skill resources.
- No PowerShell or other shells: `variant completions` supports only the three.
- No change to release assets or `SHA256SUMS`.

## Decisions

### `exec` source, one entry for three shells

```toml
[[resource]]
kind = "completion"
bin = "variant"
shells = ["bash", "zsh", "fish"]
exec = ["variant", "completions", "{shell}"]
```

- Always right for the version the user runs: no generated file to keep in sync (`variant completions` already derives from the command definitions).
- Alternative, a static script per shell as an `asset` or `repo` entry: needs generation in the workflow and drifts from the executable. Rejected.
- Scope: unscoped, since every artifact is `variant`. Windows executables get it too; Windows users of bash/zsh/fish (Git Bash) can use it.
- Alternative flag form (`resources:` input of the action) rejected: the request is a `release.toml`, which is also where later resources (man pages) belong.

### `release.toml` content

```toml
project = "github.com/jubr/variant-worktrees"
bin = ["variant"]

[source]
repo = "https://github.com/jubr/variant-worktrees"
```

plus the `[[resource]]` above. `project` and `[source]` are overridden by the action (from the workflow's repository), so they are descriptive: they make the file usable alone with `packslip create --manifest release.toml` and cannot disagree with CI. `version`, `url_base`, `tag` and `commit` are left out: they change per release, and the action sets them. The resource carries `bin = "variant"` as well, because `exec` must name a release executable.

The top-level `bin` and the action's `bin: variant` input both yield `--bin variant`. `packslip create` accepts that, but records the command twice in each artifact (checked with `packslip create --key` and `packslip show`). So the executable is named in `release.toml` only, and the `bin` input leaves `packslip.yaml`. The statement then has one `variant` command per artifact, as before.

### Checkout in the signing job

The action reads a manifest only from its `manifest` input, and the file must exist in the job. The signer stays the same: consumers pin the signing workflow by repository and file path, without the ref or content (<https://packslip.dev/docs/trust/>), so editing `.github/workflows/packslip.yaml` in place needs no consumer approval. Renaming it or moving the signing step to another workflow file would. Add `actions/checkout` pinned to a full commit with `persist-credentials: false` and default depth (a single commit). The job keeps `contents: read` (enough to check out) and does not widen. Checked out ref is the dispatching ref (`main`, as the job's `if` requires), not the tag: tags before this change have no `release.toml`, and a re-sign should use the current manifest. Executables are still downloaded from the tag's release.

### Tests

`scripts/packslip-workflow.spec.ts` already asserts the workflow shape; extend it (checkout pinned, `manifest: release.toml`, no `bin` input, permissions unchanged). A new `scripts/release-toml.spec.ts` parses `release.toml` (TOML parse via a dependency the repo already has, else Bun's built-in `Bun.TOML`) and asserts kind, shells, `{shell}` placeholder, `bin`, and the absence of keys the action overrides. A further test runs the compiled/dev CLI `completions <shell>` for each listed shell and checks exit 0 and non-empty stdout, which ties the manifest to the real command.

## Risks / Trade-offs

- [`packslip create` rejects the manifest or records it wrongly] → checked with `packslip create --key … --manifest release.toml` and the action's flags against six dummy files, then `packslip show`: it accepts the file and records one resource. The first real release is checked again (task 4.3).
- [Mistyped resource is signed as written] → the spec tests above plus `packslip show` on the generated bundle in the verification task.
- [Checkout adds a third-party-ish step to the read-only job] → it is GitHub's own action, pinned to a commit, with no persisted token; the job cannot write the release.
- [Manifest from `main` signs an old tag] → accepted and documented; the manifest only adds completions, which the pinned executable must support. An old tag whose executable lacks `completions` would yield failing consumer-side generation; consumers report it and install the executable anyway.
