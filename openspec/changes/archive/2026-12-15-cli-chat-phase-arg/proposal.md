## Why

The spec skills report their phase with a separate `variant -s $slug chat phase <phase>` call. `vw-spec-start` has to wait until the worktree exists before it can report, so the report is a later step and the chat shows no phase while `create` runs. The skill also opens with discovery commands (`ls`, `git worktree list`) to find the main tree and the worktree path, because the output of `create` names only the worktree. And the shell prefix the docs give agents, `eval "$(mise hook-env -s bash; set -x)"`, runs `set -x` in the command substitution's subshell, so it never traces anything.

## What Changes

- Add an optional global option `--chat-phase <phase>` (also `--chat-phase=<phase>`), accepted before and after the command name like `--slug`. The value is one of the eight phases of `variant chat phase`. It is taken out of the arguments before the command parses them.
- A command that creates or reuses a worktree (`create`, `provision`, `up`, `watch`) reports the phase as soon as that worktree exists and before mise install, provisioning, or the watch start. Every other command reports it before the command runs. The report is what `variant chat phase <phase>` does (same chat lookup, same editor request), and in text output it prints the same one line.
- A failed report never fails the command. `--json` and `--yaml` output stays one document: the phase is recorded and the line is not printed.
- The text output of `create`, `up` and `watch` gains a `maintree:` line under `worktree:`, holding the main checkout of the repository, so a caller has both paths without discovery.
- The `vw-spec-start` skill runs `variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start` directly from the main tree, with no `ls`, `git`, or worktree discovery, and loses its separate report step.
- Fix the shell prefix agents run, in `AGENTS.md`, `CONTRIBUTING.md`, and the skills that repeat it: `cd {dir} && eval "$(mise hook-env -s bash)"; set -x;`, so `set -x` runs in the shell that runs the commands. (`eval "$(mise hook-env -s bash); set -x"` is a syntax error: the output of `hook-env` ends in a newline and the `;` that follows is a bare separator.)

Non-goals:

- No change to the library, MCP tools, or the `variant chat phase` command itself.
- `--chat-phase` is not a flag of the library command definitions, so MCP tools and webview forms do not gain it.
- The other three spec skills keep their `variant -s $slug chat phase <phase>` steps.
- No `maintree` field in `--json` or `--yaml` output.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `variant-cli/global-options`: the global `--chat-phase` option, when it reports, what it prints, and that a failure does not fail the command.
- `variant-cli/variant-text`: `maintree:` line in the text of `create`, `up` and `watch`.
- `variant-cli/completions`: `--chat-phase` and its eight phases are offered for every command.
- `meta/spec-skills`: `vw-spec-start` reports `start` through `--chat-phase=start` on `create` and has no numbered report step; the shell prefix of the skills.
- `docs/site`: the CLI page's *Global flags* table has a `--chat-phase` row.

## Impact

- `packages/variant-api`: `create`, `provision`, `up` and `watch` accept an `onWorktree` callback in their options, called once the worktree exists.
- `packages/variant-cli`: new `chat-phase-flag.ts` (parse and report), the `chat` command shares its report with the flag, `text.ts` prints `maintree:`, help, completions.
- `.agents/skills/vw-spec-*`, `AGENTS.md`, `CONTRIBUTING.md`, `scripts/spec-skills.spec.ts`.
- `README.md`, `docs/guide/cli.md`, `docs/guide/commands.md`, `CHANGELOG.md`.
- `minimumVariantVersion` in `packages/variant-vscode/src/variant-version.ts` does not change: the extension does not call the flag.
