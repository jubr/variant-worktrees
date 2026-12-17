import { afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LogLevel, log, setLogSink } from "variant-api";
import { createListener, type IpcRequest, socketPaths } from "variant-ipc";
import { attachLogLevel, finishCliLog } from "./ipc-vscode.ts";
import { runCommand, withVariants } from "./test/cli.js";

const roots: string[] = [];

const waitFor = async (ready: () => boolean): Promise<void> => {
  const deadline = Date.now() + 1000;
  while (!ready()) {
    if (Date.now() > deadline) {
      return;
    }
    await Bun.sleep(10);
  }
};

describe("vscode log stream", () => {
  afterEach(() => {
    setLogSink(undefined);
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("sends an info event to the project socket and keeps it off stdout", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const seen: IpcRequest[] = [];
    const listener = createListener(socketPaths(directory)[0] as string, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    const stdout: string[] = [];
    const write = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string | Uint8Array) => {
      stdout.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stdout.write;
    try {
      attachLogLevel(LogLevel.warn, { directory });
      log(LogLevel.info, "+ mise install", { step: "create", slug: "add-auth" });
      await waitFor(() => seen.length > 0);
      await finishCliLog();
    } finally {
      process.stdout.write = write;
      setLogSink(undefined);
      await listener.stop();
    }

    expect(seen).toEqual([
      {
        name: "log",
        args: { level: "info", message: "+ mise install", step: "create", slug: "add-auth", origin: "cli" },
      },
    ]);
    expect(seen.some((request) => request.args.step === "cli" || request.args.step === "ipc")).toBe(false);
    expect(stdout.join("")).not.toContain("+ mise install");
  });

  it("sends an event to an editor that listens on the fallback path", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const fallback = socketPaths(directory).at(-1) as string;
    expect(fallback).not.toBe(socketPaths(directory)[0]);
    const seen: IpcRequest[] = [];
    const listener = createListener(fallback, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    try {
      attachLogLevel(LogLevel.warn, { directory });
      log(LogLevel.info, "+ mise install", { step: "create", slug: "add-auth" });
      await waitFor(() => seen.length > 0);
      await finishCliLog();
    } finally {
      setLogSink(undefined);
      await listener.stop();
    }

    expect(seen).toHaveLength(1);
    expect(seen[0]?.args.message).toBe("+ mise install");
  });

  it("sends the autodetected slug when the event has none and keeps an explicit slug", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    execFileSync("git", ["init", "-q", "-b", "main", directory]);
    const seen: IpcRequest[] = [];
    const listener = createListener(socketPaths(directory)[0] as string, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    const stderr: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      stderr.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.debug, { directory });
      log(LogLevel.info, "listed variants");
      log(LogLevel.info, "+ mise install", { step: "create", slug: "add-auth" });
      await waitFor(() => seen.some((request) => request.args.message === "listed variants"));
      await finishCliLog();
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
      await listener.stop();
    }

    expect(seen).toContainEqual({
      name: "log",
      args: { level: "info", message: "listed variants", origin: "cli", slug: "main" },
    });
    expect(seen.some((request) => request.args.step === "cli" || request.args.step === "ipc")).toBe(false);
    expect(stderr.join("")).not.toContain("[debug] cli end");
    expect(seen).toContainEqual({
      name: "log",
      args: { level: "info", message: "+ mise install", step: "create", slug: "add-auth", origin: "cli" },
    });
    expect(stderr.join("")).not.toContain("main");
  });

  it("stamps an explicit slug on a bare event and does not send ipc or cli", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    execFileSync("git", ["init", "-q", "-b", "main", directory]);
    const seen: IpcRequest[] = [];
    const listener = createListener(socketPaths(directory)[0] as string, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    try {
      attachLogLevel(LogLevel.debug, { directory, slug: "release-smoke" });
      log(LogLevel.debug, "ready");
      await waitFor(() => seen.some((request) => request.args.message === "ready"));
      await finishCliLog();
      expect(seen).toContainEqual({
        name: "log",
        args: { level: "debug", message: "ready", origin: "cli", slug: "release-smoke" },
      });
      expect(seen.some((request) => request.args.step === "cli" || request.args.step === "ipc")).toBe(false);
      expect(seen.some((request) => request.args.slug === "main")).toBe(false);
    } finally {
      setLogSink(undefined);
      await listener.stop();
    }
  });

  it("hides connect failure at debug and does not create the socket", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.debug, { directory });
      log(LogLevel.info, "listed variants");
      log(LogLevel.warn, "still going");
      await finishCliLog();
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
    }

    expect(lines.join("")).not.toContain("connect failed");
    expect(lines.join("")).not.toContain("[debug] cli end");
    expect(socketPaths(directory).some((path) => existsSync(path))).toBe(false);
  });

  it("logs connect failure once at trace and does not send that line", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.trace, { directory });
      log(LogLevel.info, "listed variants");
      await Bun.sleep(50);
      await finishCliLog();
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
    }

    expect(lines.filter((line) => line.includes("connect failed"))).toEqual([
      "[trace] ipc connect failed: file not found\n",
    ]);
    expect(socketPaths(directory).some((path) => existsSync(path))).toBe(false);
  });

  it("logs connect success once at debug", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const seen: IpcRequest[] = [];
    const listener = createListener(socketPaths(directory)[0] as string, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.debug, { directory });
      log(LogLevel.info, "listed variants");
      log(LogLevel.warn, "still going");
      await finishCliLog();
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
      await listener.stop();
    }

    expect(lines.join("")).not.toContain("[debug] ipc connected");
    expect(lines.join("")).not.toContain("[debug] cli end");
    expect(lines.join("")).not.toContain("connect failed");
    expect(seen.filter((request) => request.args.step === "ipc" || request.args.step === "cli")).toHaveLength(0);
  });

  it("prints no socket debug when list finds no vscode", () =>
    withVariants(async (environment, directory) => {
      const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
      const started = Date.now();
      const result = await runCommand(["bun", cli], ["list", "--log-level=debug"], environment, directory);

      expect(result.exitCode).toBe(0);
      expect(Date.now() - started).toBeLessThan(1500);
      expect(result.stdout).toContain("alpha");
      expect(result.stderr).not.toContain("connect failed");
      expect(result.stderr).not.toContain("[debug] cli end");
      expect(result.stderr).not.toContain("[debug] ipc connected");
      expect(result.stderr).not.toContain("[debug] ipc write failed");
      expect(socketPaths(directory).some((path) => existsSync(path))).toBe(false);
    }));

  it("prints one trace line when list finds no vscode", () =>
    withVariants(async (environment, directory) => {
      const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
      const result = await runCommand(["bun", cli], ["list", "--log-level=trace"], environment, directory);

      expect(result.exitCode).toBe(0);
      expect(result.stderr.split("\n").filter((line) => line.includes("connect failed"))).toEqual([
        "[trace] ipc connect failed: file not found",
      ]);
    }));

  it("prints no socket debug when vscode is listening", () =>
    withVariants(async (environment, directory) => {
      const seen: IpcRequest[] = [];
      const listener = createListener(socketPaths(directory)[0] as string, (request) => {
        seen.push(request);
        return {};
      });
      await listener.start();
      try {
        const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
        const result = await runCommand(["bun", cli], ["list", "--log-level=debug"], environment, directory);
        expect(result.exitCode).toBe(0);
        expect(result.stdout).toContain("alpha");
        expect(result.stderr).not.toContain("[debug] ipc connected");
        expect(result.stderr).not.toContain("[debug] cli end");
        expect(result.stderr).not.toContain("connect failed");
        expect(seen.some((request) => request.args.step === "cli" || request.args.step === "ipc")).toBe(false);
      } finally {
        await listener.stop();
      }
    }));

  it("hides socket debug at the default threshold", () =>
    withVariants(async (environment, directory) => {
      const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
      const result = await runCommand(["bun", cli], ["list"], environment, directory);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("alpha");
      expect(result.stderr).not.toMatch(/^\[debug\]/m);
    }));

  it("does not connect before the first event", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    mkdirSync(join(directory, ".vscode"), { recursive: true });
    let accepts = 0;
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      accepts += 1;
      sockets.push(socket);
      let buffer = "";
      socket.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          buffer = buffer.slice(newline + 1);
          socket.write("{}\n");
          newline = buffer.indexOf("\n");
        }
      });
    });
    await listen(server, socketPaths(directory)[0] as string);
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = (() => true) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.debug, { directory });
      await Bun.sleep(30);
      expect(accepts).toBe(0);
      log(LogLevel.info, "listed variants");
      log(LogLevel.warn, "still going");
      await waitFor(() => accepts === 1);
      expect(accepts).toBe(1);
      await finishCliLog();
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
      for (const socket of sockets) {
        socket.destroy();
      }
      await closeServer(server);
    }
  });

  it("sends an info event that stderr hides below warn", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const seen: IpcRequest[] = [];
    const listener = createListener(socketPaths(directory)[0] as string, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.warn, { directory });
      log(LogLevel.info, "listed variants");
      await waitFor(() => seen.length > 0);
      await finishCliLog();
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
      await listener.stop();
    }

    expect(lines.join("")).not.toContain("listed variants");
    expect(seen).toContainEqual({ name: "log", args: { level: "info", message: "listed variants", origin: "cli" } });
  });

  it("does not fail or reconnect when vscode rejects the log request", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    mkdirSync(join(directory, ".vscode"), { recursive: true });
    let accepts = 0;
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      accepts += 1;
      sockets.push(socket);
      let buffer = "";
      socket.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          buffer = buffer.slice(newline + 1);
          socket.write(`${JSON.stringify({ error: { message: "nope" } })}\n`);
          newline = buffer.indexOf("\n");
        }
      });
    });
    await listen(server, socketPaths(directory)[0] as string);
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = (() => true) as typeof process.stderr.write;
    try {
      attachLogLevel(LogLevel.debug, { directory });
      log(LogLevel.info, "one");
      log(LogLevel.warn, "two");
      await waitFor(() => accepts === 1);
      await finishCliLog();
      expect(accepts).toBe(1);
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
      for (const socket of sockets) {
        socket.destroy();
      }
      await closeServer(server);
    }
  });

  const stalledWriteLines = async (level: LogLevel): Promise<string[]> => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    mkdirSync(join(directory, ".vscode"), { recursive: true });
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      sockets.push(socket);
    });
    await listen(server, socketPaths(directory)[0] as string);
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    const started = Date.now();
    try {
      attachLogLevel(level, { directory });
      log(LogLevel.info, "one");
      log(LogLevel.info, "two");
      const outcome = await Promise.race([
        finishCliLog().then(() => "done" as const),
        Bun.sleep(1800).then(() => "hung" as const),
      ]);
      expect(outcome).toBe("done");
      expect(Date.now() - started).toBeLessThan(1800);
      return lines;
    } finally {
      process.stderr.write = write;
      setLogSink(undefined);
      for (const socket of sockets) {
        socket.destroy();
      }
      await closeServer(server);
    }
  };

  it("stops without a write-failed line when a write is not answered within one second", async () => {
    const lines = await stalledWriteLines(LogLevel.debug);
    expect(lines.join("")).not.toContain("write failed");
    expect(lines.join("")).not.toContain("[debug] cli end");
  });

  it("exits the process when the editor accepts the connection but never answers or closes", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-hang-")));
    roots.push(directory);
    mkdirSync(join(directory, ".vscode"), { recursive: true });
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      sockets.push(socket);
    });
    await listen(server, socketPaths(directory)[0] as string);
    try {
      const proc = Bun.spawn(["bun", "run", join(import.meta.dir, "cli.ts"), "down", "--log-level=debug"], {
        cwd: directory,
        env: { ...process.env, NO_COLOR: "1", VARIANT_WORKTREE: "0" },
        stdout: "ignore",
        stderr: "pipe",
      });
      const outcome = await Promise.race([
        proc.exited.then(() => "exited" as const),
        Bun.sleep(8000).then(() => "hung" as const),
      ]);
      if (outcome === "hung") {
        proc.kill();
      }
      expect(outcome).toBe("exited");
      const stderr = await new Response(proc.stderr).text();
      expect(stderr).not.toContain("write failed");
      expect(stderr).not.toContain("[debug] cli end");
    } finally {
      for (const socket of sockets) {
        socket.destroy();
      }
      await closeServer(server);
    }
  }, 15000);

  it("delivers queued logs when a later connect succeeds while the process is alive", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-vscode-log-")));
    roots.push(directory);
    const seen: IpcRequest[] = [];
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    attachLogLevel(LogLevel.trace, { directory, slug: "demo" });
    log(LogLevel.info, "one", { step: "create" });
    log(LogLevel.info, "two", { step: "create" });
    await Bun.sleep(40);
    const listener = createListener(socketPaths(directory)[0] as string, (request) => {
      seen.push(request);
      return {};
    });
    await listener.start();
    try {
      await waitFor(() => seen.length >= 2);
      expect(seen.map((request) => request.args.message)).toEqual(["one", "two"]);
      expect(lines.filter((line) => line.includes("connect failed"))).toHaveLength(1);
      expect(seen.some((request) => String(request.args.message).includes("connect failed"))).toBe(false);
    } finally {
      await finishCliLog();
      process.stderr.write = write;
      setLogSink(undefined);
      await listener.stop();
    }
  });

  it("hides the stalled write at the default threshold", async () => {
    const lines = await stalledWriteLines(LogLevel.warn);
    expect(lines.filter((line) => line.includes("write failed"))).toEqual([]);
    expect(lines.filter((line) => line.startsWith("[warn]"))).toEqual([]);
  });
});

const listen = (server: Server, path: string): Promise<void> =>
  new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(path, () => {
      server.off("error", reject);
      resolve();
    });
  });

const closeServer = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    server.close(() => resolve());
  });
