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

import type { ClaudeHost } from "./claude-code/host";
import { chooseActiveChat, selectionType } from "./cursor/active-chat";
import { isCursorHost, resolveChatRenameDeps } from "./cursor/cursor-host";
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
 * `renameActiveChat()` and `setChatEmoji(id, emoji)` commands under `names`. With `claude`, an id that is a Claude Code
 * session is handled by it while the provider `Claude Code Extension` is on, and the active chat and the existing-chats
 * pass include those sessions.
 *
 * Specification: openspec/specs/chat-renamer/claude-code-commands/spec.md
 */
export const registerRenameChatCommands = (
  context: vscode.ExtensionContext,
  log: Logger,
  options: RenameOptions,
  names: ChatRenamerNames,
  existing: ExistingChatsRunner,
  readFirstPrompt?: (sessionId: string) => Promise<FirstPrompt | undefined>,
  claude?: ClaudeHost,
): vscode.Disposable[] => {
  const disabled = (): boolean => {
    if (readSettings(names.configSection).enabled) {
      return false;
    }
    void vscode.window.showWarningMessage(`Chat renaming is off: ${names.configSection}.enable=false.`);
    return true;
  };
  const claudeSession = async (id: string): Promise<ClaudeHost["commands"] | undefined> =>
    claude !== undefined && (await claude.commands.has(id)) ? claude.commands : undefined;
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
        const session = await claudeSession(id);
        if (session !== undefined) {
          return session.rename(id, title);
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
        const session = await claudeSession(id);
        if (session !== undefined) {
          return session.renameFromPrompt(id, prompt);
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
        const cursorOn = claude === undefined || (claude.providers()["Cursor/Grok Build IDE"] && isCursorHost());
        const outcomes = [
          ...(cursorOn ? [await existing.run("command", { ignoreRecord: true })] : []),
          ...(claude?.providerOn() ? [await claude.existing.run("command", { ignoreRecord: true })] : []),
        ];
        const failed = outcomes.find((outcome) => outcome.kind === "failed");
        const totals = { examined: 0, renamed: 0, failed: 0 };
        let setting: string | undefined;
        for (const outcome of outcomes) {
          setting ??= outcome.setting;
          if (outcome.kind === "done") {
            totals.examined += outcome.result.examined;
            totals.renamed += outcome.result.renamed.length;
            totals.failed += outcome.result.failed.length;
          }
        }
        const done = outcomes.some((outcome) => outcome.kind === "done");
        if (failed?.kind === "failed") {
          void vscode.window.showErrorMessage(`Renaming existing chats failed (${failed.setting}): ${failed.error}`);
        } else if (done) {
          void vscode.window.showInformationMessage(
            `Existing chats (${setting}): examined ${totals.examined}, renamed ${totals.renamed}, failed ${totals.failed}.`,
          );
        } else {
          void vscode.window.showWarningMessage(
            `Renaming existing chats is off: ${setting ?? existing.settingName}. Set ${existing.settingName} to a number of days above 0.`,
          );
        }
        if (done) {
          return { renamed: totals.renamed };
        }
        return { kind: failed ? "failed" : "off" };
      }),
    ),
    vscode.commands.registerCommand(
      names.renameActiveChat,
      logged(log, "renameActiveChat", async () => {
        if (disabled()) {
          return false;
        }
        const active = log.child("active-chat");
        const notRenamed = (reason: string, notice: string): false => {
          active.warn("not renamed", { reason });
          void vscode.window.showWarningMessage(notice);
          return false;
        };
        const renameClaudeSession = async (): Promise<boolean> => {
          const outcome = await (claude as ClaudeHost).commands.renameActive();
          if (outcome.kind === "renamed") {
            return true;
          }
          return outcome.kind === "none"
            ? notRenamed(outcome.reason, "No chat found: no Claude Code session of this window is listed.")
            : notRenamed(outcome.reason, `This chat was not renamed: ${outcome.reason}`);
        };
        if (claude?.providerOn() && !isCursorHost()) {
          return renameClaudeSession();
        }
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
        const id = choice.id ?? "";
        if (id.length === 0) {
          if (claude?.providerOn()) {
            return renameClaudeSession();
          }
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
        const session = await claudeSession(id);
        const result = session
          ? await session.setEmoji(id, emoji)
          : await setChatEmoji(resolveChatRenameDeps(context), id, emoji);
        write(`setChatEmoji(${shown}) -> ${JSON.stringify(result ?? null)}`);
        return result;
      } catch (error) {
        log.error(`setChatEmoji(${shown}) failed`, error);
        throw error;
      }
    }),
  ];
};
