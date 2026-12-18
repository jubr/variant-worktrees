# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

### Added

- **Variant: Show Logs** (`variant.showLogs`) shows the Variant Worktrees log channel in the Output panel. While Option (Alt) is held, the gear in the Variant Worktrees tree title becomes the output icon and runs it.
- The variants list header shows the product icon and the app version.
- The Variants panel has a variants list, a content frame and a watch log. A URL is shown only while that watch is running. The extension keeps an output channel `Variant Worktrees - <slug>` for the watch log, including a watch started from the CLI, and removes that channel when the variant is imploded. A UI action's channel line ends with `@ui`.

## [0.2.0] - 2026-12-16

### Fixed

- The tree's phase emoji uses one anchor, x 8 and y 8.5.
- The editor socket is `.vscode/vw.sock` and has fallback paths in a temporary directory, so a workspace in a deep directory gets a socket instead of silently none. A path that cannot be bound is a warning in the Variant Worktrees log channel, and a socket that cannot be bound anywhere is an error.

### Added

- The extension warns when the `variant` command that Mise provides is older than the extension needs, with a `mise upgrade` button.
- Claude Code sessions are renamed from their first prompt, get their phase and the emoji of that phase on their title, and are listed in `runtime.chats.claudeCode` of the variant.
- A Claude Code session reports its phase with `variant chat phase` (`CLAUDE_CODE_SESSION_ID` or `--chat-id`) or the `variant_chat_phase` tool, and gets the emoji on its title through the socket.
- `variant.providers.enabled` switches `Claude Code Extension` and `Cursor/Grok Build IDE` on or off.

### Release notes

- fix: bind the editor socket on a short path list by @jubr in https://github.com/jubr/variant-worktrees/pull/119
- fix(variant-vscode): share one anchor for tree emoji by @jubr in https://github.com/jubr/variant-worktrees/pull/120
- feat(variant-cli): report a chat phase with --chat-phase by @jubr in https://github.com/jubr/variant-worktrees/pull/121
- feat(vscode): support Claude Code sessions in the editor extensions by @jubr in https://github.com/jubr/variant-worktrees/pull/122

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.1.2...v0.2.0

## [0.1.2] - 2026-12-11

### Release notes

- feat: migrate github mise tool to packslip by @jubr in https://github.com/jubr/variant-worktrees/pull/114
- docs: show current bun-slim and variant sizes by @jubr in https://github.com/jubr/variant-worktrees/pull/116
- feat(mcp): record a chat phase from the caller id by @jubr in https://github.com/jubr/variant-worktrees/pull/115
- feat: move linked worktrees when onboarding a checkout by @jubr in https://github.com/jubr/variant-worktrees/pull/117

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.1.1...v0.1.2

## [0.1.1] - 2026-12-09

### Changed

- The Variants tree shows no play control on a down row whose directory has no watches. A watch is one that row's play would start. Dropping those watches hides play without a reload.
- The onboarding dialog is titled **Initialize into workspace**. Its intro names Variant Worktrees and says database and watches only when those would be written, without naming the type or the watch keys, and always ports. The mise checkbox reads `Add variant-cli to mise.toml`. Cancel and Initialize sit at the right. A `test:watch` script is not a detected watch. A collapsed **Detected values** list under the variants.yaml checkbox shows the preview. Prefix and its input sit on one row. The dialog icon is 40×40. The tree welcomes stay `viewsWelcome` with no icon: `Variant Worktrees is not initialized in this workspace.` and `Variant Worktrees is not initialized, but no worktrees have been created yet.` The notification is `Detected <detected>, want to bootstrap Variant Worktrees in this repo?` with **Bootstrap Variant Worktrees**.

### Release notes

- feat(variant-vscode): show detected values in onboarding by @jubr in https://github.com/jubr/variant-worktrees/pull/110
- feat: migrate an open checkout with variant init by @jubr in https://github.com/jubr/variant-worktrees/pull/111
- docs: options tables and yes/no init flags by @jubr in https://github.com/jubr/variant-worktrees/pull/112

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.1.0...v0.1.1

## [0.1.0] - 2026-12-07

### Added

