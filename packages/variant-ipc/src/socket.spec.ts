import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createConnection, createServer, type Socket } from "node:net";
import { join } from "node:path";
import { type LogEvent, setLogSink } from "variant-log";
import { connect, createListener, socketPaths } from "./index.ts";

const tempDirectory = (): string => realpathSync(mkdtempSync(join("/tmp", "variant-ipc-")));

const writeFile = (path: string, contents: string): void => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, contents);
};

const permissionBits = (path: string): number => statSync(path).mode & 0o777;

const exchange = (path: string, requestLines: string[]): Promise<string[]> =>
  new Promise((resolve, reject) => {
    const socket = createConnection(path);
    const responses: string[] = [];
    let buffer = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("timed out waiting for a response"));
    }, 1000);
    const finish = (error?: Error): void => {
      clearTimeout(timer);
      socket.end();
      if (error) {
        reject(error);
        return;
      }
      resolve(responses);
    };
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        responses.push(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (responses.length === requestLines.length) {
          finish();
          return;
        }
      }
    });
    socket.once("error", (error) => finish(error));
    socket.once("connect", () => {
      socket.write(`${requestLines.join("\n")}\n`);
    });
  });

const INDEX = new URL("./index.ts", import.meta.url).pathname;

/** Runs `body` in a child bun process with `createListener` in scope and `path` bound to the socket path. */
const runChild = async (path: string, body: string, signal?: NodeJS.Signals): Promise<void> => {
  const script = `import { createListener } from ${JSON.stringify(INDEX)};
import { createServer } from "node:net";
import { rmSync } from "node:fs";
const path = ${JSON.stringify(path)};
const ready = () => { console.log("ready"); };
${body}`;
  const child = Bun.spawn([process.execPath, "-e", script], { stdout: "pipe", stderr: "inherit" });
  if (signal !== undefined) {
    const reader = child.stdout.getReader();
    await reader.read();
    child.kill(signal);
  }
  await child.exited;
};

const linkedSocket = (): { root: string; socketFile: string; start: string } => {
  const root = tempDirectory();
  const container = join(root, "vw");
  const main = join(container, "variant-worktrees");
  const worktree = join(container, "_v-lib-ipc");
  writeFile(join(main, "AGENTS.md"), "# main\n");
  writeFile(join(main, ".vscode", "settings.json"), "{}\n");
  writeFile(join(worktree, "variants.yaml"), "variant: {}\n");
  symlinkSync(join(main, "AGENTS.md"), join(container, "AGENTS.md"));
  return { root, socketFile: join(main, ".vscode", "vw.sock"), start: worktree };
};

const singleRepoSocket = (): { root: string; socketFile: string; start: string } => {
  const root = tempDirectory();
  const worktree = join(root, "_v-lib-ipc");
  writeFile(join(root, "AGENTS.md"), "# main\n");
  writeFile(join(worktree, "variants.yaml"), "variant: {}\n");
  return { root, socketFile: join(root, ".vscode", "vw.sock"), start: worktree };
};

