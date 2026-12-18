import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createExtensionLogChannel,
  cursorStateDbPath,
  locateClaudeTranscript,
  readFirstPrompt,
  readProviders,
  readUserPrompts,
  registerChatRenamer,
  resolveClaudeConfigHome,
} from "chat-renamer";
import {
  type LogEvent,
  LogLevel,
  platformToken,
  renderVersion,
  repositoryUrl,
  resolveVersionFacts,
  setLogSink,
} from "variant-api";
import { resolveMiseBinary } from "variant-config";
import * as vscode from "vscode";
import { createChatEmojiRecorder } from "./claude-code/emoji-recorder.ts";
import { createClaudeHarvestHost } from "./claude-code/harvest-host.ts";
import { createChatPhaseTracker, createWriteQueue } from "./cursor/chat-phase-harvest.ts";
import { formatProbeReport } from "./cursor/cursor-command-probe.ts";
import { bindSockets, runSetChatEmoji, stopSockets } from "./ipc.ts";
import { registerExtensionMcp, unregisterExtensionMcp } from "./mcp-registration.ts";
import { miseBinPathSetting, registerOnboardingFlow } from "./onboarding.ts";
import { chatRenamerConfigFor } from "./renamer-config.ts";
import { createVariantVersionCheck } from "./variant-version.ts";
import { loadVariantClient } from "./variants-client.ts";
import { registerVariantsView } from "./variants-view.ts";
import { createWatchLogChannels, type WatchLogChannels, writeLibraryEvent } from "./watch-log-channel.ts";

export const LOG_CHANNEL_NAME = "Variant Worktrees";

let watchLogs: WatchLogChannels | undefined;

const packageVersion = (context: vscode.ExtensionContext): string => {
  const published = (context.extension?.packageJSON as { version?: unknown } | undefined)?.version;
  if (typeof published === "string" && published !== "") {
    return published;
  }
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    version?: string;
  };
  return manifest.version ?? "0.0.0";
};

/** The terminal form of `variant --version`, without ANSI color. A stamped package version is not suffixed twice. */
const longVersion = (context: vscode.ExtensionContext): string => {
  const published = packageVersion(context);
  const facts = resolveVersionFacts(dirname(fileURLToPath(import.meta.url)), new Date());
  const suffix = facts.variant === "" ? "" : `-${facts.variant}`;
  const version = suffix !== "" && published.endsWith(suffix) ? published.slice(0, -suffix.length) : published;
  return renderVersion({
    version,
    ...(facts.variant === "" ? {} : { variant: facts.variant }),
    date: facts.date,
    platform: platformToken(process.platform, process.arch),
    color: false,
    banner: true,
    repository: repositoryUrl(),
  }).trimEnd();
};

