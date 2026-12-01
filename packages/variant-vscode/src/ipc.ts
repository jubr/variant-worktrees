import { LEVELS, LIFECYCLE_COMMANDS } from "variant-api/commands";
import { createListener, type SocketListener, socketPath } from "variant-ipc";
import { type LogEvent, type LogLevel, LogOrigin } from "variant-log";
import * as vscode from "vscode";

const logEvent = (args: Record<string, unknown>): LogEvent => {
  const { level, message, step, slug, origin } = args;
  if (typeof level !== "string" || !LEVELS.has(level) || typeof message !== "string") {
    throw new Error("invalid log event");
  }
  const event: LogEvent = { level: level as LogLevel, message };
  if (typeof step === "string") {
    event.step = step;
  }
  if (typeof slug === "string") {
    event.slug = slug;
  }
  if (origin === LogOrigin.cli || origin === LogOrigin.mcp) {
    event.origin = origin;
  }
  return event;
};

/** The renamer command of this extension: `extension.ts` registers the embedded renamer under the prefix `variant`. */
const SET_CHAT_EMOJI_COMMAND = "variant.setChatEmoji";

/**
 * The `setChatEmoji` request: runs the embedded renamer's command and answers the title it wrote. This is an editor
 * request, not a lifecycle one: no variant is started, stopped or changed.
 */
const setChatEmoji = async (args: Record<string, unknown>): Promise<{ title: string }> => {
  const { chatId, emoji } = args;
  if (typeof chatId !== "string" || chatId.length === 0 || typeof emoji !== "string" || emoji.length === 0) {
    throw new Error("setChatEmoji needs the string arguments chatId and emoji");
  }
  const title = await vscode.commands.executeCommand<string | false>(SET_CHAT_EMOJI_COMMAND, chatId, emoji);
  if (typeof title !== "string") {
    throw new Error("chat renaming is off: the variant.enable setting is false");
  }
  return { title };
};

const listeners = new Map<string, SocketListener>();

export const stopSockets = async (): Promise<void> => {
  const owned = [...listeners.values()];
  listeners.clear();
  await Promise.all(owned.map((listener) => listener.stop()));
};

/**
 * Specification: openspec/specs/variant-vscode/ipc-endpoint/spec.md
 */
export const bindSockets = async (onLog?: (event: LogEvent) => void): Promise<void> => {
  const folders = vscode.workspace?.workspaceFolders ?? [];
  const paths = new Set(folders.map((folder) => socketPath(folder.uri.fsPath)));
  for (const path of paths) {
    if (listeners.has(path)) {
      continue;
    }
    const listener = createListener(path, (request) => {
      if (request.name === "setChatEmoji") {
        return setChatEmoji(request.args);
      }
      if (request.name === "log") {
        const event = logEvent(request.args);
        onLog?.(event);
        return {};
      }
      if (LIFECYCLE_COMMANDS.has(request.name)) {
        throw new Error(`${request.name} is not handled on the extension socket`);
      }
      throw new Error(`unsupported editor request: ${request.name}`);
    });
    try {
      await listener.start();
      listeners.set(path, listener);
    } catch {
      await listener.stop();
    }
  }
};