- The variants app shows the spec phase emoji of a variant before its slug. The Variant Worktrees tree uses that emoji, at 50% saturation, as the row icon, or `vw-mini-icon.svg` when there is none, centered in a gray square that is dark gray in a dark theme and a darker light gray in a light theme with no outline. A running row shows a green circle after the slug and does not recolor the slug. A down row shows no circle. The tree label is the slug, and the tooltip names the phase.
- The spec phase emoji of the view and the app follows `variant.phase.emoji` in `variants.yaml`.
- The `variant.setChatEmoji` command and the `setChatEmoji` request on the editor socket put an emoji in front of a chat title; `variant chat phase` uses them.
- When Cursor reports the title of a chat that has no emoji and is named after an active variant, the extension reads the chat's prompts (Cursor's store, else the agent transcripts) and gives it the emoji of the highest spec skill it started, an entry in the variant's chats, and its part in the variant's phase. `variant.phase.titleEmoji: ignore` turns it off, and also refuses `setChatEmoji` requests.
- The `setChatEmoji` request also records the chat: an emoji of a spec phase on a title that names an active variant adds the chat to `runtime.chats.cursor` and raises the phase of the variant. That recording logs under `[phase]`.
- The harvest also covers the chats whose first prompt is within `variant.renameExistingDays`, at startup and when the setting changes, so older chats that Cursor does not report get their phase.
- `[phase]` lines are at trace. A title that names no active variant is not logged. `variant list` is not written on the channel, from any origin. `setChatEmoji` from the CLI is a debug line; any other call is a trace line.
- The harvest logs under `[harvest]`. A window lists the variants once, drops titles that have an emoji without a log line, and finishes with a debug line `[harvest] done` and its counts.
- `variant.phase.treeEmoji: hide` takes the phase emoji out of the Variant Worktrees tree and the app. The tree then uses the monochrome mark `vw-mini-icon.svg`.

### Release notes

- ci(publish): Marketplace trusted publishing by @jubr in https://github.com/jubr/variant-worktrees/pull/88
- docs(openspec): sync-archive marketplace-trusted-publishing by @jubr in https://github.com/jubr/variant-worktrees/pull/89
- feat(variant-api): strip clear-screen codes from watch output by @jubr in https://github.com/jubr/variant-worktrees/pull/90
- fix(init): minimal variants.yaml, packslip mise tool, fresh config in the editor by @jubr in https://github.com/jubr/variant-worktrees/pull/91
- feat(config): detect the default git branch and write it with init by @jubr in https://github.com/jubr/variant-worktrees/pull/92
- fix(variant-cli): log ipc write failed at debug by @jubr in https://github.com/jubr/variant-worktrees/pull/93
- fix(variant-ipc): destroy a stalled editor socket so the CLI exits by @jubr in https://github.com/jubr/variant-worktrees/pull/94
- chore(mise): require mise with packslip, tidy tools, contributing tweaks by @jubr in https://github.com/jubr/variant-worktrees/pull/96
- ci: report slim runtime release and sizes in the branch step summary by @jubr in https://github.com/jubr/variant-worktrees/pull/97
- feat(config)!: db.database, db.type and one MySQL database per variant by @jubr in https://github.com/jubr/variant-worktrees/pull/98
- fix(chat-renamer): awake no longer held by stale composer rows by @jubr in https://github.com/jubr/variant-worktrees/pull/99
- fix(example): packslip tool, shared Bun pin, installs; implode from a vanished directory by @jubr in https://github.com/jubr/variant-worktrees/pull/100
- feat(release): ship shell completions in the packslip bundle by @jubr in https://github.com/jubr/variant-worktrees/pull/101
- test(variant-api): database smoke tests as a third test class by @jubr in https://github.com/jubr/variant-worktrees/pull/102
- ci(docs): deploy docs when a release is created by @jubr in https://github.com/jubr/variant-worktrees/pull/103
- feat: add variant bootstrap by @jubr in https://github.com/jubr/variant-worktrees/pull/104
- feat: record the spec phase and show it as an emoji by @jubr in https://github.com/jubr/variant-worktrees/pull/106
- feat: warn on a bad operational file and quiet the editor log by @jubr in https://github.com/jubr/variant-worktrees/pull/107
- feat(vscode): tree title launch, settings, and hosted UI by @jubr in https://github.com/jubr/variant-worktrees/pull/105
- feat(variant-vscode): phase icons in the variant tree by @jubr in https://github.com/jubr/variant-worktrees/pull/108

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.13...v0.1.0

## [0.0.13] - 2026-11-25

### Release notes

