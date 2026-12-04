import { type LogEvent, type LogLevel, LogOrigin, loadConfig, logD, logT, resolveSlug, setLogSink } from "variant-api";
import { connect, type IpcClient, socketPath } from "variant-ipc";
import { showsOnStderr, writeStderrLog } from "./ipc-log.js";

const WRITE_MS = 1000;
const RETRY_MS = 80;

let vscodeClient: IpcClient | undefined;
let connecting: Promise<void> | undefined;
let flushChain = Promise.resolve();
let reportedConnect = false;
let socketDropped = false;
let epoch = 0;
let attempts = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let queue: LogEvent[] = [];
let boundDirectory: string | undefined;
let boundSlug: string | undefined;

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
  epoch += 1;
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }
  const client = vscodeClient;
  vscodeClient = undefined;
  queue = [];
  client?.destroy();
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

const reportConnectFailure = (error: unknown): void => {
  if (reportedConnect) {
    return;
  }
  reportedConnect = true;
  logT(`connect failed: ${connectReason(error)}`, { step: "ipc" });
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

const send = async (client: IpcClient, event: LogEvent): Promise<void> => {
  if (socketDropped || vscodeClient !== client || localOnly(event)) {
    return;
  }
  const args: Record<string, unknown> = { level: event.level, message: event.message, origin: LogOrigin.cli };
  if (event.step !== undefined) {
    args.step = event.step;
  }
  const eventSlug = event.slug ?? boundSlug;
  if (eventSlug !== undefined) {
    args.slug = eventSlug;
  }
  const pending = client.request({ name: "log", args });
  void pending.catch(() => undefined);
  try {
    await limitedWrite(pending);
  } catch (error) {
    if (error instanceof Error && error.message === "socket write timed out") {
      dropSocket();
    }
  }
};

const flush = (): void => {
  const client = vscodeClient;
  if (client === undefined) {
    return;
  }
  const batch = queue.splice(0, queue.length);
  for (const event of batch) {
    flushChain = flushChain.then(() => send(client, event)).catch(() => undefined);
  }
};

const beginConnect = (): void => {
  if (socketDropped || boundDirectory === undefined || connecting !== undefined || attempts >= 2) {
    return;
  }
  const epochAtStart = epoch;
  const directory = boundDirectory;
  attempts += 1;
  const attempt = attempts;
  connecting = connect(socketPath(directory), { ref: false }).then(
    (next) => {
      connecting = undefined;
      if (epochAtStart !== epoch || socketDropped) {
        next.destroy();
        return;
      }
      vscodeClient = next;
      flush();
    },
    (error: unknown) => {
      connecting = undefined;
      if (epochAtStart !== epoch || socketDropped) {
        return;
      }
      reportConnectFailure(error);
      if (attempt === 1) {
        retryTimer = setTimeout(() => {
          retryTimer = undefined;
          beginConnect();
        }, RETRY_MS);
        retryTimer.unref();
      }
    },
  );
};

const enqueue = (event: LogEvent): void => {
  if (localOnly(event) || socketDropped || boundDirectory === undefined) {
    return;
  }
  queue.push(event);
  if (vscodeClient !== undefined) {
    flush();
    return;
  }
  if (connecting === undefined && retryTimer === undefined) {
    beginConnect();
  }
};

/**
 * Prints events at or above `level` to stderr. Lower events are dropped.
 * `vscode` also sends every event on the project socket, except steps `ipc` and `cli`.
 * Specification: openspec/specs/variant-cli/logging/spec.md
 */
export const attachLogLevel = (level: LogLevel, vscode?: { directory: string; slug?: string }): void => {
  boundDirectory = vscode?.directory;
  boundSlug = vscode?.slug ?? (boundDirectory === undefined ? undefined : detectedSlug(boundDirectory));
  epoch += 1;
  vscodeClient = undefined;
  connecting = undefined;
  flushChain = Promise.resolve();
  reportedConnect = false;
  socketDropped = false;
  attempts = 0;
  queue = [];
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }
  setLogSink((event: LogEvent) => {
    if (showsOnStderr(event, level)) {
      writeStderrLog(event);
    }
    enqueue(event);
  });
};

/**
 * Drops a connect that has not succeeded. Waits only for writes already started on a live connection, bounded by the
 * one-second write limit.
 * Specification: openspec/specs/variant-cli/logging/spec.md
 */
const settleSoon = (pending: Promise<void>): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, 30);
    timer.unref();
    void pending.then(resolve, resolve);
  });

export const finishCliLog = async (): Promise<void> => {
  // AIDEV-NOTE: `list` emits no socket-eligible event. Probe once so a missing editor is still one trace line, then abandon if it has not failed yet.
  if (vscodeClient === undefined && connecting === undefined && attempts === 0 && !socketDropped) {
    beginConnect();
  }
  if (vscodeClient === undefined && connecting !== undefined) {
    await settleSoon(connecting);
  }
  if (vscodeClient === undefined) {
    epoch += 1;
    if (retryTimer !== undefined) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }
    queue = [];
    return;
  }
  const pending = flushChain;
  await pending;
  vscodeClient?.close();
  vscodeClient = undefined;
  epoch += 1;
  queue = [];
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
