## 1. Manifest

- [ ] 1.1 Red: `scripts/release-toml.spec.ts` parses `release.toml` and asserts a `completion` resource for `bash`, `zsh`, `fish`, `bin = "variant"`, command `variant completions {shell}`, `project`, `bin = ["variant"]` and `[source] repo` as specified, and no `version`, `url_base`, `tag`, `commit`
- [ ] 1.2 Red: the same spec runs `variant completions <shell>` for each declared shell and expects exit 0 and non-empty stdout
- [ ] 1.3 Green: add `release.toml` at the repository root
- [ ] 1.4 Verified with the `packslip` CLI that `packslip create --manifest release.toml` accepts the file with the action's flags over six dummy `variant-*` files; a second `--bin variant` is recorded twice, so `bin` is passed by `release.toml` only

## 2. Workflow

- [ ] 2.1 Red: extend `scripts/packslip-workflow.spec.ts`: signing job has a checkout step pinned to a full commit with `persist-credentials: false`, the action step has `manifest: release.toml` and no `bin` input, permissions unchanged, no `contents: write`
- [ ] 2.2 Green: add the checkout step (look up the full commit of the `actions/checkout` v7 tag) before the download step of `.github/workflows/packslip.yaml`, `manifest: release.toml` and no `bin` to the packslip step
- [ ] 2.3 `task lint:workflows` passes

## 3. Docs

- [ ] 3.1 `CONTRIBUTING.md` release section: `release.toml` declares the resources of the signed bundle; the signing action overrides its release metadata
- [ ] 3.2 `docs/guide/cli.md` and `README.md` (shell completion): the signed packslip bundle declares the `bash`, `zsh` and `fish` completions
- [ ] 3.3 `CHANGELOG.md`: entry under `## Unreleased`

## 4. Verification

- [ ] 4.1 `task check:full`
- [ ] 4.2 `openspec validate --all --strict --no-interactive`
- [ ] 4.3 After the first release on `main`: `packslip show packslip.sigstore.json` lists the completions (record result in the pull request)
