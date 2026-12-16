# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.2.0] - 2026-12-16

### Added

- Claude Code sessions are renamed from their first prompt in VS Code and in Cursor, with a `custom-title` line in the transcript. A tab that is already open can keep its old title until it is reopened.
- The machine stays awake while a Claude Code session of the window is working or running a shell command.
- The rename commands, `renameChat`, `renameChatFromPrompt` and `setChatEmoji` take Claude Code sessions as well, and **Rename active chat** falls back to the Claude Code session of the window that was updated last.
- `chat-renamer.providers.enabled` switches `Claude Code Extension` and `Cursor/Grok Build IDE` on or off.

### Changed

- An editor that is not Cursor and has no Cursor agent-host API, such as VS Code, sets up without a warning; the log says so once at info level. Cursor without it is still an error.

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

### Release notes

- feat(variant-vscode): show detected values in onboarding by @jubr in https://github.com/jubr/variant-worktrees/pull/110
- feat: migrate an open checkout with variant init by @jubr in https://github.com/jubr/variant-worktrees/pull/111
- docs: options tables and yes/no init flags by @jubr in https://github.com/jubr/variant-worktrees/pull/112

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.1.0...v0.1.1

## [0.1.0] - 2026-12-07

### Added

- The command `chat-renamer.setChatEmoji(id, emoji)` puts an emoji in front of a chat title, or replaces the one it has, and returns the new title. A leading emoji no longer counts when chat titles are compared and numbered.
- `registerChatRenamer` takes `onTitleEvent`, called for every chat title event the renamer receives, so a host can act on chats Cursor loads at startup.
- `registerChatRenamer` takes `onExistingChats`, called after every existing-chats run that is not off with the chats Cursor lists and the window of the run (`notBeforeMs`, `startedAtMs`, `days`, `trigger`).
- `setChatEmoji` logs at trace, and at debug when the CLI calls it through the editor socket.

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

### Release notes

- fix(variant-api): absolute worktree placeholder and bun-on-PATH warning by @jubr in https://github.com/jubr/variant-worktrees/pull/75
- fix(variant-vscode): ship icon-128.png so the onboarding panel icon loads by @jubr in https://github.com/jubr/variant-worktrees/pull/77
- docs: cross-linked, structured documentation and the variants key removed by @jubr in https://github.com/jubr/variant-worktrees/pull/76

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.10...v0.0.11

## [0.0.10] - 2026-11-17

### Changed

- `chat-renamer.awake.cmd` runs whatever command is set, not only `/usr/bin/caffeinate -disu -w ${extensionHostPid}`. It is split on spaces and run without a shell, and `${extensionHostPid}` is replaced with the host's pid. The command is tried once at startup for up to 1 second with no chat running. A command that cannot be executed, or exits within 1 second, logs one `[awake]` warning per command, right after the startup line when it fails at startup. A command that does not wait on `${extensionHostPid}` can outlive a host that is killed. Changing `awake.cmd` while a chat is in a turn replaces the process with the new command.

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

- Awake follows this window's turn events and also polls the first 20 last-focused composers every 5 seconds. The startup line names `agentHost+poll` or `poll`. `variant.log.highVolumeCategories` is an opt-in checkbox list whose first entry is `awake.agentHostEvents`. The standalone key is `chat-renamer.log.highVolumeCategories`.
- `chat-renamer.awake.cmd` replaces `awake.what`. The default is the detected `/usr/bin/caffeinate -disu -w ${extensionHostPid}`.
- `chat-renamer.awake.graceDelaySecs` defaults to `180`.

### Release notes

- feat(vscode): highlight the variant of the active file by @jubr in https://github.com/jubr/variant-worktrees/pull/62
- feat(chat-renamer): follow turn events while awake by @jubr in https://github.com/jubr/variant-worktrees/pull/63
- feat(variant-cli): change directory with -C before config is read by @jubr in https://github.com/jubr/variant-worktrees/pull/64
- feat: comment where variant config values come from by @jubr in https://github.com/jubr/variant-worktrees/pull/65
- feat: native tty watches with reattach and SIGINT quit by @jubr in https://github.com/jubr/variant-worktrees/pull/66

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.8...v0.0.9

## [0.0.8] - 2026-11-11

### Added

- Holds the Mac awake with one `caffeinate` process per host while a chat in that host is taking a turn or generating, including tool work of that turn. A chat in another workspace does not count. `chat-renamer.awake.when` is `chatsActive` (default) or `never`. `chat-renamer.awake.what` `screen` (default) runs `caffeinate -disu -w <host-pid>`; `cpu` runs `caffeinate -dis -w <host-pid>`. The child exits when that host exits. `chat-renamer.awake.graceDelaySecs` (default `60`, `0` stops at once) keeps that process after the last turn. An open, selected, or idle chat does not count. The enable setting does not turn this off.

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

### Release notes

- feat(variant-vscode): show the variants tree on the activity bar by @jubr in https://github.com/jubr/variant-worktrees/pull/35
- feat: use the worktree config and cache runtime state by @jubr in https://github.com/jubr/variant-worktrees/pull/36
- feat: keep reads working when the database is down by @jubr in https://github.com/jubr/variant-worktrees/pull/37

**Full Changelog**: https://github.com/jubr/variant-worktrees/compare/v0.0.6...v0.0.7

## [0.0.6] - 2026-11-05

### Changed

- A title event for a chat that already existed at startup, and the decision that skips it (`before startup`), are
  logged at Trace. A title event after startup stays at Debug.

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

### Added

- When the first prompt of a new chat cannot be read, the first 5 such chats since the editor started get a Trace entry (`[title-event] unreadable`) showing what Cursor's store held, and the first one shows a warning notification.

## [0.0.3] - 2026-10-28

### Added

- Every title event Cursor delivers is logged at Debug level (`[title-event] event session=… title=…`), also later events of a chat, so the log shows whether an event arrived.

## [0.0.2] - 2026-10-27

### Added

- `chat-renamer.titleEventPromptLines` (default 10): how many lines of a new chat's first prompt the title event tests for a rename request.
- One `[title-event] decision` log line per new chat: whether a slash command or pattern matched, which pattern, the decision and the reason. The prompt lines read are logged at Trace level.

### Changed

- The log is a log output channel, so **Developer: Show Logs…** lists it and its level can be set. Log entries are leveled and structured (`[category] message key=value`).
- A rename that fails shows a notification with the cause. **Rename active chat** says why a chat was not renamed.

# [0.0.1]

- Extracted from the Variant extension: `/chat-rename` and `/rename-chat`, activation patterns, numbered titles, `titleEvent` and `hook` triggers.
