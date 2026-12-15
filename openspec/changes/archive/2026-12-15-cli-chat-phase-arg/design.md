## Context

`variant chat phase` is a CLI-only command in `packages/variant-cli/src/commands/chat.ts`; it builds a client and calls `client.chatPhase(slug, { phase, chatId?, title?, setEmoji })`. Global options (`-C`, `--log-level`, `-v`, `-s`, `--json`, `--yaml`) are taken out of `process.argv` in `cli.ts` before cleye parses, so no command definition lists them. The slug option is the template: `takeSlug` in `slug-flag.ts`.

`create`, `provision`, `up` and `watch` make the worktree inside the library (`createVariant` and `provisionVariant` call `ensureWorktree`; `prepareVariant` calls `createVariant` for `up` and `watch`). The CLI sees nothing until the whole command is done, except through the callbacks it already passes in `args` (`onStarted` for `watch`, `onProgress` for `bootstrap`). `lifecycleCommand` in `commands/lifecycle.ts` is the one place that builds those args.

## Goals / Non-Goals

**Goals:**

- `--chat-phase=<phase>` on any command; the phase lands as soon as the variant exists.
- One output line, the same as `variant chat phase`.
- `maintree:` in the start output so a skill needs no discovery.
- A shell prefix that traces.

**Non-Goals:**

- A `chatPhase` argument on library command definitions, MCP tools or webview forms.
- Changing what a phase is, or the other three skills.

## Decisions

### Parse like `--slug`, report from a shared function

`takeChatPhase(argv)` in a new `chat-phase-flag.ts` mirrors `takeSlug`: it removes `--chat-phase <v>` and `--chat-phase=<v>`, last one wins, validates against `SPEC_PHASES`, throws when the value is missing or unknown. `cli.ts` calls it beside `takeSlug`, so an invalid phase fails before anything runs, and passes the phase to `lifecycleCommand` and `cliOnlyCommands` beside `slug`. The body of `chat.ts` (flags to `client.chatPhase`, the no-chat warning, the emoji log line) moves into `reportChatPhase(client, { slug, phase, chatId?, title? })`, returning the `ChatPhaseResult`; the `chat` command and the option both call it. The option reads the chat from `CURSOR_CONVERSATION_ID` and the variant's last chat only.

Alternative: define `chatPhase` as an `ArgDefinition` of each library command. Rejected: the MCP tools and the webview forms are built from the same definitions, and a chat phase from them has no shell variable to find the chat.

### An `onWorktree` hook in the library options, not a CLI-side wrapper

For `create`, `provision`, `up` and `watch`, the CLI cannot know when the worktree exists, and the two obvious substitutes are worse. Running the report before the command fails for a new variant (no worktree, no runtime directory to record in). Running it after the command makes `start` land after `mise install` or a watch that never returns.

So `createVariant`, `provisionVariant`, `prepareVariant` and the options types of `create`, `provision`, `up` and `watch` gain `onWorktree?: (info: { slug: string; worktree: string }) => void | Promise<void>`. It is called once, after `ensureWorktree` returned and the runtime identity was recorded (`rememberCreated`), and before `installMiseInWorktree`, provisioning or the watch start. `prepareVariant` calls it itself for `main`, which has no `createVariant` call, with the checkout path. It follows the pattern of `onStarted` and travels in the `args` of `execute()`, so `commands.ts` passes it through the way it passes `onStarted`, and it is not a declared argument (MCP and webview never set it). A throw or rejection from the hook is caught by the CLI's callback, never by the library; the library does not wrap it.

`lifecycleCommand` sets `args.onWorktree` for those four commands when a phase was asked for. For every other command it reports before `definition.execute`. A command that never reached its worktree (an early error) has reported nothing, which is the right answer.

The detached watch (`watch --detach`) re-runs the CLI through `runWatchRelay` with flags rebuilt from the options (`watch.ts` line ~226), not from `process.argv`, so the relay does not see `--chat-phase` and reports nothing a second time. A test pins this.

### The report prints its line before the command output, text only

`reportChatPhase` returns the result; the option's wrapper prints `renderOutput("chat", result, ...)` when `format` is `text`. With `--json`/`--yaml` it prints nothing, because one command would otherwise write two documents. The report's failures (exceptions from `chatPhase`, the editor refusing) are logged at `warn` through `logW` and swallowed: skills pass the flag on `create`, and an editor that is not running must not stop it. An older state file or a project without `variant.phase` support is the same path.

### `maintree:` is a text-layer fact

The main tree is `primaryWorktree(cwd)`, already exported by `variant-api`. The results (`VariantRecord`, `WatchResult`, `UpResult`) stay as they are, so `--json`, `--yaml`, MCP and the webview do not change. `TextOptions` gains `maintree`, computed once in `lifecycleCommand` for `create`, `up` and `watch` (and not computed when the format is not text). `recordPairs` is shared with `status` and `list --verbose`, which do not get the line, so `create`'s layout adds the pair itself and `started()` takes it as a parameter. `pairs()` aligns it with `worktree:`. When `maintree` equals the `worktree` of the result (the `main` variant), the pair is left out.

`worktree:` already prints in the first block of `watch` through `onStarted`, so the line comes with the start block and is not delayed to the end.

### The shell prefix

`eval "$(mise hook-env -s bash; set -x)"` runs `set -x` inside `$(...)`, a subshell that exits, so the trace never reaches the shell. `eval "$(mise hook-env -s bash); set -x"` is a syntax error, because the output of `hook-env` ends in a newline and the next token is a bare `;`. The form that works is `eval "$(mise hook-env -s bash)"; set -x;`. The change replaces it in `AGENTS.md`, `CONTRIBUTING.md` and each skill that carries a copy, and pins it with a text test.

### Skill flow

`vw-spec-start` step 2 becomes one command, run from `{workspace}/{main}`: `cd {workspace}/{main} && eval "$(mise hook-env -s bash)"; set -x; variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start`. The skill says to run it as written, without listing directories or worktrees first: the workspace and main tree are given by the opened workspace, and the output reports `worktree:` and `maintree:`. The old step 3 (report) disappears and later steps renumber. `start-done` stays in `Done when`.

## Risks / Trade-offs

- [An older `variant` binary does not know `--chat-phase`: `create` fails with an unknown flag] → accepted. The old `fire-n-forget` tolerance for old binaries is lost for `start`, in exchange for one command and a phase that lands before `mise install`; the fix is to update `variant` (`mise upgrade`).
- [The report prints a line before `Created <slug>`] → intended: that is when it ran. `--json` stays clean.
- [`onWorktree` is an extra library option] → optional, undocumented for library consumers except in the options type; no MCP or webview effect.

## Migration Plan

None: the option is additive. The skills change in the same pull request, and the changelog records the new flag, the `maintree:` line, and the shell prefix.

## Open Questions

None.
