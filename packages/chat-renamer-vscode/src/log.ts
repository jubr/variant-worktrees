import { createLogger, type Logger, silentLogger } from "chat-renamer-api";
import * as vscode from "vscode";

export const DEFAULT_LOG_CHANNEL_NAME = "Chat Renamer";

/** The logger of an extension log channel, and the way to show that same channel. */
export interface ExtensionLogChannel {
  log: Logger;
  /** Shows the Output panel on this channel. Keeps editor focus unless `preserveFocus` is false. */
  show(preserveFocus?: boolean): void;
}

/**
 * A log output channel and its logger. A log channel is listed by Developer: Show Logs… and has its own log level.
 * Outside a real editor host (unit tests) it returns the silent logger and a `show` that does nothing.
 */
export const createExtensionLogChannel = (
  context: vscode.ExtensionContext,
  channelName: string = DEFAULT_LOG_CHANNEL_NAME,
): ExtensionLogChannel => {
  if (typeof vscode.env?.appName !== "string") {
    return { log: silentLogger, show: () => {} };
  }
  const channel = vscode.window.createOutputChannel(channelName, { log: true });
  context.subscriptions.push(channel);
  return {
    log: createLogger(channel),
    show: (preserveFocus = true) => channel.show(preserveFocus),
  };
};

/** The logger of {@link createExtensionLogChannel}, for callers that never show the channel. */
export const createExtensionLog = (
  context: vscode.ExtensionContext,
  channelName: string = DEFAULT_LOG_CHANNEL_NAME,
): Logger => createExtensionLogChannel(context, channelName).log;
