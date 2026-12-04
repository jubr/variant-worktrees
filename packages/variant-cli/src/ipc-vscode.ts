import { type LogEvent, type LogLevel, LogOrigin, loadConfig, logD, resolveSlug, setLogSink } from "variant-api";
import { connect, type IpcClient, socketPath } from "variant-ipc";
import { showsOnStderr, writeStderrLog } from "./ipc-log.js";

const WRITE_MS = 1000;

let vscodeClient: IpcClient | undefined;
let connecting: Promise<void> | undefined;
let sendChain = Promise.resolve();
let reportedConnect = false;
let socketDropped = false;
let warnedWrite = false;

const limitedWrite = (work: Promise<unknown>): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("socket write timed out")), WRITE_MS);
    work.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("socket write failed"));
      },
    );
  });

const dropSocket = (): void => {
  if (socketDropped) {
    return;
  }
  socketDropped = true;
  const client = vscodeClient;
  vscodeClient = undefined;
  client?.destroy();
  if (warnedWrite) {
    return;
  }
  warnedWrite = true;
  logD("write failed", { step: "ipc" });
};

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

const reportConnect = (ok: boolean, error?: unknown): void => {
  if (reportedConnect) {
    return;
  }
  reportedConnect = true;
  logD(ok ? "connected" : `connect failed: ${connectReason(error)}`, { step: "ipc" });
};

const detectedSlug = (directory: string): string | undefined => {
  try {
    const config = loadConfig({ cwd: directory });
    return resolveSlug(undefined, directory, config.variant.branchPrefixes, config.variant);
  } catch {
    return undefined;
  }
};

/** `ipc` and `cli` are the CLI's own bookkeeping. They stay on stderr and never go to vscode. */
const localOnly = (event: LogEvent): boolean => event.step === "ipc" || event.step === "cli";

const deliver = async (event: LogEvent, directory: string, slug: string | undefined): Promise<void> => {
  if (connecting === undefined) {
    connecting = connect(socketPath(directory)).then(
      (next) => {
        vscodeClient = next;
        reportConnect(true);
      },
      (error: unknown) => {
        vscodeClient = undefined;
        reportConnect(false, error);
      },
    );
  }
  await connecting;
  if (socketDropped || vscodeClient === undefined || localOnly(event)) {
    return;
  }
  const args: Record<string, unknown> = { level: event.level, message: event.message, origin: LogOrigin.cli };
  if (event.step !== undefined) {
    args.step = event.step;
  }
  const eventSlug = event.slug ?? slug;
  if (eventSlug !== undefined) {
    args.slug = eventSlug;
  }
  const pending = vscodeClient.request({ name: "log", args });
  void pending.catch(() => undefined);
  try {
    await limitedWrite(pending);
  } catch (error) {
    if (error instanceof Error && error.message === "socket write timed out") {
      dropSocket();
    }
  }
};

/**
 * Prints events at or above `level` to stderr. Lower events are dropped.
 * `vscode` also sends every event on the project socket, except steps `ipc` and `cli`.
 * Specification: openspec/specs/variant-cli/logging/spec.md
 */
export const attachLogLevel = (level: LogLevel, vscode?: { directory: string; slug?: string }): void => {
  const directory = vscode?.directory;
  const slug = vscode?.slug ?? (directory === undefined ? undefined : detectedSlug(directory));
  vscodeClient = undefined;
  connecting = undefined;
  sendChain = Promise.resolve();
  reportedConnect = false;
  socketDropped = false;
  warnedWrite = false;
  setLogSink((event: LogEvent) => {
    if (showsOnStderr(event, level)) {
      writeStderrLog(event);
    }
    if (directory === undefined) {
      return;
    }
    sendChain = sendChain.then(() => deliver(event, directory, slug)).catch(() => undefined);
  });
};

/** Emits the local CLI-end debug line, waits until queued vscode sends have finished, then closes the socket. */
export const finishCliLog = async (): Promise<void> => {
  logD("end", { step: "cli" });
  let pending = sendChain;
  for (;;) {
    await pending;
    if (pending === sendChain) {
      break;
    }
    pending = sendChain;
  }
  vscodeClient?.close();
  vscodeClient = undefined;
  connecting = undefined;
};

/** How long the editor has to answer `setChatEmoji`. */
export const CHAT_EMOJI_MS = 5000;

/**
 * The `setEmoji` hook of `chatPhase`: asks the editor on the project socket to put `emoji` on the chat `chatId`, and
 * returns the title that the editor answers. It rejects when no editor listens, when the editor fails the request, and
 * when it does not answer within {@link CHAT_EMOJI_MS}. It never starts an editor and never retries.
 * The request and the answer, or why there is none, are logged at `debug` with the step `ipc`.
 */
export const requestChatEmoji =
  (directory: string) =>
  async (chatId: string, emoji: string): Promise<{ title?: string } | undefined> => {
    const request = { name: "setChatEmoji", args: { chatId, emoji } };
    let client: IpcClient;
    try {
      client = await connect(socketPath(directory));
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