- test: stop leaking watch processes and bound hung test runs by @jubr in https://github.com/jubr/variant-worktrees/pull/81
- feat(variant-api): watch cleans up when its worktree disappears by @jubr in https://github.com/jubr/variant-worktrees/pull/82
- feat: start the MCP server with variant mcp by @jubr in https://github.com/jubr/variant-worktrees/pull/83
- docs: group commands, global -s/--slug and -v, extended --help by @jubr in https://github.com/jubr/variant-worktrees/pull/84
- docs: getting started, Installation first, custom steps in Configuration by @jubr in https://github.com/jubr/variant-worktrees/pull/86
- feat: slim Bun runtime for compiled variant executables by @jubr in https://github.com/jubr/variant-worktrees/pull/85

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.12...v0.0.13

## [0.0.12] - 2026-11-19

### Release notes

- docs: restructure the site, remove variant.seed and the API reference by @jubr in https://github.com/jubr/variant-worktrees/pull/79

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.11...v0.0.12

## [0.0.11] - 2026-11-18

### Fixed

- The Initialize Variant panel shows its icon in the installed extension. The vsix did not contain `media/icon-128.png`.

### Release notes

- fix(variant-api): absolute worktree placeholder and bun-on-PATH warning by @jubr in https://github.com/jubr/variant-worktrees/pull/75
- fix(variant-vscode): ship icon-128.png so the onboarding panel icon loads by @jubr in https://github.com/jubr/variant-worktrees/pull/77
- docs: cross-linked, structured documentation and the variants key removed by @jubr in https://github.com/jubr/variant-worktrees/pull/76

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.10...v0.0.11

## [0.0.10] - 2026-11-17

### Changed

- `variant.awake.cmd` runs whatever command is set, not only `/usr/bin/caffeinate -disu -w ${extensionHostPid}`. It is split on spaces and run without a shell, and `${extensionHostPid}` is replaced with the host's pid. The command is tried once at startup for up to 1 second with no chat running. A command that cannot be executed, or exits within 1 second, logs one `[awake]` warning per command, right after the startup line when it fails at startup. A command that does not wait on `${extensionHostPid}` can outlive a host that is killed. Changing `awake.cmd` while a chat is in a turn replaces the process with the new command.
- The editor socket `.vscode/variant-worktrees.sock` is removed when the extension host exits without a clean deactivation, as long as the process still runs its exit handlers. A killed host (SIGKILL) still leaves the file, and the next start replaces it.
- Stopping the socket listener, and so deactivating the extension, no longer waits for clients that keep a connection open. Those connections are closed.

### Release notes

- fix(variant-ipc): remove the editor socket on stop with clients and on process exit by @jubr in https://github.com/jubr/variant-worktrees/pull/68
- feat(hk): nested per-package hk with check:changed/all/full by @jubr in https://github.com/jubr/variant-worktrees/pull/69
- fix(ci): package the vsix as a late workflow step by @jubr in https://github.com/jubr/variant-worktrees/pull/70
- feat(chat-renamer): run any awake.cmd, warn once when it fails by @jubr in https://github.com/jubr/variant-worktrees/pull/71
- feat(example): commit root variants.yaml, rename watch scripts, sqlite events by @jubr in https://github.com/jubr/variant-worktrees/pull/72
- docs: spruce up the documentation and make the site relocatable by @jubr in https://github.com/jubr/variant-worktrees/pull/73

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.9...v0.0.10

## [0.0.9] - 2026-11-13

### Added

- Awake follows this window's turn events and also polls the first 20 last-focused composers every 5 seconds. The startup line names `agentHost+poll` or `poll`. `variant.log.highVolumeCategories` is an opt-in checkbox list whose first entry is `awake.agentHostEvents`.
- `variant.awake.cmd` replaces `awake.what`. The default is the detected `/usr/bin/caffeinate -disu -w ${extensionHostPid}`.
- `variant.awake.graceDelaySecs` defaults to `180`.
- A focused file inside the main checkout or a variant worktree highlights that row in a visible Variant Worktrees tree and does not take editor focus.

### Release notes

- feat(vscode): highlight the variant of the active file by @jubr in https://github.com/jubr/variant-worktrees/pull/62
- feat(chat-renamer): follow turn events while awake by @jubr in https://github.com/jubr/variant-worktrees/pull/63
- feat(variant-cli): change directory with -C before config is read by @jubr in https://github.com/jubr/variant-worktrees/pull/64
- feat: comment where variant config values come from by @jubr in https://github.com/jubr/variant-worktrees/pull/65
- feat: native tty watches with reattach and SIGINT quit by @jubr in https://github.com/jubr/variant-worktrees/pull/66

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.8...v0.0.9

