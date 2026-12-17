import { connect, socketPaths } from "variant-ipc";
import { LogLevel, LogOrigin } from "variant-log";

/** One editor-socket log line. A missing socket or a failed write does not throw. */
export const sendUiLog = async (directory: string, message: string, slug: string): Promise<void> => {
  try {
    const client = await connect(socketPaths(directory));
    try {
      await client.request({
        name: "log",
        args: { level: LogLevel.info, message, origin: LogOrigin.ui, slug },
      });
    } finally {
      client.close();
    }
  } catch {
    // The action still runs when the editor is closed.
  }
};
