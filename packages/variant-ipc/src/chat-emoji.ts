import { logD } from "variant-log";
import { connect, type IpcClient, socketPaths } from "./index.js";

/** How long the editor has to answer `setChatEmoji`. */
export const CHAT_EMOJI_MS = 5000;

const connectReason = (error: unknown): string => {
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "";
  if (code === "ENOENT") {
    return "file not found";
  }
  if (code === "ECONNREFUSED") {
    return "connection refused";
  }
  if (code === "EACCES" || code === "EPERM") {
    return "permission denied";
  }
  if (error instanceof Error && error.message !== "") {
    return error.message.split("\n")[0] ?? error.message;
  }
  return code === "" ? "unknown" : code;
};

/**
 * The `setEmoji` hook of `chatPhase`: asks the editor on the project socket to put `emoji` on the chat `chatId`, and
 * returns the title that the editor answers. It rejects when no editor listens, when the editor fails the request, and
 * when it does not answer within {@link CHAT_EMOJI_MS}. It never starts an editor and never retries.
 * The request and the answer, or why there is none, are logged at `debug` with the step `ipc`.
 * Specification: openspec/specs/variant-cli/chat-phase/spec.md
 */
export const requestChatEmoji =
  (directory: string) =>
  async (chatId: string, emoji: string): Promise<{ title?: string } | undefined> => {
    const request = { name: "setChatEmoji", args: { chatId, emoji } };
    let client: IpcClient;
    try {
      client = await connect(socketPaths(directory));
    } catch (error) {
      const reason = `no editor: ${connectReason(error)}`;
      logD(`recv failed: ${reason}`, { step: "ipc" });
      throw new Error(reason);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      logD(`send: ${JSON.stringify(request)}`, { step: "ipc" });
      const answer = await Promise.race([
        client.request(request),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error(`the editor did not answer within ${CHAT_EMOJI_MS / 1000} s`)),
            CHAT_EMOJI_MS,
          );
        }),
      ]);
      logD(`recv: ${JSON.stringify(answer)}`, { step: "ipc" });
      const title = typeof answer === "object" && answer !== null && "title" in answer ? answer.title : undefined;
      return typeof title === "string" && title !== "" ? { title } : undefined;
    } catch (error) {
      logD(`recv failed: ${error instanceof Error ? error.message : String(error)}`, { step: "ipc" });
      throw error;
    } finally {
      clearTimeout(timer);
      client.destroy();
    }
  };
