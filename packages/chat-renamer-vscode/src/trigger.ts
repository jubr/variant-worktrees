import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import {
  type AwakeProcess,
  activationPatternSources,
  type CatalogTitleChange,
  type ChatRenamerNames,
  catalogTitleDecision,
  claimRenamer,
  compilePatterns,
  createAwakeController,
  type Description,
  type FirstPrompt,
  type FirstPromptStoreProbe,
  handleChatRenameUri,
  hookCommand,
  installChatRenameHook,
  type Logger,
  listPeerTitles,
  probeFirstPromptStore,
  type RenameOptions,
  readFirstPrompt,
  readFirstPromptWithRetry,
  renderHookScript,
  resolveClaudeConfigHome,
  resolveCursorDir,
  subscribeCatalogTitleChanges,
  uninstallChatRenameHook,
} from "chat-renamer-api";
import * as vscode from "vscode";

import { caffeinateOnPath, createActivityWatch, spawnCaffeinate } from "./awake-watch";
import { type ClaudeAwakeSource, startClaudeAwakeSource } from "./claude-code/awake-source";
import { createClaudeExistingRunner } from "./claude-code/existing";
import { type ClaudeFollow, type ClaudeFollowInput, startClaudeFollow } from "./claude-code/follow";
import { readPanelTabs } from "./claude-code/panel-tabs";
import { resolveChatRenameDeps } from "./cursor/cursor-host";
import { readFocusedActiveComposerIds } from "./cursor/focused-composers";
import { orderedSelectedComposers } from "./cursor/selected-composers";
import { cursorStateDbPath } from "./cursor/state-db";
import {
  type AgentHostTurnWatcher,
  RETRIEVAL_EXTENSION_ID,
  retrievalDonor,
  startTurnWatch,
  type TurnWatch,
} from "./cursor/turn-watcher";
import type { ExistingChatsRunner, ExistingChatsTrigger, OnExistingChats } from "./existing-chats";
import { type HostSettings, readProviders, readSettings } from "./settings";

/**
 * Wires the configured rename trigger:
 *  - titleEvent (default): on cursor.onDidChangeAgentHostSessionCatalogTitle, read the chat's first prompt from Cursor's
 *    on-disk store and rename when it holds a rename request. Only chats whose first prompt was sent after startup are renamed.
 *  - hook: install a beforeSubmitPrompt hook that sends /chat-rename prompts to this extension's URI handler.
 * Only one extension per host runs a trigger. Variant Worktrees wins when it is installed: Chat Renamer
 * stays idle. Otherwise the first to start owns renaming (see claimRenamer). Any other one
 * registers no listener, hook or URI handler and removes the hook script it wrote earlier.
 * The owner's URI handler is always registered. Switching the setting uninstalls the hook we wrote.
 * Resolves when the first setup pass is done.
 */
/** Seams for the host environment. Production code leaves them unset. */
export type TriggerHost = {
  /** Home folder whose `.cursor` receives user-scope hooks. */
  homeDir?: string;
  /** Reads a chat's first prompt. Default: Cursor's on-disk store. */
  readFirstPrompt?: (sessionId: string) => Promise<FirstPrompt | undefined>;
  /** Looks at what Cursor's store holds for a chat whose first prompt was unreadable. Default: Cursor's on-disk store. */
  probeFirstPromptStore?: (sessionId: string) => Promise<FirstPromptStoreProbe>;
  /** Retries of the first prompt read. Default 6 attempts, 500 ms apart. */
  firstPromptRetry?: { attempts?: number; delayMs?: number };
  now?: () => number;
  /** Renames chats that existed before startup. Without it no existing-chats run is scheduled. */
  existing?: ExistingChatsRunner;
  /** Option values the host supplies, e.g. from `variants.yaml`. Editor settings the user set explicitly win. */
  fileConfig?: HostSettings;
  /** Delay before the startup run and after the last title event. Default 3000 ms. */
  existingChatsDelayMs?: number;
  /** Whether any chat is in a turn, or the ids of the chats that are. Default: Cursor's composer rows in state.vscdb. */
  readAwakeActivity?: () => Promise<boolean | readonly string[]>;
  /** Spawns `caffeinate`. Default: the macOS binary, not detached. */
  awakeSpawn?: (argv: readonly string[]) => AwakeProcess;
  /** Extension host pid `caffeinate -w` waits on. Default: this process. */
  parentPid?: number;
  /** Whether `caffeinate` can be run. Default: `/usr/bin/caffeinate` exists. */
  caffeinateAvailable?: () => boolean;
  /** Told of every title event, before the renamer decides. A failure is logged and changes nothing else. */
  onTitleEvent?: (change: CatalogTitleChange) => void | Promise<void>;
  /** Told of every title of a followed Claude Code session, also one the renamer wrote. A failure is logged only. */
  onClaudeTitle?: ClaudeFollowInput["onTitle"];
  /** Told, after each Claude Code existing-sessions run that is not off, the sessions of the window. Failure logged only. */
  onClaudeExistingChats?: OnExistingChats;
  /** Environment that names the Claude Code config home. Default: this process. */
  env?: Record<string, string | undefined>;
  /** Timers, file watchers and the pid check of the Claude Code sources. For tests. */
  claudeWatch?: ClaudeFollowInput["watch"];
};