export const activate = (context: vscode.ExtensionContext): Promise<void> => {
  const { log, show: showLogChannel } = createExtensionLogChannel(context, LOG_CHANNEL_NAME);
  const write: Record<LogLevel, (message: string) => void> = {
    [LogLevel.trace]: (message) => log.trace(message),
    [LogLevel.debug]: (message) => log.debug(message),
    [LogLevel.info]: (message) => log.info(message),
    [LogLevel.warn]: (message) => log.warn(message),
    [LogLevel.error]: (message) => log.error(message),
  };
  watchLogs?.dispose();
  const logs = createWatchLogChannels();
  watchLogs = logs;
  context.subscriptions.push({ dispose: () => logs.dispose() });
  const showLog = (event: LogEvent): void => {
    writeLibraryEvent(event, (level, line) => write[level](line), logs);
  };
  setLogSink(showLog);
  log.info(`activating variant-worktrees (${vscode.env?.appName ?? "unknown host"} ${vscode.version ?? ""})`.trim());
  log.info(longVersion(context));
  const probe = vscode.commands.registerCommand("variant.probeCursorCommands", async () => {
    const ids = await vscode.commands.getCommands(true);
    const channel = vscode.window.createOutputChannel("Cursor Command Probe");
    channel.clear();
    for (const line of formatProbeReport(ids)) {
      channel.appendLine(line);
    }
    channel.show();
  });

  // AIDEV-NOTE: `variant.showLogs` lives here, not in the tree code, so it works with no folder and no view.
  const showLogs = vscode.commands.registerCommand("variant.showLogs", () => showLogChannel());

  context.subscriptions.push(probe, showLogs);
  // AIDEV-NOTE: command ids and settings use the `variant.` prefix. `variant.enable` false turns chat renaming off.
  const workspaceRoot = vscode.workspace?.workspaceFolders?.[0]?.uri.fsPath;
  // Chats that predate the recording of phases get theirs from what they said, when Cursor reports their title or the
  // chat is in the window of `variant.renameExistingDays`; a chat
  // that a `setChatEmoji` request marks is recorded with the phase of its emoji. The harvest logs under `[harvest]`;
  // the recording logs under `[phase]`.
  // The chats of both editors write the same variant state, so their trackers share one queue.
  const writeQueue = createWriteQueue();
  const fileConfig = chatRenamerConfigFor(workspaceRoot);
  const cursorProviderOn = (): boolean => readProviders("variant", fileConfig)["Cursor/Grok Build IDE"];
  const phases =
    workspaceRoot === undefined
      ? undefined
      : createChatPhaseTracker({
          queue: writeQueue,
          client: () => loadVariantClient(workspaceRoot, miseBinPathSetting)(),
          readPrompts: async (sessionId) =>
            (await readUserPrompts({ dbPath: cursorStateDbPath(context.globalStorageUri.fsPath), sessionId })).prompts,
          firstPromptAt: async (sessionId) =>
            (await readFirstPrompt({ dbPath: cursorStateDbPath(context.globalStorageUri.fsPath), sessionId }))
              ?.submittedAtMs,
          setEmoji: async (chatId, emoji) => ({ title: await runSetChatEmoji(chatId, emoji) }),
          log,
        });
  // Claude Code sessions get their phase the same way, from the title the renamer follows and from the window of
  // `variant.renameExistingDays`. The renamer reports nothing while `Claude Code Extension` is cleared in
  // `variant.providers.enabled`.
  const claudeConfigHome = (): string =>
    resolveClaudeConfigHome({
      home: homedir(),
      env: process.env,
      settingVariables: vscode.workspace.getConfiguration("claudeCode").get("environmentVariables") as never,
    });
  const claudePhases =
    workspaceRoot === undefined
      ? undefined
      : createChatPhaseTracker({
          editor: "claudeCode",
          queue: writeQueue,
          client: () => loadVariantClient(workspaceRoot, miseBinPathSetting)(),
          ...createClaudeHarvestHost({ configHome: claudeConfigHome }),
          log,
        });
  registerChatRenamer(context, {
    commandPrefix: "variant",
    configSection: "variant",
    // The chatRenamer section of variants.yaml over `variant.prefix` as the worktree prefix; settings the user set
    // explicitly in the editor still win.
    fileConfig,
    log,
    ...(phases === undefined
      ? {}
      : {
          onTitleEvent: phases.harvest,
          // The chats of the window of `variant.renameExistingDays` get a phase too, at startup and when it changes.
          onExistingChats: (chats, { notBeforeMs, days, trigger }) =>
            phases.harvestWithin(chats, { notBeforeMs, days, trigger }),
        }),
    ...(claudePhases === undefined
      ? {}
      : {
          onClaudeTitle: ({ sessionId, title }) => claudePhases.harvest({ sessionId, title }),
          onClaudeExistingChats: (chats, { notBeforeMs, days, trigger }) =>
            claudePhases.harvestWithin(chats, { notBeforeMs, days, trigger }),
        }),
  });
  if (workspaceRoot !== undefined) {
    registerExtensionMcp(context, workspaceRoot);
    const view = registerVariantsView(context, {
      root: workspaceRoot,
      log,
      miseBinPath: miseBinPathSetting,
      watchLogs: logs,
    });
    registerOnboardingFlow(context, { root: workspaceRoot, view, log });
    // AIDEV-NOTE: not awaited: the check runs a command and waits for the person to answer; activation must not.
    void createVariantVersionCheck({
      directory: workspaceRoot,
      binary: () => resolveMiseBinary({ configured: miseBinPathSetting() }),
      showWarning: (message, ...buttons) => vscode.window.showWarningMessage(message, ...buttons),
      showInfo: (message) => vscode.window.showInformationMessage(message),
      showError: (message) => vscode.window.showErrorMessage(message),
      log,
    })();
  }
  context.subscriptions.push({
    dispose: () => {
      void stopSockets();
    },
  });
  // A `setChatEmoji` request marks a Cursor chat or a Claude Code session, and is recorded with the tracker of that
  // editor while its provider is on.
  return bindSockets(
    showLog,
    phases === undefined && claudePhases === undefined
      ? {}
      : {
          onChatEmoji: createChatEmojiRecorder({
            isClaudeSession: async (id) =>
              (await locateClaudeTranscript({ configHome: claudeConfigHome(), sessionId: id })) !== undefined,
            claudeOn: () => readProviders("variant", fileConfig)["Claude Code Extension"],
            cursorOn: cursorProviderOn,
            claude: claudePhases,
            cursor: phases,
          }),
        },
  );
};

export const deactivate = (): Promise<void> => {
  watchLogs?.dispose();
  watchLogs = undefined;
  unregisterExtensionMcp();
  return stopSockets();
};
