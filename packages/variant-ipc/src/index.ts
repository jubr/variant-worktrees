import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import { createConnection, createServer, type Server, type Socket } from "node:net";
import { homedir } from "node:os";
import { dirname, join, posix, win32 } from "node:path";
import { resolveMainVscodeDir } from "variant-config";
import { logE, logW } from "variant-log";
import { z } from "zod";

/**
 * Specification: openspec/specs/variant-ipc/unix-socket/spec.md
 */
export const SOCKET_FILE_NAME = "vw.sock";

const requestSchema = z.object({
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
});

export type IpcRequest = z.infer<typeof requestSchema>;

export type IpcHandler = (request: IpcRequest) => unknown | Promise<unknown>;

export type SocketListener = {
  /** Resolves with the path that was bound. */
  start: () => Promise<string>;
  stop: () => Promise<void>;
};

export type IpcClient = {
  request: (message: IpcRequest) => Promise<unknown>;
  /** Ends the socket after queued writes. A peer that never closes keeps the process alive. */
  close: () => void;
  /** Drops the socket at once, for a peer that stopped answering. */
  destroy: () => void;
};

const FALLBACK_DIRECTORY = "variant-worktrees";

export interface SocketPathsOptions {
  /** Defaults to `process.platform`. */
  platform?: NodeJS.Platform;
  /** Defaults to the user's home directory; only the Windows path uses it. */
  home?: string;
  /** Defaults to `process.env`; only `TMPDIR` is read. */
  env?: Record<string, string | undefined>;
}

/**
 * The ordered socket paths of a start directory: `{.vscode}/vw.sock`, then `$TMPDIR/variant-worktrees/vw-<hash>.sock`
 * when `$TMPDIR` is set, then the same file in a directory of the platform's temporary location. Listener and clients
 * derive the same list from the same `.vscode` directory.
 */
export const socketPaths = (startDir: string, options: SocketPathsOptions = {}): string[] => {
  const vscodeDir = resolveMainVscodeDir(startDir);
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const path = platform === "win32" ? win32 : posix;
  const file = `vw-${createHash("sha256").update(vscodeDir).digest("hex").slice(0, 12)}.sock`;
  // AIDEV-NOTE: the platform directory must not come from the environment: the extension host and a CLI in some shell
  // have to find the same file, and TMPDIR differs per login, CI job and sandbox.
  const platformPath =
    platform === "win32"
      ? path.join(options.home ?? homedir(), "AppData", "Local", "Temp", FALLBACK_DIRECTORY, file)
      : path.join("/tmp", FALLBACK_DIRECTORY, file);
  const tmpdir = env.TMPDIR;
  const tmpdirPath = tmpdir ? path.join(tmpdir, FALLBACK_DIRECTORY, file) : undefined;
  return [
    join(vscodeDir, SOCKET_FILE_NAME),
    ...(tmpdirPath !== undefined && tmpdirPath !== platformPath ? [tmpdirPath] : []),
    platformPath,
  ];
};

const writeLine = (socket: Socket, value: unknown): void => {
  const encoded = JSON.stringify(value);
  socket.write(`${encoded === undefined ? "null" : encoded}\n`);
};

const errorLine = (socket: Socket, message: string): void => {
  writeLine(socket, { error: { message: message || "request failed" } });
};

const isErrorBody = (value: unknown): value is { error: { message: string } } => {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }
  const error = value.error;
  return typeof error === "object" && error !== null && "message" in error && typeof error.message === "string";
};

const handleLine = async (socket: Socket, line: string, handler: IpcHandler): Promise<void> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    logW("invalid JSON", { step: "request" });
    errorLine(socket, "invalid JSON");
    return;
  }
  const request = requestSchema.safeParse(parsed);
  if (!request.success) {
    logW("invalid request", { step: "request" });
    errorLine(socket, "invalid request");
    return;
  }
  try {
    writeLine(socket, await handler(request.data));
  } catch (error) {
    const message = error instanceof Error ? error.message : "request failed";
    errorLine(socket, message);
  }
};

const acceptsConnections = (path: string): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = createConnection(path);
    const finish = (live: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(live);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });

type FileId = { dev: number; ino: number };

const fileId = (path: string): FileId | undefined => {
  try {
    const { dev, ino } = statSync(path);
    return { dev, ino };
  } catch {
    return undefined;
  }
};

/** A path beyond this index of the list is never bound. */
const MAX_SOCKET_PATHS = 3;

/** A live listener answers the path: the start ends there and no later path is tried. */
class SocketInUseError extends Error {}

const failureReason = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return message.split("\n")[0] ?? message;
};

/**
 * Prepares the directory of a socket outside the `.vscode` directory: created owner-only, and an existing one is used
 * only when it is a real directory of the current user without group or other access. A shared temporary location
 * lets another user create the directory first.
 */
const preparePrivateDirectory = (directory: string): void => {
  if (!existsSync(directory)) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    chmodSync(directory, 0o700);
    return;
  }
  const stats = lstatSync(directory);
  if (!stats.isDirectory()) {
    throw new Error(`${directory} is not a directory`);
  }
  if (process.platform === "win32") {
    return;
  }
  if (typeof process.getuid === "function" && stats.uid !== process.getuid()) {
    throw new Error(`${directory} belongs to another user`);
  }
  if ((stats.mode & 0o077) !== 0) {
    throw new Error(`${directory} allows access to group or others`);
  }
};

