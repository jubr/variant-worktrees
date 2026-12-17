import {
  type ChatRenamerNames,
  type ChatRenamerNamesInput,
  chatRenamerNames,
  type Logger,
  type RenameOptions,
} from "chat-renamer-api";
import type * as vscode from "vscode";

import { createClaudeHost } from "./claude-code/host";
import { registerRenameChatCommands } from "./commands";
import { createExistingChatsRunner, type OnExistingChats } from "./existing-chats";
import { createExtensionLog } from "./log";
import type { HostSettings } from "./settings";
import { startChatRenameTrigger, type TriggerHost } from "./trigger";

export type RegisterChatRenamerOptions = ChatRenamerNamesInput & {
  /** Where activity is logged. Default: a "Chat Renamer" output channel. */
  log?: Logger;
  /** Home folder whose `.cursor` receives user-scope hooks. Default: the OS home folder. */
  homeDir?: string;
  /** Replaces the read of a chat's first prompt from Cursor's store. For tests. */
  readFirstPrompt?: TriggerHost["readFirstPrompt"];
  /** Replaces the look at Cursor's store after an unreadable first prompt. For tests. */
  probeFirstPromptStore?: TriggerHost["probeFirstPromptStore"];
  /** Retries of the first prompt read. For tests. */
  firstPromptRetry?: TriggerHost["firstPromptRetry"];
  /** Clock in epoch milliseconds. For tests. */
  now?: () => number;
  /** Delay before the startup run and after the last title event, in milliseconds. Default 3000. For tests. */
  existingChatsDelayMs?: number;
  /** Whether any chat is in a turn. For tests. */
  readAwakeActivity?: TriggerHost["readAwakeActivity"];
  /** Spawns `caffeinate`. For tests. */
  awakeSpawn?: TriggerHost["awakeSpawn"];
  /** Extension host pid `caffeinate -w` waits on. For tests. */
  parentPid?: TriggerHost["parentPid"];
  /** Whether `caffeinate` can be run. For tests. */
  caffeinateAvailable?: TriggerHost["caffeinateAvailable"];
  /**
   * Called with every chat title event the renamer receives, also for chats Cursor loads at startup and for chats the
   * renamer decided nothing about. Only the instance that owns renaming calls it. A failure is logged only.
   */
  onTitleEvent?: TriggerHost["onTitleEvent"];
  /**
   * Called with every title of a followed Claude Code session, also one the renamer wrote. Only the instance that owns
   * renaming calls it. A failure is logged only.
   */
  onClaudeTitle?: TriggerHost["onClaudeTitle"];
  /** Called after every Claude Code existing-sessions run that is not off, with the sessions of the window. */
  onClaudeExistingChats?: TriggerHost["onClaudeExistingChats"];
  /** Environment that names the Claude Code config home. Default: this process. For tests. */
  env?: TriggerHost["env"];
  /** Timers, file watchers and the pid check of the Claude Code sources. For tests. */
  claudeWatch?: TriggerHost["claudeWatch"];
  /**
   * Called after every existing-chats run that is not off (startup, a change of `renameExistingDays`, the command)
   * with the chats Cursor lists then and the window the run obeyed. A failure is logged only.
   */
  onExistingChats?: OnExistingChats;
  /**
   * Option values from the host, such as the `chatRenamer` section of `variants.yaml`. An editor setting the user set
   * explicitly wins over them; they win over the defaults.
   */
  fileConfig?: HostSettings;
};

/**
 * Starts the chat renamer inside a host extension: the rename commands, the `/chat-rename` URI handler and the
 * configured trigger. The host extension's manifest must contribute the settings (`trigger`, `hookScope`,
 * `activationPatterns`, `worktreePrefixes`, `renameExistingDays`) under `configSection` and list `onStartupFinished` and `onUri` as activation events.
 * Disposables are added to `context.subscriptions`. `ready` resolves when the first trigger setup pass is done.
 *
 * AIDEV-NOTE: the rename call borrows the identity of Cursor's built-in agent-host extension, so it reads and
 * briefly rewrites `context.extension.packageJSON`. Call this from `activate` of the extension that owns that context.
 */
export const registerChatRenamer = (
  context: vscode.ExtensionContext,
  {
    log,
    homeDir,
    readFirstPrompt,
    probeFirstPromptStore,
    firstPromptRetry,
    now,
    existingChatsDelayMs,
    fileConfig,
    readAwakeActivity,
    awakeSpawn,
    parentPid,
    caffeinateAvailable,
    onTitleEvent,
    onClaudeTitle,
    onClaudeExistingChats,
    env,
    claudeWatch,
    onExistingChats,
    ...nameInput
  }: RegisterChatRenamerOptions = {},
): { names: ChatRenamerNames; ready: Promise<void> } => {
  const names = chatRenamerNames(nameInput);
  const logger = log ?? createExtensionLog(context);
  const options: RenameOptions = { log: logger };
  logger.info(`chat renamer starting (commands ${names.renameChat}, settings ${names.configSection}.*)`);
  const existing = createExistingChatsRunner({
    context,
    log: logger,
    options,
    names,
    startedAtMs: (now ?? Date.now)(),
    readFirstPrompt,
    fileConfig,
    onExistingChats,
  });
  // The commands and the trigger share one existing-sessions runner, so a run by command waits for one by startup.
  const claude = createClaudeHost({
    context,
    log: logger,
    options,
    names,
    home: homeDir,
    env,
    now,
    startedAtMs: (now ?? Date.now)(),
    fileConfig,
    onExistingChats: onClaudeExistingChats,
    isRunning: claudeWatch?.isRunning,
  });
  context.subscriptions.push(
    ...registerRenameChatCommands(context, logger, options, names, existing, readFirstPrompt, claude),
  );
  const ready = startChatRenameTrigger(context, logger, options, names, {
    homeDir,
    readFirstPrompt,
    probeFirstPromptStore,
    firstPromptRetry,
    now,
    existing,
    existingChatsDelayMs,
    fileConfig,
    readAwakeActivity,
    awakeSpawn,
    parentPid,
    caffeinateAvailable,
    onTitleEvent,
    onClaudeTitle,
    onClaudeExistingChats,
    env,
    claudeWatch,
    claudeExisting: claude.existing,
  });
  return { names, ready };
};
