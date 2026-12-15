/**
 * What the Claude Code provider shares between the rename commands and the trigger: the config home, the folders of
 * this window, the provider switch, the commands and the one existing-sessions runner.
 * Specification: openspec/specs/chat-renamer/claude-code-commands/spec.md
 */
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type ChatRenamerNames, type Logger, type RenameOptions, resolveClaudeConfigHome } from "chat-renamer-api";
import * as vscode from "vscode";

import type { OnExistingChats } from "../existing-chats";
import { type HostSettings, type ProviderSwitches, readProviders, readSettings } from "../settings";
import { type ClaudeCommands, createClaudeCommands } from "./commands";
import { type ClaudeExistingRunner, createClaudeExistingRunner } from "./existing";
import { readPanelTabs } from "./panel-tabs";

export type ClaudeHostInput = {
  context: vscode.ExtensionContext;
  log: Logger;
  options: RenameOptions;
  names: ChatRenamerNames;
  /** Home folder. Default: the OS home folder. */
  home?: string;
  /** Environment that names the Claude Code config home. Default: this process. */
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  /** Epoch ms the renamer started. The window of the existing-sessions run ends here. */
  startedAtMs: number;
  fileConfig?: HostSettings;
  /** Told, after each existing-sessions run that is not off, the sessions of the window. */
  onExistingChats?: OnExistingChats;
  /** Replaces the pid check of the registry. For tests. */
  isRunning?: (pid: number) => boolean;
};

export type ClaudeHost = {
  commands: ClaudeCommands;
  existing: ClaudeExistingRunner;
  /** Whether the provider `Claude Code Extension` is enabled now. */
  providerOn: () => boolean;
  /** Both provider switches now. */
  providers: () => ProviderSwitches;
};

export const createClaudeHost = (input: ClaudeHostInput): ClaudeHost => {
  const { context, names, fileConfig } = input;
  const home = input.home ?? homedir();
  const configHome = (): string =>
    resolveClaudeConfigHome({
      home,
      env: input.env ?? process.env,
      settingVariables: vscode.workspace.getConfiguration("claudeCode").get("environmentVariables") as never,
    });
  const workspaceFolders = (): string[] => (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
  const providers = (): ProviderSwitches => readProviders(names.configSection, fileConfig);
  const providerOn = (): boolean => providers()["Claude Code Extension"];
  const panelTabs = async () => {
    const storageFsPath = context.storageUri?.fsPath;
    return storageFsPath === undefined ? [] : readPanelTabs({ dbPath: join(dirname(storageFsPath), "state.vscdb") });
  };
  const recordKey = `${names.configSection}.examinedClaudeSessions`;

  const commands = createClaudeCommands({
    log: input.log,
    options: input.options,
    configHome,
    workspaceFolders,
    providerOn,
    panelTabs,
    isRunning: input.isRunning,
  });
  const existing = createClaudeExistingRunner({
    log: input.log,
    options: input.options,
    configHome,
    workspaceFolders,
    startedAtMs: input.startedAtMs,
    days: () => readSettings(names.configSection, fileConfig).renameExistingDays,
    now: input.now,
    settingName: `${names.configSection}.renameExistingDays`,
    onSessions: input.onExistingChats,
    isRecorded: (sessionId) => (context.globalState.get<string[]>(recordKey, []) ?? []).includes(sessionId),
    record: async (sessionIds) => {
      const recorded = new Set(context.globalState.get<string[]>(recordKey, []) ?? []);
      for (const sessionId of sessionIds) {
        recorded.add(sessionId);
      }
      await context.globalState.update(recordKey, [...recorded]);
    },
  });
  return { commands, existing, providerOn, providers };
};
