import { createLogger, type Logger, silentLogger } from "chat-renamer-api";
import * as vscode from "vscode";

export const DEFAULT_LOG_CHANNEL_NAME = "Chat Renamer";

const OUTPUT_SHOW_PREFIX = "workbench.action.output.show.";

/** The logger of an extension log channel, and the way to show that same channel. */
export interface ExtensionLogChannel {
  log: Logger;
  /** Shows the Output panel with this channel selected. */
  show(): Promise<void>;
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
    return { log: silentLogger, show: async () => {} };
  }
  const channel = vscode.window.createOutputChannel(channelName, { log: true });
  context.subscriptions.push(channel);
  return {
    log: createLogger(channel),
    show: async () => {
      // AIDEV-NOTE: as Previewur's `Logger.show`. `channel.show(true)` reveals the panel; the editor's own
      // `workbench.action.output.show.<extension id>.<channel>.<workspace id>` command selects this channel.
      channel.show(true);
      try {
        const extensionId = context.extension?.id.toLowerCase();
        const name = channelName.toLowerCase();
        const commands = await vscode.commands.getCommands(true);
        const showCommand = commands.find((id) => {
          const lower = id.toLowerCase();
          return (
            lower.startsWith(OUTPUT_SHOW_PREFIX) &&
            extensionId !== undefined &&
            lower.includes(extensionId) &&
            // The name ends the channel part of the id, so `Name - demo` is not `Name`.
            (lower.includes(`${name}.`) || lower.endsWith(name))
          );
        });
        if (showCommand !== undefined) {
          await vscode.commands.executeCommand(showCommand);
        }
      } catch {
        // The panel is already revealed by `channel.show(true)`; selecting the channel is best effort.
      }
    },
  };
};

/** The logger of {@link createExtensionLogChannel}, for callers that never show the channel. */
export const createExtensionLog = (
  context: vscode.ExtensionContext,
  channelName: string = DEFAULT_LOG_CHANNEL_NAME,
): Logger => createExtensionLogChannel(context, channelName).log;
