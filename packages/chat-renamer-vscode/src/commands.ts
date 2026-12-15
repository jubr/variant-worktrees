import {
  type ChatRenamerNames,
  catalogTitleDecision,
  type FirstPrompt,
  type Logger,
  listChatCatalog,
  type RenameOptions,
  readFirstPromptWithRetry,
  readFirstPrompt as readStoredFirstPrompt,
  renameChat,
  renameChatFromPrompt,
  setChatEmoji,
  type TitleDecision,
} from "chat-renamer-api";
import * as vscode from "vscode";

import { chooseActiveChat, selectionType } from "./cursor/active-chat";
import { resolveChatRenameDeps } from "./cursor/cursor-host";
import { orderedSelectedComposers } from "./cursor/selected-composers";
import { cursorStateDbPath } from "./cursor/state-db";
import type { ExistingChatsRunner } from "./existing-chats";
import { readSettings } from "./settings";

const logged =
  <Args extends unknown[], Result>(log: Logger, name: string, run: (...args: Args) => Promise<Result>) =>
  async (...args: Args): Promise<Result> => {
    try {
      const result = await run(...args);
      log.info(`${name}(${args.map((arg) => JSON.stringify(arg)).join(", ")}) -> ${JSON.stringify(result ?? null)}`);
      return result;
    } catch (error) {
      log.error(`${name}(${args.map((arg) => JSON.stringify(arg)).join(", ")}) failed`, error);
      throw error;
    }
  };

/**
 * Registers the `renameChat(id, title)`, `renameChatFromPrompt(id, prompt)`, `renameExistingChats()`,
 * `renameActiveChat()` and `setChatEmoji(id, emoji)` commands under `names`.
 */
export const registerRenameChatCommands = (
  context: vscode.ExtensionContext,
  log: Logger,
  options: RenameOptions,
  names: ChatRenamerNames,
  existing: ExistingChatsRunner,
  readFirstPrompt?: (sessionId: string) => Promise<FirstPrompt | undefined>,
): vscode.Disposable[] => {
  const disabled = (): boolean => {
    if (readSettings(names.configSection).enabled) {
      return false;
    }
    void vscode.window.showWarningMessage(`Chat renaming is off: ${names.configSection}.enable=false.`);
    return true;
  };
  const readPrompt = (sessionId: string) =>
    readFirstPromptWithRetry(() => {
      if (readFirstPrompt) {
        return readFirstPrompt(sessionId);
      }
      const dbPath = cursorStateDbPath(context.globalStorageUri.fsPath);
      return readStoredFirstPrompt({ dbPath, sessionId });
    });

  return [
    vscode.commands.registerCommand(
      names.renameChat,
      logged(log, "renameChat", async (id: string, title: string) => {
        if (disabled()) {
          return false;
        }
        log.info(`rename ${id}: explicit title; title ${JSON.stringify(title)}`);
        return renameChat(resolveChatRenameDeps(context), id, title);
      }),
    ),
    vscode.commands.registerCommand(
      names.renameChatFromPrompt,
      logged(log, "renameChatFromPrompt", async (id: string, prompt: string) => {
        if (disabled()) {
          return false;
        }
        return renameChatFromPrompt(resolveChatRenameDeps(context), id, prompt, options);
      }),
    ),
    vscode.commands.registerCommand(
      names.renameExistingChats,
      logged(log, "renameExistingChats", async () => {
        if (disabled()) {
          return { kind: "off" };
        }
        const outcome = await existing.run("command", { ignoreRecord: true });
        if (outcome.kind === "off") {
          void vscode.window.showWarningMessage(
            `Renaming existing chats is off: ${outcome.setting}. Set ${existing.settingName} to a number of days above 0.`,
          );
        } else if (outcome.kind === "failed") {
          void vscode.window.showErrorMessage(`Renaming existing chats failed (${outcome.setting}): ${outcome.error}`);
        } else {
          const { examined, renamed, failed } = outcome.result;
          void vscode.window.showInformationMessage(
            `Existing chats (${outcome.setting}): examined ${examined}, renamed ${renamed.length}, failed ${failed.length}.`,
          );
        }
        return outcome.kind === "done" ? { renamed: outcome.result.renamed.length } : { kind: outcome.kind };
      }),
    ),
    vscode.commands.registerCommand(
      names.renameActiveChat,
      logged(log, "renameActiveChat", async () => {
        if (disabled()) {
          return false;
        }
        const active = log.child("active-chat");
        const selected = await orderedSelectedComposers();
        const deps = resolveChatRenameDeps(context);
        const sessions = await listChatCatalog(deps).then(
          (listed) => listed ?? [],
          (error: unknown) => {
            active.warn(`catalog unreadable: ${error instanceof Error ? error.message : String(error)}`);
            return [];
          },
        );
        const choice = chooseActiveChat(selected, sessions);
        active.trace("selection", { type: selectionType(selected), count: choice.ids.length, ids: choice.ids });
        active.trace("catalog", {
          count: sessions.length,
          chats: choice.chats.map((chat) => ({ id: chat.sessionId, title: chat.title, updatedAt: chat.updatedAt })),
        });
        active.trace("chosen", { session: choice.id, rule: choice.rule });
        const notRenamed = (reason: string, notice: string): false => {
          active.warn("not renamed", { reason });
          void vscode.window.showWarningMessage(notice);
          return false;
        };
        const id = choice.id ?? "";
        if (id.length === 0) {
          return notRenamed("no chat found", "No chat found: none is selected and Cursor lists no chats.");
        }
        const title = sessions.find((session) => session.sessionId === id)?.title;
        let decision: TitleDecision;
        try {
          decision = await catalogTitleDecision(
            deps,
            { sessionId: id, title },
            {
              ...options,
              readFirstPrompt: readPrompt,
              notBeforeMs: Number.NEGATIVE_INFINITY,
              maxAgeMs: Number.POSITIVE_INFINITY,
              maxLines: Number.POSITIVE_INFINITY,
              decisionLog: active,
            },
          );
        } catch (error) {
          void vscode.window.showWarningMessage(
            `Chat rename failed: ${error instanceof Error ? error.message : String(error)}`,
          );
          throw error;
        }
        const why = decision.detail ? `${decision.reason}: ${decision.detail}` : decision.reason;
        if (decision.outcome === "same-base") {
          active.warn("not renamed", { reason: why });
          return false;
        }
        if (decision.outcome !== "renamed") {
          return notRenamed(why, `This chat was not renamed: ${why}`);
        }
        return true;
      }),
    ),
    vscode.commands.registerCommand(names.setChatEmoji, async (id: string, emoji: string, source?: string) => {
      const shown = `${JSON.stringify(id)}, ${JSON.stringify(emoji)}`;
      const write = source === "cli" ? log.debug.bind(log) : log.trace.bind(log);
      try {
        if (disabled()) {
          write(`setChatEmoji(${shown}) -> false`);
          return false;
        }
        const result = await setChatEmoji(resolveChatRenameDeps(context), id, emoji);
        write(`setChatEmoji(${shown}) -> ${JSON.stringify(result ?? null)}`);
        return result;
      } catch (error) {
        log.error(`setChatEmoji(${shown}) failed`, error);
        throw error;
      }
    }),
  ];
};