const DEFAULT_EXISTING_CHATS_DELAY_MS = 3000;
/** Unreadable first prompts of new chats that are written to the log, counted since the extension started. */
const MAX_UNREADABLE_TRACES = 5;

const isExtension = (id: string, name: string): boolean => id === name || id.endsWith(`.${name}`);

/** Standalone Chat Renamer yields when Variant Worktrees is installed in this editor. */
const variantWorktreesHost = (selfId: string): string | undefined => {
  const installed = vscode.extensions?.all ?? [];
  return installed.find((extension) => extension.id !== selfId && isExtension(extension.id, "variant-worktrees"))?.id;
};

/** Whether this host offers Cursor's catalog title event: Cursor does, VS Code does not. */
const hasAgentHostTitleEvent = (): boolean => {
  const cursor = (vscode as unknown as { cursor?: { onDidChangeAgentHostSessionCatalogTitle?: unknown } }).cursor;
  return typeof cursor?.onDidChangeAgentHostSessionCatalogTitle === "function";
};

/** Whether this editor is Cursor (or its Grok Build build), the only host that offers Cursor's agent-host API. */
const isCursorHost = (): boolean => /cursor|grok/i.test(vscode.env?.appName ?? "");

/** Whether this host lists Cursor's session catalog, which the existing-chats run reads. */
const hasAgentHostCatalog = (): boolean => {
  const cursor = (vscode as unknown as { cursor?: { listAgentHostSessionCatalog?: unknown } }).cursor;
  return typeof cursor?.listAgentHostSessionCatalog === "function";
};