describe("unix socket", () => {
  it("does not call variant-api", () => {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(manifest.dependencies?.["variant-api"]).toBeUndefined();
    expect(manifest.devDependencies?.["variant-api"]).toBeUndefined();
    const sources = readdirSync(new URL(".", import.meta.url))
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"))
      .map((name) => readFileSync(new URL(name, import.meta.url), "utf8"));
    expect(sources.some((source) => source.includes("variant-api"))).toBe(false);
  });

  describe("socketPaths", () => {
    const hashOf = (directory: string): string => createHash("sha256").update(directory).digest("hex").slice(0, 12);

    it("starts with vw.sock in a linked checkout .vscode directory", () => {
      const layout = linkedSocket();
      try {
        expect(socketPaths(layout.start, { env: {} })[0]).toBe(layout.socketFile);
        expect(layout.socketFile.endsWith(join(".vscode", "vw.sock"))).toBe(true);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });

    it("starts with vw.sock in a single-repo .vscode directory", () => {
      const layout = singleRepoSocket();
      try {
        expect(socketPaths(layout.start, { env: {} })[0]).toBe(layout.socketFile);
        expect(layout.socketFile.endsWith(join(".vscode", "vw.sock"))).toBe(true);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });

    it("lists the TMPDIR path second and the platform path third", () => {
      const layout = singleRepoSocket();
      try {
        const hash = hashOf(join(layout.root, ".vscode"));
        expect(socketPaths(layout.start, { platform: "darwin", env: { TMPDIR: "/var/folders/ab/T" } })).toEqual([
          layout.socketFile,
          `/var/folders/ab/T/variant-worktrees/vw-${hash}.sock`,
          `/tmp/variant-worktrees/vw-${hash}.sock`,
        ]);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });

    it("lists no TMPDIR path when TMPDIR is unset", () => {
      const layout = singleRepoSocket();
      try {
        const hash = hashOf(join(layout.root, ".vscode"));
        expect(socketPaths(layout.start, { platform: "linux", env: {} })).toEqual([
          layout.socketFile,
          `/tmp/variant-worktrees/vw-${hash}.sock`,
        ]);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });

    it("lists the platform path once when TMPDIR is the platform directory", () => {
      const layout = singleRepoSocket();
      try {
        const hash = hashOf(join(layout.root, ".vscode"));
        expect(socketPaths(layout.start, { platform: "linux", env: { TMPDIR: "/tmp" } })).toEqual([
          layout.socketFile,
          `/tmp/variant-worktrees/vw-${hash}.sock`,
        ]);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });

    it("builds the Windows platform path from the home directory and not from TEMP", () => {
      const layout = singleRepoSocket();
      try {
        const hash = hashOf(join(layout.root, ".vscode"));
        const paths = socketPaths(layout.start, {
          platform: "win32",
          home: "C:\\Users\\me",
          env: { TEMP: "D:\\Scratch", TMP: "D:\\Scratch" },
        });
        expect(paths.at(-1)).toBe(`C:\\Users\\me\\AppData\\Local\\Temp\\variant-worktrees\\vw-${hash}.sock`);
        expect(paths).toHaveLength(2);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });

    it("gives a main checkout and its worktree the same list", () => {
      const layout = linkedSocket();
      try {
        const main = join(layout.start, "..", "variant-worktrees");
        const options = { platform: "darwin", env: { TMPDIR: "/var/folders/ab/T" } } as const;
        expect(socketPaths(main, options)).toEqual(socketPaths(layout.start, options));
        expect(socketPaths(main, options)).toHaveLength(3);
      } finally {
        rmSync(layout.root, { recursive: true, force: true });
      }
    });
  });

  it("binds an owner-only socket and an owner-only directory", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    const listener = createListener(path, () => ({ ok: true }));
    try {
      await listener.start();
      expect(lstatSync(path).isSocket()).toBe(true);
      expect(permissionBits(path) & 0o077).toBe(0);
      expect(permissionBits(join(root, ".vscode")) & 0o077).toBe(0);
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  describe("listener on a list of paths", () => {
    /** A path no listener can bind: its parent is a regular file. */
    const blockedPath = (root: string, name = "blocker"): string => {
      writeFile(join(root, name), "not a directory");
      return join(root, name, "vw.sock");
    };
    const fallbackPath = (root: string, name = "fallback"): string =>
      join(root, name, "variant-worktrees", "vw-abc123abc123.sock");

    it("binds the first path and leaves the fallback unbound without a warning", async () => {
      const root = tempDirectory();
      const first = join(root, ".vscode", "vw.sock");
      const fallback = fallbackPath(root);
      const events: LogEvent[] = [];
      const listener = createListener([first, fallback], () => ({ ok: true }));
      setLogSink((event) => events.push(event));
      try {
        expect(await listener.start()).toBe(first);
        expect(existsSync(fallback)).toBe(false);
        expect(events).toEqual([]);
      } finally {
        setLogSink(undefined);
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("falls back when the first path cannot be bound and warns once", async () => {
      const root = tempDirectory();
      const first = blockedPath(root);
      const fallback = fallbackPath(root);
      const events: LogEvent[] = [];
      const listener = createListener([first, fallback], () => ({ ok: true }));
      setLogSink((event) => events.push(event));
      try {
        expect(await listener.start()).toBe(fallback);
        const [line] = await exchange(fallback, [JSON.stringify({ name: "list", args: {} })]);
        expect(line).toBe('{"ok":true}');
        expect(events).toHaveLength(1);
        expect(events[0]?.level).toBe("warn");
        expect(events[0]?.step).toBe("listen");
        expect(events[0]?.message).toContain(first);
        expect(events[0]?.message).toContain(fallback);
        expect(permissionBits(join(root, "fallback", "variant-worktrees")) & 0o077).toBe(0);
      } finally {
        setLogSink(undefined);
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("removes the fallback socket when the listener stops", async () => {
      const root = tempDirectory();
      const fallback = fallbackPath(root);
      const listener = createListener([blockedPath(root), fallback], () => ({ ok: true }));
      try {
        await listener.start();
        expect(existsSync(fallback)).toBe(true);
        await listener.stop();
        expect(existsSync(fallback)).toBe(false);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("does not fall back when a live listener owns the first path", async () => {
      const root = tempDirectory();
      const first = join(root, ".vscode", "vw.sock");
      const fallback = fallbackPath(root);
      const owner = createListener(first, () => ({ ok: true }));
      const second = createListener([first, fallback], () => ({ ok: false }));
      try {
        await owner.start();
        await expect(second.start()).rejects.toThrow();
        expect(existsSync(first)).toBe(true);
        expect(existsSync(fallback)).toBe(false);
      } finally {
        await second.stop();
        await owner.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("skips a fallback directory that allows group or other access", async () => {
      const root = tempDirectory();
      const unsafe = fallbackPath(root, "unsafe");
      const safe = fallbackPath(root, "safe");
      mkdirSync(join(unsafe, ".."), { recursive: true });
      chmodSync(join(unsafe, ".."), 0o755);
      const events: LogEvent[] = [];
      const listener = createListener([blockedPath(root), unsafe, safe], () => ({ ok: true }));
      setLogSink((event) => events.push(event));
      try {
        expect(await listener.start()).toBe(safe);
        expect(existsSync(unsafe)).toBe(false);
        expect(
          events.filter((event) => event.level === "warn" && event.message.startsWith(`cannot listen at ${unsafe}`)),
        ).toHaveLength(1);
      } finally {
        setLogSink(undefined);
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("uses an existing owner-only fallback directory", async () => {
      const root = tempDirectory();
      const fallback = fallbackPath(root);
      mkdirSync(join(fallback, ".."), { recursive: true });
      chmodSync(join(fallback, ".."), 0o700);
      const listener = createListener([blockedPath(root), fallback], () => ({ ok: true }));
      try {
        expect(await listener.start()).toBe(fallback);
      } finally {
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("fails with every path and one error event when nothing binds", async () => {
      const root = tempDirectory();
      const first = blockedPath(root);
      const second = blockedPath(root, "blocker2");
      const events: LogEvent[] = [];
      const listener = createListener([first, second], () => ({ ok: true }));
      setLogSink((event) => events.push(event));
      try {
        const failure = await listener.start().then(
          () => undefined,
          (error: Error) => error,
        );
        expect(failure?.message).toContain(first);
        expect(failure?.message).toContain(second);
        expect(events.filter((event) => event.level === "error")).toEqual([
          { level: "error", step: "listen", message: failure?.message },
        ]);
      } finally {
        setLogSink(undefined);
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("never binds a path beyond the first three", async () => {
      const root = tempDirectory();
      const fourth = join(root, "fourth", "vw.sock");
      const listener = createListener(
        [blockedPath(root, "a"), blockedPath(root, "b"), blockedPath(root, "c"), fourth],
        () => ({ ok: true }),
      );
      try {
        await expect(listener.start()).rejects.toThrow();
        expect(existsSync(fourth)).toBe(false);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  });

  it("keeps the mode of an existing directory", async () => {
    const root = tempDirectory();
    const directory = join(root, ".vscode");
    const path = join(directory, "vw.sock");
    mkdirSync(directory, { recursive: true });
    chmodSync(directory, 0o755);
    const listener = createListener(path, () => ({ ok: true }));
    try {
      await listener.start();
      expect(permissionBits(directory)).toBe(0o755);
      expect(permissionBits(path) & 0o077).toBe(0);
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("replaces a leftover socket file and accepts a connection", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    writeFile(path, "stale");
    const listener = createListener(path, (request) => ({ slug: request.args.slug }));
    try {
      await listener.start();
      const [line] = await exchange(path, [JSON.stringify({ name: "create", args: { slug: "test-feature" } })]);
      expect(line).toBe('{"slug":"test-feature"}');
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a second listener while the first still accepts connections", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const first = createListener(path, () => ({ ok: true }));
    const second = createListener(path, () => ({ ok: false }));
    try {
      await first.start();
      await expect(second.start()).rejects.toThrow();
      const [line] = await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
      expect(line).toBe('{"ok":true}');
    } finally {
      await second.stop();
      await first.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("delivers name and args and returns the handler value", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const seen: unknown[] = [];
    const listener = createListener(path, (request) => {
      seen.push(request);
      return { slug: "test-feature" };
    });
    try {
      await listener.start();
      const [line] = await exchange(path, [JSON.stringify({ name: "create", args: { slug: "test-feature" } })]);
      expect(seen).toEqual([{ name: "create", args: { slug: "test-feature" } }]);
      expect(line).toBe('{"slug":"test-feature"}');
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("returns a non-empty error message when the handler fails", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const listener = createListener(path, () => {
      throw new Error("handler failed");
    });
    try {
      await listener.start();
      const [line] = await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
      const body = JSON.parse(line ?? "") as { error?: { message?: string } };
      expect(body.error?.message?.length).toBeGreaterThan(0);
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("emits one warn with step request for a line that is not JSON", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const events: LogEvent[] = [];
    const listener = createListener(path, () => ({ ok: true }));
    setLogSink((event) => events.push(event));
    try {
      await listener.start();
      const [invalid] = await exchange(path, ["not-json"]);
      const invalidBody = JSON.parse(invalid ?? "") as { error?: { message?: string } };
      expect(invalidBody.error?.message?.length).toBeGreaterThan(0);
      expect(events).toEqual([{ level: "warn", step: "request", message: invalidBody.error?.message }]);
    } finally {
      setLogSink(undefined);
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("emits one warn with step request for an invalid request", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const events: LogEvent[] = [];
    const listener = createListener(path, () => ({ ok: true }));
    setLogSink((event) => events.push(event));
    try {
      await listener.start();
      const [invalid] = await exchange(path, ["{}"]);
      const invalidBody = JSON.parse(invalid ?? "") as { error?: { message?: string } };
      expect(events).toEqual([{ level: "warn", step: "request", message: invalidBody.error?.message }]);
    } finally {
      setLogSink(undefined);
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("emits one error with step listen when a second listener finds a live socket", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    const events: LogEvent[] = [];
    const first = createListener(path, () => ({ ok: true }));
    const second = createListener(path, () => ({ ok: false }));
    setLogSink((event) => events.push(event));
    try {
      await first.start();
      await expect(second.start()).rejects.toThrow();
      expect(existsSync(path)).toBe(true);
      expect(events).toEqual([{ level: "error", step: "listen", message: `socket already listening at ${path}` }]);
    } finally {
      setLogSink(undefined);
      await first.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("emits nothing for a successful request", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const events: LogEvent[] = [];
    const listener = createListener(path, () => ({ ok: true }));
    setLogSink((event) => events.push(event));
    try {
      await listener.start();
      await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
      expect(events).toEqual([]);
    } finally {
      setLogSink(undefined);
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not add a log event when the handler fails", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const events: LogEvent[] = [];
    const listener = createListener(path, () => {
      throw new Error("handler failed");
    });
    setLogSink((event) => events.push(event));
    try {
      await listener.start();
      await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
      expect(events).toEqual([]);
    } finally {
      setLogSink(undefined);
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects an invalid line and still accepts a later connection", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const listener = createListener(path, () => ({ ok: true }));
    try {
      await listener.start();
      const [invalid] = await exchange(path, ["not-json"]);
      const invalidBody = JSON.parse(invalid ?? "") as { error?: { message?: string } };
      expect(invalidBody.error?.message?.length).toBeGreaterThan(0);
      const [line] = await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
      expect(line).toBe('{"ok":true}');
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("answers two requests on one connection in order", async () => {
    const root = tempDirectory();
    const path = join(root, "vw.sock");
    const listener = createListener(path, (request) => ({ n: request.args.n }));
    try {
      await listener.start();
      const lines = await exchange(path, [
        JSON.stringify({ name: "list", args: { n: 1 } }),
        JSON.stringify({ name: "list", args: { n: 2 } }),
      ]);
      expect(lines).toEqual(['{"n":1}', '{"n":2}']);
    } finally {
      await listener.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails a connect when no listener is bound and does not create the socket", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    try {
      expect(existsSync(path)).toBe(false);
      await expect(connect(path)).rejects.toThrow();
      expect(existsSync(path)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  describe("connect on a list of paths", () => {
    const answer = async (paths: string[]): Promise<unknown> => {
      const client = await connect(paths);
      try {
        return await client.request({ name: "list", args: {} });
      } finally {
        client.destroy();
      }
    };

    it("is served by the listener on the first path", async () => {
      const root = tempDirectory();
      const paths = [join(root, ".vscode", "vw.sock"), join(root, "fallback", "vw.sock")];
      const listener = createListener(paths[0] ?? "", () => ({ at: "first" }));
      try {
        await listener.start();
        expect(await answer(paths)).toEqual({ at: "first" });
      } finally {
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("is served by the listener on the fallback path alone", async () => {
      const root = tempDirectory();
      const paths = [join(root, ".vscode", "vw.sock"), join(root, "fallback", "vw.sock")];
      const listener = createListener(paths[1] ?? "", () => ({ at: "fallback" }));
      try {
        await listener.start();
        expect(await answer(paths)).toEqual({ at: "fallback" });
      } finally {
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("skips a stale file on the first path", async () => {
      const root = tempDirectory();
      const paths = [join(root, ".vscode", "vw.sock"), join(root, "fallback", "vw.sock")];
      writeFile(paths[0] ?? "", "stale");
      const listener = createListener(paths[1] ?? "", () => ({ at: "fallback" }));
      const events: LogEvent[] = [];
      setLogSink((event) => events.push(event));
      try {
        await listener.start();
        expect(await answer(paths)).toEqual({ at: "fallback" });
        expect(events).toEqual([]);
      } finally {
        setLogSink(undefined);
        await listener.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("fails and creates no socket file when no listener is bound", async () => {
      const root = tempDirectory();
      const paths = [join(root, ".vscode", "vw.sock"), join(root, "fallback", "vw.sock")];
      try {
        await expect(connect(paths)).rejects.toThrow();
        expect(paths.some((path) => existsSync(path))).toBe(false);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  });

  it("removes the socket file when the listener stops", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    const listener = createListener(path, () => ({ ok: true }));
    try {
      await listener.start();
      expect(existsSync(path)).toBe(true);
      await listener.stop();
      expect(existsSync(path)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("removes the socket and closes the client when a client holds a connection open", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    const listener = createListener(path, () => ({ ok: true }));
    try {
      await listener.start();
      const client = createConnection(path);
      await new Promise<void>((resolve, reject) => {
        client.once("connect", () => resolve());
        client.once("error", reject);
      });
      const closed = new Promise<void>((resolve) => client.once("close", () => resolve()));

      const outcome = await Promise.race([
        listener.stop().then(() => "stopped"),
        new Promise<string>((resolve) => setTimeout(() => resolve("blocked"), 1000)),
      ]);

      expect(outcome).toBe("stopped");
      expect(existsSync(path)).toBe(false);
      await closed;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("drops the connection at once when the client destroys it while the peer never closes", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    mkdirSync(join(root, ".vscode"), { recursive: true });
    const server = createServer();
    const peers: Socket[] = [];
    const peerClosed: Promise<void>[] = [];
    server.on("connection", (peer) => {
      peers.push(peer);
      peerClosed.push(new Promise<void>((resolve) => peer.once("close", () => resolve())));
    });
    try {
      await new Promise<void>((resolve) => server.listen(path, () => resolve()));
      const client = await connect(path);
      client.destroy();

      const outcome = await Promise.race([
        Promise.all(peerClosed).then(() => "closed"),
        new Promise<string>((resolve) => setTimeout(() => resolve("open"), 1000)),
      ]);
      expect(outcome).toBe("closed");
    } finally {
      for (const peer of peers) {
        peer.destroy();
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("leaves the live socket in place when a failed listener stops", async () => {
    const root = tempDirectory();
    const path = join(root, ".vscode", "vw.sock");
    const first = createListener(path, () => ({ ok: true }));
    const second = createListener(path, () => ({ ok: false }));
    try {
      await first.start();
      await expect(second.start()).rejects.toThrow();
      await second.stop();
      expect(existsSync(path)).toBe(true);
      const [line] = await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
      expect(line).toBe('{"ok":true}');
    } finally {
      await first.stop();
      rmSync(root, { recursive: true, force: true });
    }
  });

  describe("process exit", () => {
    it("removes nothing at exit once the listener has stopped", async () => {
      const root = tempDirectory();
      const path = join(root, ".vscode", "vw.sock");
      try {
        await runChild(
          path,
          `const first = createListener(path, () => ({}));
await first.start();
await first.stop();
await new Promise((resolve) => createServer().listen(path, resolve));
process.exit(0);`,
        );
        expect(existsSync(path)).toBe(true);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("leaves a file after SIGKILL that a new listener replaces", async () => {
      const root = tempDirectory();
      const path = join(root, ".vscode", "vw.sock");
      let listener: ReturnType<typeof createListener> | undefined;
      try {
        await runChild(
          path,
          `await createListener(path, () => ({})).start();
ready();
setInterval(() => {}, 1000);`,
          "SIGKILL",
        );
        expect(existsSync(path)).toBe(true);
        listener = createListener(path, () => ({ ok: true }));
        await listener.start();
        const [line] = await exchange(path, [JSON.stringify({ name: "list", args: {} })]);
        expect(line).toBe('{"ok":true}');
      } finally {
        await listener?.stop();
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("leaves a different file at the path when the process exits", async () => {
      const root = tempDirectory();
      const path = join(root, ".vscode", "vw.sock");
      try {
        await runChild(
          path,
          `await createListener(path, () => ({})).start();
rmSync(path);
await new Promise((resolve) => createServer().listen(path, resolve));
process.exit(0);`,
        );
        expect(existsSync(path)).toBe(true);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("removes the socket file when the process exits without stopping the listener", async () => {
      const root = tempDirectory();
      const path = join(root, ".vscode", "vw.sock");
      try {
        await runChild(
          path,
          `await createListener(path, () => ({})).start();
process.exit(0);`,
        );
        expect(existsSync(path)).toBe(false);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  });
});