## [0.0.8] - 2026-11-11

### Added

- The embedded chat renamer holds the Mac awake with one `caffeinate` process per host while a chat in that host is taking a turn or generating, including tool work of that turn. A chat in another workspace does not count. `variant.awake.when` is `chatsActive` (default) or `never`. `variant.awake.what` `screen` (default) runs `caffeinate -disu -w <host-pid>`; `cpu` runs `caffeinate -dis -w <host-pid>`. The child exits when that host exits. `variant.awake.graceDelaySecs` (default `60`, `0` stops at once) keeps that process after the last turn. An open, selected, or idle chat does not count. `variant.enable` does not turn this off.
- The extension registers the `variant` MCP server for the open workspace in Cursor and VS Code. The `mcp.json` snippet stays the setup for other clients.

### Changed

- Startup expands the Explorer **Variant Worktrees** section without taking focus. The one-time onboarding notification focuses that section.
- Onboarding initializes the main checkout when the opened workspace folder has no `.git` directory.

### Release notes

- feat: publish local bleeds beside the checkout by @jubr in https://github.com/jubr/variant-worktrees/pull/39
- feat(cli): print the version banner and build time by @jubr in https://github.com/jubr/variant-worktrees/pull/40
- docs(agents): spell out variant lifecycle by @jubr in https://github.com/jubr/variant-worktrees/pull/42
- Initialize onboarding in the main checkout by @jubr in https://github.com/jubr/variant-worktrees/pull/43
- ci(release): sign variant executables with packslip by @jubr in https://github.com/jubr/variant-worktrees/pull/44
- feat: fast-forward the start branch with --pull-ff by @jubr in https://github.com/jubr/variant-worktrees/pull/45
- feat: remove the local branch on implode by @jubr in https://github.com/jubr/variant-worktrees/pull/46
- feat: install Mise tools when creating a worktree by @jubr in https://github.com/jubr/variant-worktrees/pull/47
- feat(vscode): register the MCP server from the extension by @jubr in https://github.com/jubr/variant-worktrees/pull/48
- feat: consolidate logs onto one event by @jubr in https://github.com/jubr/variant-worktrees/pull/49
- Record workflow rules and fix CLI text by @jubr in https://github.com/jubr/variant-worktrees/pull/51
- fix(variant-vscode): expand the section without taking focus by @jubr in https://github.com/jubr/variant-worktrees/pull/52
- feat(chat-renamer): hold the Mac awake during a chat turn by @jubr in https://github.com/jubr/variant-worktrees/pull/50
- test(cli): expect sanitized version slug by @jubr in https://github.com/jubr/variant-worktrees/pull/54
- test: colocate package specs and nest cursor modules by @jubr in https://github.com/jubr/variant-worktrees/pull/55
- Log quietly in temporary directories and quote shell commands by @jubr in https://github.com/jubr/variant-worktrees/pull/56
- feat: share one watch log and wait for the last ready URL by @jubr in https://github.com/jubr/variant-worktrees/pull/57
- fix(chat-renamer): reap caffeinate with the host by @jubr in https://github.com/jubr/variant-worktrees/pull/58
- fix(chat-renamer): ignore a leftover generation id by @jubr in https://github.com/jubr/variant-worktrees/pull/59
- fix(chat-renamer): treat unfinished runs as active by @jubr in https://github.com/jubr/variant-worktrees/pull/60

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.7...v0.0.8

## [0.0.7] - 2026-11-06

### Added

- An activity-bar **Variant Worktrees** tree lists the same rows as the Explorer section, with icon `vw-mini-icon.svg`.

### Release notes

- feat(variant-vscode): show the variants tree on the activity bar by @jubr in https://github.com/jubr/variant-worktrees/pull/35
- feat: use the worktree config and cache runtime state by @jubr in https://github.com/jubr/variant-worktrees/pull/36
- feat: keep reads working when the database is down by @jubr in https://github.com/jubr/variant-worktrees/pull/37

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.6...v0.0.7

## [0.0.6] - 2026-11-05

### Added

- The same rewrite adds the `yaml-language-server` schema header to a configuration file that has none.
- A configuration that uses `instances` or `reservedPorts` is rewritten to `watches` and `ports.range` when
  `variants.yaml` is tracked by git and clean; a warning with the actions **Open file** and **Undo** names the change.