export const createListener = (target: string | readonly string[], handler: IpcHandler): SocketListener => {
  const paths = (typeof target === "string" ? [target] : [...target]).slice(0, MAX_SOCKET_PATHS);
  let server: Server | undefined;
  let boundPath: string | undefined;
  const connections = new Set<Socket>();
  // AIDEV-NOTE: libuv unlinks the path only on `server.close()`. A process that exits without stop() leaves the file,
  // so a synchronous exit hook removes it. SIGKILL cannot be caught; the next start replaces the stale file.
  let owned: FileId | undefined;
  const onExit = (): void => {
    if (boundPath === undefined) {
      return;
    }
    const current = fileId(boundPath);
    if (owned === undefined || current === undefined || current.dev !== owned.dev || current.ino !== owned.ino) {
      return;
    }
    try {
      unlinkSync(boundPath);
    } catch {
      // already gone
    }
  };

  /** `outside` is a path other than the first: its directory is not the editor's `.vscode` directory. */
  const bindAt = async (path: string, outside: boolean): Promise<void> => {
    const parent = dirname(path);
    if (outside) {
      preparePrivateDirectory(parent);
    } else if (!existsSync(parent)) {
      mkdirSync(parent, { recursive: true, mode: 0o700 });
      chmodSync(parent, 0o700);
    }
    if (existsSync(path)) {
      if (await acceptsConnections(path)) {
        const message = `socket already listening at ${path}`;
        logE(message, { step: "listen" });
        throw new SocketInUseError(message);
      }
      unlinkSync(path);
    }

    const next = createServer((connection) => {
      connections.add(connection);
      connection.once("close", () => connections.delete(connection));
      let buffer = "";
      let chain = Promise.resolve();
      connection.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          chain = chain.then(() => handleLine(connection, line, handler)).catch(() => undefined);
          newline = buffer.indexOf("\n");
        }
      });
    });
    server = next;
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => {
          next.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          next.off("error", onError);
          resolve();
        };
        next.once("error", onError);
        next.once("listening", onListening);
        next.listen(path);
      });
      chmodSync(path, 0o600);
      owned = fileId(path);
      process.once("exit", onExit);
      boundPath = path;
    } catch (error) {
      server = undefined;
      next.close();
      throw error;
    }
  };

  return {
    start: async () => {
      const failures: string[] = [];
      for (const [index, path] of paths.entries()) {
        try {
          await bindAt(path, index > 0);
          return path;
        } catch (error) {
          if (error instanceof SocketInUseError) {
            throw error;
          }
          const reason = failureReason(error);
          failures.push(`${path}: ${reason}`);
          const next = paths[index + 1];
          if (next !== undefined) {
            logW(`cannot listen at ${path}: ${reason}; trying ${next}`, { step: "listen" });
          }
        }
      }
      const message = `cannot listen at any socket path (${failures.join("; ")})`;
      logE(message, { step: "listen" });
      throw new Error(message);
    },
    stop: async () => {
      if (boundPath === undefined || !server) {
        return;
      }
      const current = server;
      const path = boundPath;
      server = undefined;
      process.off("exit", onExit);
      boundPath = undefined;
      // AIDEV-NOTE: unlink first and destroy open connections: `close()` waits for every client, and a host that dies
      // mid-stop must already have removed the file.
      if (existsSync(path)) {
        unlinkSync(path);
      }
      for (const connection of connections) {
        connection.destroy();
      }
      await new Promise<void>((resolve, reject) => {
        current.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
};

export interface ConnectOptions {
  /** When false, a connect that has not succeeded does not keep the process alive. */
  ref?: boolean;
}

const connectTo = (path: string, options?: ConnectOptions): Promise<IpcClient> =>
  new Promise((resolve, reject) => {
    const socket = createConnection(path);
    if (options?.ref === false) {
      socket.unref();
    }
    let settled = false;
    const fail = (error: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      reject(error);
    };
    socket.once("error", fail);
    socket.once("connect", () => {
      if (settled) {
        return;
      }
      settled = true;
      if (options?.ref === false) {
        socket.ref();
      }
      const pending: Array<{
        resolve: (value: unknown) => void;
        reject: (error: Error) => void;
      }> = [];
      let buffer = "";
      socket.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          const waiter = pending.shift();
          if (waiter) {
            try {
              const value: unknown = JSON.parse(line);
              if (isErrorBody(value)) {
                waiter.reject(new Error(value.error.message || "request failed"));
              } else {
                waiter.resolve(value);
              }
            } catch (error) {
              waiter.reject(error instanceof Error ? error : new Error("invalid response"));
            }
          }
          newline = buffer.indexOf("\n");
        }
      });
      resolve({
        request: (message) =>
          new Promise((requestResolve, requestReject) => {
            pending.push({ resolve: requestResolve, reject: requestReject });
            socket.write(`${JSON.stringify(message)}\n`);
          }),
        close: () => {
          socket.end();
        },
        destroy: () => {
          socket.destroy();
        },
      });
    });
  });

/**
 * Connects to the first path that accepts a connection. An absent, stale or unreachable path is skipped without a log
 * event: no editor is the normal case for the CLI. When none accepts, the error of the last path rejects. Never creates a
 * socket file.
 */
export const connect = async (target: string | readonly string[], options?: ConnectOptions): Promise<IpcClient> => {
  const paths = (typeof target === "string" ? [target] : [...target]).slice(0, MAX_SOCKET_PATHS);
  let failure: unknown = new Error("no socket path given");
  for (const path of paths) {
    try {
      return await connectTo(path, options);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
};

export { CHAT_EMOJI_MS, requestChatEmoji } from "./chat-emoji.js";