export const startChatRenameTrigger = (
  context: vscode.ExtensionContext,
  log: Logger,
  options: RenameOptions,
  names: ChatRenamerNames,
  host: TriggerHost = {},
): Promise<void> => {
  const home = host.homeDir ?? homedir();
  const now = host.now ?? Date.now;
  // Cursor re-emits title events for existing chats when it loads them. Only chats created after this moment count.
  const startedAtMs = now();
  if (typeof vscode.env?.appName !== "string") {
    return Promise.resolve();
  }

  const extensionId = context.extension.id;
  const variantHost = isExtension(extensionId, "chat-renamer") ? variantWorktreesHost(extensionId) : undefined;
  const claim = variantHost ? { owned: false, owner: variantHost, release: () => {} } : claimRenamer(extensionId);
  context.subscriptions.push({ dispose: claim.release });
  if (variantHost) {
    log.info(`${variantHost} is installed; this instance stays idle`);
  } else if (!claim.owned) {
    log.info(`${claim.owner} already runs chat renaming; this instance stays idle`);
  }

  const dbPath = cursorStateDbPath(context.globalStorageUri.fsPath);
  const warned = new Set<string>();
  const providersNow = () =>
    readProviders(names.configSection, host.fileConfig, (message) => {
      if (!warned.has(message)) {
        warned.add(message);
        log.warn(message);
      }
    });
  const claudeConfigHome = (): string =>
    resolveClaudeConfigHome({
      home,
      env: host.env ?? process.env,
      settingVariables: vscode.workspace.getConfiguration("claudeCode").get("environmentVariables") as never,
    });
  const workspaceFolderPaths = (): string[] =>
    (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);

  const awake = claim.owned
    ? (() => {
        const settingsNow = () => readSettings(names.configSection, host.fileConfig);
        const highVolumeCategories = (): readonly string[] => {
          const value = vscode.workspace.getConfiguration(names.configSection).get("log.highVolumeCategories");
          return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
        };
        const schedule = (ms: number, run: () => void) => {
          const timer = setTimeout(run, ms);
          return { cancel: () => clearTimeout(timer) };
        };
        let publishActivity = (_poll?: boolean): void => {};
        let pollActive = false;
        let claudeActive = false;
        const listed = vscode.extensions?.getExtension(RETRIEVAL_EXTENSION_ID)?.packageJSON as Description | undefined;
        const startTurns = (): TurnWatch =>
          startTurnWatch({
            mine: context.extension.packageJSON as Description,
            donor: retrievalDonor(listed),
            create: () => {
              const cursor = (
                vscode as unknown as { cursor?: { createAgentHostTurnWatcher?: () => AgentHostTurnWatcher } }
              ).cursor;
              const create = cursor?.createAgentHostTurnWatcher;
              if (typeof create !== "function") {
                throw new Error("cursor.createAgentHostTurnWatcher is not available");
              }
              return create.call(cursor);
            },
            log,
            highVolumeCategories,
            onTurn: () => publishActivity(),
          });
        /** The Cursor inputs run when awake is on and the provider is. */
        const cursorWanted = (): boolean =>
          settingsNow().awakeWhen === "chatsActive" && providersNow()["Cursor/Grok Build IDE"];
        // AIDEV-NOTE: a host that has neither Cursor input (VS Code) schedules no Cursor read, so nothing logs `read failed`.
        const pollAvailable =
          host.readAwakeActivity !== undefined ||
          existsSync(dbPath) ||
          typeof (vscode as unknown as { cursor?: { createAgentHostTurnWatcher?: unknown } }).cursor
            ?.createAgentHostTurnWatcher === "function";
        let turns: TurnWatch | undefined = cursorWanted() ? startTurns() : undefined;
        const initialProviders = providersNow();
        const running = [
          turns?.created ? "agentHost" : undefined,
          cursorWanted() && pollAvailable ? "poll" : undefined,
          initialProviders["Claude Code Extension"] ? "claudeCode" : undefined,
        ].filter((source): source is string => source !== undefined);
        const controller = createAwakeController({
          spawn: host.awakeSpawn ?? spawnCaffeinate,
          parentPid: host.parentPid ?? process.pid,
          caffeinateAvailable: host.caffeinateAvailable ?? caffeinateOnPath,
          detection: running.length > 0 ? running.join("+") : "none",
          log,
          now,
          schedule,
        });
        publishActivity = (poll) => {
          const settings = settingsNow();
          if (poll !== undefined) {
            pollActive = poll;
          }
          if (cursorWanted()) {
            turns ??= startTurns();
            if (poll !== undefined) {
              turns.setPollActive(poll);
            }
          } else {
            turns?.dispose();
            turns = undefined;
            pollActive = false;
          }
          const cursorActive = turns ? turns.active() : pollActive;
          controller.update({
            when: settings.awakeWhen,
            cmd: settings.awakeCmd,
            graceDelaySecs: settings.graceDelaySecs,
            active: settings.awakeWhen === "chatsActive" && (cursorActive || claudeActive),
            owned: true,
          });
        };
        const readFocused = async (): Promise<readonly string[]> => {
          const storageFsPath = context.storageUri?.fsPath;
          if (storageFsPath === undefined) {
            return [];
          }
          return readFocusedActiveComposerIds(dbPath, join(dirname(storageFsPath), "state.vscdb"));
        };
        const watch = createActivityWatch({
          read: host.readAwakeActivity ?? readFocused,
          everyMs: 5000,
          schedule,
          shouldPoll: () => pollAvailable && cursorWanted(),
          trace: (message, fields) => log.child("awake").trace(message, fields),
          onActive: (active) => publishActivity(active),
        });
        let claudeSource: ClaudeAwakeSource | undefined;
        const syncClaudeSource = (): void => {
          const wanted = providersNow()["Claude Code Extension"] && settingsNow().awakeWhen === "chatsActive";
          if (wanted && !claudeSource) {
            claudeSource = startClaudeAwakeSource({
              configHome: claudeConfigHome,
              workspaceFolders: workspaceFolderPaths,
              onActive: (active) => {
                claudeActive = active;
                publishActivity();
              },
              watch: host.claudeWatch,
            });
          } else if (!wanted && claudeSource) {
            claudeSource.dispose();
            claudeSource = undefined;
            claudeActive = false;
          }
        };
        return {
          publish: (): Promise<void> => {
            syncClaudeSource();
            return watch.sync().then(() => undefined);
          },
          dispose: (): void => {
            watch.dispose();
            turns?.dispose();
            claudeSource?.dispose();
            controller.dispose();
          },
        };
      })()
    : undefined;
  if (!awake) {
    log.child("awake").trace("activity", { active: false, reason: "not owner" });
  }
  if (awake) {
    context.subscriptions.push({ dispose: () => awake.dispose() });
  }

  if (claim.owned) {
    context.subscriptions.push(
      vscode.window.registerUriHandler({
        handleUri: async (uri) => {
          if (!readSettings(names.configSection, host.fileConfig).enabled) {
            log.info(`chat renaming off: ${names.configSection}.enable=false`);
            return;
          }
          try {
            const handled = await handleChatRenameUri(resolveChatRenameDeps(context), uri, options);
            log.info(`uri ${uri.path}${uri.query ? `?${uri.query}` : ""} handled=${handled}`);
          } catch (error) {
            log.error("uri handler failed", error);
            void vscode.window.showErrorMessage(
              `Chat rename failed: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        },
      }),
    );
  }

  options.peerTitles = async (sessionId) => {
    const openIds = await orderedSelectedComposers<string[]>();
    try {
      return await listPeerTitles(resolveChatRenameDeps(context), Array.isArray(openIds) ? openIds : [], sessionId);
    } catch (error) {
      // AIDEV-NOTE: an unreadable catalog only costs the numbering of the title; it must not stop a rename.
      log.warn(`peer titles unreadable, not numbering: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  };

  // Counts for the whole lifetime of the extension, so a setting change does not reset them.
  let unreadableChats = 0;
  const reportUnreadable = async (sessionId: string, dbPath: string, log: Logger): Promise<void> => {
    if (unreadableChats >= MAX_UNREADABLE_TRACES) {
      return;
    }
    const attempt = ++unreadableChats;
    let probe: Partial<FirstPromptStoreProbe> = {};
    try {
      probe = await (host.probeFirstPromptStore ?? ((id) => probeFirstPromptStore({ dbPath, sessionId: id })))(
        sessionId,
      );
    } catch (error) {
      probe = { error: error instanceof Error ? error.message : String(error) };
    }
    try {
      log.trace("unreadable", {
        session: sessionId,
        attempt,
        record: probe.record,
        listedHeaders: probe.listedHeaders,
        headerRows: probe.headerRows,
        error: probe.error,
      });
      if (attempt === 1) {
        void vscode.window.showWarningMessage(
          `Chat rename: the first prompt of chat ${sessionId} could not be read from Cursor's chat store. Cursor may have changed how it stores chats, so new chats may not be renamed. Set the log level of this extension's output to Trace for details.`,
        );
      }
    } catch {
      // Diagnostics must never turn into a rename failure.
    }
  };

  let eventSubscription: { dispose(): void } | undefined;
  let queue: Promise<void> = Promise.resolve();

  // Existing chats: one delayed run after startup, and again when the setting changes. A title event does not
  // start a run. `renameExistingDays` 0 schedules nothing.
  let existingTimer: ReturnType<typeof setTimeout> | undefined;
  let firstApply = true;
  const stopExisting = (): void => {
    clearTimeout(existingTimer);
    existingTimer = undefined;
  };
  const claudeExisting = claim.owned
    ? createClaudeExistingRunner({
        log,
        options,
        configHome: claudeConfigHome,
        workspaceFolders: workspaceFolderPaths,
        startedAtMs,
        days: () => readSettings(names.configSection, host.fileConfig).renameExistingDays,
        now,
        settingName: `${names.configSection}.renameExistingDays`,
        onSessions: host.onClaudeExistingChats,
        isRecorded: (sessionId) =>
          (context.globalState.get<string[]>(`${names.configSection}.examinedClaudeSessions`, []) ?? []).includes(
            sessionId,
          ),
        record: async (sessionIds) => {
          const key = `${names.configSection}.examinedClaudeSessions`;
          const recorded = new Set(context.globalState.get<string[]>(key, []) ?? []);
          for (const sessionId of sessionIds) {
            recorded.add(sessionId);
          }
          await context.globalState.update(key, [...recorded]);
        },
      })
    : undefined;
  const configureExisting = (
    days: number,
    trigger: ExistingChatsTrigger,
    providers: { cursor: boolean; claude: boolean },
  ): void => {
    stopExisting();
    const existing = providers.cursor ? host.existing : undefined;
    const claude = providers.claude ? claudeExisting : undefined;
    if (!existing && !claude) {
      return;
    }
    const setting = existing?.settingName ?? `${names.configSection}.renameExistingDays`;
    if (days === 0) {
      log.child("existing-chats").debug(`off: ${setting}=0, so no startup or automatic runs`);
      return;
    }
    const delay = host.existingChatsDelayMs ?? DEFAULT_EXISTING_CHATS_DELAY_MS;
    log.child("existing-chats").debug(`on: ${setting}=${days}; run (${trigger}) in ${delay}ms`);
    clearTimeout(existingTimer);
    existingTimer = setTimeout(() => {
      existingTimer = undefined;
      if (existing) {
        void existing.run(trigger);
      }
      if (claude) {
        void claude.run(trigger);
      }
    }, delay);
  };

  let claudeFollow: ClaudeFollow | undefined;
  const stopClaude = (): void => {
    claudeFollow?.dispose();
    claudeFollow = undefined;
  };
  const startClaude = async (settings: ReturnType<typeof readSettings>): Promise<void> => {
    stopClaude();
    try {
      const panelTabs = async () => {
        const storageFsPath = context.storageUri?.fsPath;
        return storageFsPath === undefined
          ? []
          : readPanelTabs({ dbPath: join(dirname(storageFsPath), "state.vscdb") });
      };
      claudeFollow = await startClaudeFollow({
        log,
        options,
        configHome: claudeConfigHome(),
        workspaceFolders: workspaceFolderPaths(),
        startedAtMs,
        now,
        maxLines: settings.titleEventPromptLines,
        panelTabs,
        onTitle: host.onClaudeTitle,
        watch: host.claudeWatch,
      });
    } catch (error) {
      log.error("claude code source failed to start", error);
    }
  };

  const apply = async (): Promise<void> => {
    eventSubscription?.dispose();
    eventSubscription = undefined;

    const settings = readSettings(names.configSection, host.fileConfig);
    const { trigger, hookScope, enabled } = settings;
    const providers = providersNow();
    const cursorOn = providers["Cursor/Grok Build IDE"];
    const claudeOn = providers["Claude Code Extension"];
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const chosenDir = resolveCursorDir(hookScope, workspaceRoot, home);
    const otherDirs = [...new Set([resolveCursorDir("workspace", workspaceRoot, home), join(home, ".cursor")])].filter(
      (dir) => !(claim.owned && enabled && cursorOn && trigger === "hook") || dir !== chosenDir,
    );
    const uninstallFrom = async (dirs: string[]): Promise<void> => {
      for (const dir of dirs) {
        try {
          await uninstallChatRenameHook(dir, names.hookScriptName);
        } catch (error) {
          log.warn(`could not clean ${dir}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    };

    if (!enabled) {
      await uninstallFrom([...new Set([chosenDir, ...otherDirs])]);
      stopExisting();
      stopClaude();
      if (claim.owned) {
        log.info(`chat renaming off: ${names.configSection}.enable=false`);
      }
      await awake?.publish();
      return;
    }

    const activationPatterns = activationPatternSources(settings.worktreePrefixes, settings.activationPatterns);
    options.patterns = compilePatterns(activationPatterns, (source, error) =>
      log.warn(
        `ignoring invalid activation pattern ${JSON.stringify(source)}: ${error instanceof Error ? error.message : String(error)}`,
      ),
    ).patterns;
    log.info(`activation patterns: ${JSON.stringify(activationPatterns)}`);

    await uninstallFrom(otherDirs);

    if (!claim.owned) {
      return;
    }

    const setUpTrigger = async (): Promise<void> => {
      if (!cursorOn) {
        log.info('provider "Cursor/Grok Build IDE" is off: no title listener or hook');
        return;
      }
      if (trigger === "hook") {
        const uriBase = `${vscode.env.uriScheme}://${context.extension.id}/chat-rename`;
        await installChatRenameHook({
          cursorDir: chosenDir,
          command: hookCommand(chosenDir, workspaceRoot, names.hookScriptName),
          script: renderHookScript(uriBase, activationPatterns, names.hookScriptName),
          scriptName: names.hookScriptName,
        });
        log.info(`hook installed in ${chosenDir}`);
        return;
      }

      if (!hasAgentHostTitleEvent()) {
        // AIDEV-NOTE: only Cursor is meant to offer the event. A missing one there is a failure; elsewhere (VS Code) the Cursor trigger just stays off.
        if (isCursorHost()) {
          throw new Error("cursor.onDidChangeAgentHostSessionCatalogTitle is not available in this build");
        }
        log.info(
          "the host has no Cursor agent-host API (cursor.onDidChangeAgentHostSessionCatalogTitle); the Cursor trigger stays off",
        );
        return;
      }
      const checked = new Set<string>();
      eventSubscription = subscribeCatalogTitleChanges(resolveChatRenameDeps(context), (change) => {
        const decisionLog = log.child("title-event");
        if (host.onTitleEvent !== undefined) {
          try {
            Promise.resolve(host.onTitleEvent(change)).catch((error: unknown) => {
              decisionLog.error("callback", error, { session: change.sessionId });
            });
          } catch (error) {
            decisionLog.error("callback", error, { session: change.sessionId });
          }
        }
        // A later event is a rename of a chat already handled. It is logged at debug and makes no decision.
        if (checked.has(change.sessionId)) {
          decisionLog.debug("event", { session: change.sessionId, title: change.title });
          return;
        }
        checked.add(change.sessionId);
        const readPrompt = (sessionId: string) =>
          readFirstPromptWithRetry(
            () => (host.readFirstPrompt ?? ((id) => readFirstPrompt({ dbPath, sessionId: id })))(sessionId),
            host.firstPromptRetry?.attempts,
            host.firstPromptRetry?.delayMs,
          );
        void catalogTitleDecision(resolveChatRenameDeps(context), change, {
          ...options,
          readFirstPrompt: readPrompt,
          now,
          notBeforeMs: startedAtMs,
          maxLines: settings.titleEventPromptLines,
          decisionLog,
          onTitleEvent: (level) => {
            decisionLog[level]("event", { session: change.sessionId, title: change.title });
          },
        })
          .then((decision) =>
            decision.reason === "no first prompt" ? reportUnreadable(change.sessionId, dbPath, decisionLog) : undefined,
          )
          .catch((error: unknown) => {
            const detail = error instanceof Error ? error.message : String(error);
            decisionLog.error("decision", undefined, {
              session: change.sessionId,
              decision: "ignore",
              reason: "title event failed",
              detail,
            });
            void vscode.window.showWarningMessage(`Chat rename failed for ${change.sessionId}: ${detail}`);
          });
      });
      log.info("listening to onDidChangeAgentHostSessionCatalogTitle");
    };

    // The trigger is set up first so its listener comes before the existing-chats one.
    try {
      await setUpTrigger();
    } finally {
      if (claudeOn) {
        await startClaude(settings);
      } else {
        stopClaude();
        log.info('provider "Claude Code Extension" is off: no Claude Code session is followed');
      }
      configureExisting(settings.renameExistingDays, firstApply ? "startup" : "setting changed", {
        cursor: cursorOn && (hasAgentHostTitleEvent() || hasAgentHostCatalog()),
        claude: claudeOn,
      });
      firstApply = false;
      await awake?.publish();
    }
  };

  const schedule = (): Promise<void> => {
    queue = queue.then(apply).catch((error: unknown) => {
      log.error("trigger setup failed", error);
      void vscode.window.showWarningMessage(
        `Chat rename trigger setup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
    return queue;
  };

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(names.configSection)) {
        schedule();
      }
    }),
    { dispose: () => eventSubscription?.dispose() },
    { dispose: stopExisting },
    { dispose: stopClaude },
  );
  return schedule();
};