- A variant row with a URL has **Open url** immediately left of the run control. It opens the URL in the external
  browser, or in a Cursor browser tab while Alt is held. The muted explosion asks whether to pass `--force` instead of
  doing nothing. A failed watch, down, or implode shows the error in a notification.

### Changed

- **Breaking:** the view and the panel use `watches` for what they called instances (the rows, the runtime state).
- Play, stop and implode run in the item's directory: the variant worktree, or the main checkout for `main`. `create`
  and `watch` of an explicit slug from the variant root succeed, and a `variants.yaml` symlink in that root is a warning.

### Release notes

- feat: schema warnings, port range, instances to watches, config migration by @jubr in https://github.com/jubr/variant-worktrees/pull/25
- feat: variant init, Mise environment, and editor onboarding by @jubr in https://github.com/jubr/variant-worktrees/pull/26
- feat(api)!: trace dirty worktrees in the implode report by @jubr in https://github.com/jubr/variant-worktrees/pull/27
- fix: watch from the variant root and quiet startup title events by @jubr in https://github.com/jubr/variant-worktrees/pull/28
- feat: make the explorer section easier to use by @jubr in https://github.com/jubr/variant-worktrees/pull/29
- fix(chat-renamer): rename the chat the user is working in by @jubr in https://github.com/jubr/variant-worktrees/pull/30
- feat: postgres multi-schema variants by @jubr in https://github.com/jubr/variant-worktrees/pull/31
- feat: start new variant worktrees at --from by @jubr in https://github.com/jubr/variant-worktrees/pull/32
- feat(variant-vscode): force dirty implode and open row URL by @jubr in https://github.com/jubr/variant-worktrees/pull/33

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.5...v0.0.6

## [0.0.5] - 2026-11-03

### Release notes

- ci(release): run publish-extensions after release via workflow_run by @jubr in https://github.com/jubr/variant-worktrees/pull/16
- feat: split variant.main from variant.root; git-ignore worktrees inside main by @jubr in https://github.com/jubr/variant-worktrees/pull/17
- feat(variant-api)!: status command, text output with --json/--yaml, richer list by @jubr in https://github.com/jubr/variant-worktrees/pull/18
- feat(variant-cli)!: variant-cli package, variant-api runs on Node 22.13+ by @jubr in https://github.com/jubr/variant-worktrees/pull/19
- feat: variants view, panel, and variant ui by @jubr in https://github.com/jubr/variant-worktrees/pull/21
- feat(config)!: reshape instance env, url, implode and container settings by @jubr in https://github.com/jubr/variant-worktrees/pull/20
- feat: shell completions for zsh, bash, and fish by @jubr in https://github.com/jubr/variant-worktrees/pull/22
- feat(release): task release:prepare, shorter tagline, drop broken README image by @jubr in https://github.com/jubr/variant-worktrees/pull/23

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.4...v0.0.5

## [0.0.4] - 2026-10-29

### Fixed

- Chats are renamed again on Cursor builds that keep a chat's message headers in separate store rows instead of the chat record. The first prompt is read from the new layout and falls back to the older one, so builds that worked before still work. Before, such chats were ignored with `no first prompt`.
- `variant --version` and `--help` report the package version instead of a fixed `v0.0.1`.

### Added

- When the first prompt of a new chat cannot be read, the first 5 such chats since the editor started get a Trace entry (`[title-event] unreadable`) showing what Cursor's store held, and the first one shows a warning notification.

### Changed

- The extension description and README tagline: `Isolated worktree+db for agents+yourself :: watches, seed, implode :: cli, mcp & vscode`. The README now tells why and how first, and links to the online docs.

### Removed

- **BREAKING** The `switch` command: it is no longer listed as a refused lifecycle command and fails as an unsupported editor request. `variant switch`, the `variant_switch` MCP tool, `client.switch()` and `switchWorktree` are gone from the library and CLI.

## [0.0.3] - 2026-10-28

### Added

- Every title event Cursor delivers is logged at Debug level (`[title-event] event session=… title=…`), also later events of a chat, so the log shows whether an event arrived.

## [0.0.2] - 2026-10-27

### Added

- `variant.titleEventPromptLines` (default 10) and the `chatRenamer.titleEventPromptLines` option of `variants.yaml`: how many lines of a new chat's first prompt the title event tests.
- One `[title-event] decision` log line per new chat, and the prompt lines read at Trace level.

### Changed

- The **Variant Worktrees** log is a log output channel, listed by **Developer: Show Logs…**.
- A rename that fails shows a notification with the cause.

# [0.0.1]

- Created this extension!
