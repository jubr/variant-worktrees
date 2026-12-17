import { afterEach, describe, expect, it, spyOn } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createConnection } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createListener, socketPaths } from "variant-ipc";
import * as vscode from "vscode";
import { activate, deactivate } from "./extension.ts";
import { bindSockets } from "./ipc.ts";
import { mockHost } from "./test/mock-host.ts";

const tempDirectory = (): string => realpathSync(mkdtempSync(join("/tmp", "variant-vscode-ipc-")));

const writeFile = (path: string, contents: string): void => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, contents);
};

const extensionUri = vscode.Uri.file(fileURLToPath(new URL("..", import.meta.url)));
const globalStorageUri = vscode.Uri.file("/tmp/vw-tree-icons");

const context = (): vscode.ExtensionContext =>
  ({ subscriptions: [], extensionUri, globalStorageUri }) as unknown as vscode.ExtensionContext;

const useFolders = (...paths: string[]): void => {
  mockHost.workspace.workspaceFolders = paths.map((fsPath, index) => ({
    uri: { fsPath },
    name: fsPath,
    index,
  })) as unknown as vscode.WorkspaceFolder[];
};

const exchange = (path: string, requestLine: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const socket = createConnection(path);
    let buffer = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("timed out waiting for a response"));
    }, 5000);
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const newline = buffer.indexOf("\n");
      if (newline !== -1) {
        clearTimeout(timer);
        socket.end();
        resolve(buffer.slice(0, newline));
      }
    });
    socket.once("connect", () => {
      socket.write(`${requestLine}\n`);
    });
  });

const linkedLayout = (): { root: string; container: string; main: string; worktree: string; socketFile: string } => {
  const root = tempDirectory();
  const container = join(root, "vw");
  const main = join(container, "variant-worktrees");
  const worktree = join(container, "_v-lib-ipc");
  writeFile(join(main, "AGENTS.md"), "# main\n");
  writeFile(join(main, ".vscode", "settings.json"), "{}\n");
  writeFile(join(worktree, "variants.yaml"), "variant: {}\n");
  writeFile(join(worktree, ".vscode", "settings.json"), "{}\n");
  symlinkSync(join(main, "AGENTS.md"), join(container, "AGENTS.md"));
  symlinkSync(join(main, ".vscode"), join(container, ".vscode"));
  return { root, container, main, worktree, socketFile: join(main, ".vscode", "vw.sock") };
};

const singleRepoLayout = (): { root: string; worktree: string; socketFile: string } => {
  const root = tempDirectory();
  const worktree = join(root, "_v-lib-ipc");
  writeFile(join(root, "AGENTS.md"), "# main\n");
  writeFile(join(worktree, "variants.yaml"), "variant: {}\n");
  writeFile(join(worktree, ".vscode", "settings.json"), "{}\n");
  return { root, worktree, socketFile: join(root, ".vscode", "vw.sock") };
};

const roots: string[] = [];

describe("extension socket", () => {
  afterEach(async () => {
    mockHost.workspace.workspaceFolders = undefined;
    await deactivate();
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("listens on the linked checkout socket for a worktree workspace", async () => {
    const layout = linkedLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);

    await activate(context());

    expect(existsSync(layout.socketFile)).toBe(true);
    expect(existsSync(join(layout.worktree, ".vscode", "vw.sock"))).toBe(false);
    const line = await exchange(layout.socketFile, JSON.stringify({ name: "editor", args: {} }));
    expect(line.length).toBeGreaterThan(0);
  });

  it("listens on the linked checkout socket for the main checkout", async () => {
    const layout = linkedLayout();
    roots.push(layout.root);
    useFolders(layout.main);

    await activate(context());

    expect(existsSync(layout.socketFile)).toBe(true);
    const line = await exchange(layout.socketFile, JSON.stringify({ name: "editor", args: {} }));
    expect(line.length).toBeGreaterThan(0);
  });

  it("listens on the repo socket for a single-repo worktree", async () => {
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);

    await activate(context());

    expect(existsSync(layout.socketFile)).toBe(true);
    expect(existsSync(join(layout.worktree, ".vscode", "vw.sock"))).toBe(false);
  });

  it("shares one listener when two folders resolve to the same socket", async () => {
    const layout = linkedLayout();
    roots.push(layout.root);
    useFolders(layout.container, layout.main);

    await activate(context());

    expect(existsSync(layout.socketFile)).toBe(true);
    const line = await exchange(layout.socketFile, JSON.stringify({ name: "editor", args: {} }));
    expect(line.length).toBeGreaterThan(0);
  });

  describe("when the first path cannot be bound", () => {
    type Lines = { warn: string[]; error: string[] };

    /** Routes the Variant Worktrees channel into `lines`, and removes TMPDIR so the list has two paths. */
    const withChannel = async (body: (lines: Lines) => Promise<void>): Promise<void> => {
      const lines: Lines = { warn: [], error: [] };
      const original = vscode.window.createOutputChannel;
      const tmpdir = process.env.TMPDIR;
      vscode.window.createOutputChannel = ((name: string) => ({
        name,
        trace: () => {},
        debug: () => {},
        info: () => {},
        warn: (message: string) => {
          if (name === "Variant Worktrees") {
            lines.warn.push(message);
          }
        },
        error: (message: string) => {
          if (name === "Variant Worktrees") {
            lines.error.push(message);
          }
        },
        clear: () => {},
        appendLine: () => {},
        show: () => {},
        dispose: () => {},
      })) as unknown as typeof vscode.window.createOutputChannel;
      delete process.env.TMPDIR;
      mockHost.env.appName = "Cursor";
      try {
        await body(lines);
      } finally {
        mockHost.env.appName = undefined;
        vscode.window.createOutputChannel = original;
        if (tmpdir !== undefined) {
          process.env.TMPDIR = tmpdir;
        }
      }
    };

    const activateWith = (): Promise<void> =>
      activate({
        subscriptions: [],
        globalState: { get: () => undefined, update: async () => {} },
        extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
        extensionUri,
        globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
      } as unknown as vscode.ExtensionContext);

    it("binds the fallback path, warns once, and removes the fallback socket on deactivation", async () => {
      await withChannel(async (lines) => {
        const layout = singleRepoLayout();
        roots.push(layout.root);
        // The first path is blocked: its `.vscode` directory is a regular file.
        writeFile(join(layout.root, ".vscode"), "not a directory");
        useFolders(layout.worktree);
        const [first, fallback] = socketPaths(layout.worktree) as [string, string];
        expect(first).toBe(layout.socketFile);

        await activateWith();

        expect(lines.warn).toHaveLength(1);
        expect(lines.warn[0]).toContain(first);
        expect(lines.warn[0]).toContain(fallback);
        expect(lines.error).toEqual([]);
        const line = await exchange(fallback, JSON.stringify({ name: "editor", args: {} }));
        expect(line.length).toBeGreaterThan(0);

        await deactivate();
        expect(existsSync(fallback)).toBe(false);
      });
    });

    it("logs one error naming every path when none binds, and still completes the activation", async () => {
      await withChannel(async (lines) => {
        const layout = singleRepoLayout();
        roots.push(layout.root);
        writeFile(join(layout.root, ".vscode"), "not a directory");
        useFolders(layout.worktree);
        const [first, fallback] = socketPaths(layout.worktree) as [string, string];
        // A directory at the fallback path: it is not a live socket and cannot be replaced by one.
        mkdirSync(fallback, { recursive: true });
        try {
          await expect(activateWith()).resolves.toBeUndefined();

          expect(lines.error).toHaveLength(1);
          expect(lines.error[0]).toContain(first);
          expect(lines.error[0]).toContain(fallback);
        } finally {
          rmSync(fallback, { recursive: true, force: true });
        }
      });
    });
  });

  it("does not create a socket when no workspace folder is open", async () => {
    const cwdSocket = join(process.cwd(), ".vscode", "vw.sock");
    const before = existsSync(cwdSocket);
    mockHost.workspace.workspaceFolders = undefined;

    await activate(context());

    expect(existsSync(cwdSocket)).toBe(before);
    if (!before && existsSync(cwdSocket)) {
      rmSync(cwdSocket, { force: true });
    }
  });

  it("refuses create without calling variant-api", async () => {
    const source = readFileSync(new URL("./ipc.ts", import.meta.url), "utf8");
    expect(source.includes('from "variant-api";')).toBe(false);
    expect(source.includes('from "variant-api/commands"')).toBe(true);

    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    await activate(context());

    const line = await exchange(layout.socketFile, JSON.stringify({ name: "create", args: { slug: "test-feature" } }));
    const body = JSON.parse(line) as { error?: { message?: string } };
    expect(body.error?.message?.length).toBeGreaterThan(0);
  });

  it("refuses list without calling variant-api", async () => {
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    await activate(context());

    const line = await exchange(layout.socketFile, JSON.stringify({ name: "list", args: {} }));
    const body = JSON.parse(line) as { error?: { message?: string } };
    expect(body.error?.message?.length).toBeGreaterThan(0);
  });

  it.each([
    "up",
    "down",
    "watch",
    "implode",
  ])("refuses %s as a lifecycle command without calling variant-api", async (name) => {
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    await activate(context());

    const line = await exchange(layout.socketFile, JSON.stringify({ name, args: { slug: "test-feature" } }));
    const body = JSON.parse(line) as { error?: { message?: string } };
    expect(body.error?.message).toBe(`${name} is not handled on the extension socket`);
  });

  it("refuses bootstrap, which runs in the CLI and the library only", async () => {
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    await activate(context());

    const line = await exchange(layout.socketFile, JSON.stringify({ name: "bootstrap", args: { url: "/x" } }));
    const body = JSON.parse(line) as { error?: { message?: string } };
    expect(body.error?.message).toBe("unsupported editor request: bootstrap");
  });

  it("writes a log request on the Variant Worktrees channel", async () => {
    const infos: string[] = [];
    const original = vscode.window.createOutputChannel;
    vscode.window.createOutputChannel = ((name: string) => ({
      name,
      trace: () => {},
      debug: () => {},
      info: (message: string) => {
        if (name === "Variant Worktrees") {
          infos.push(message);
        }
      },
      warn: () => {},
      error: () => {},
      clear: () => {},
      append: () => {},
      appendLine: () => {},
      show: () => {},
      dispose: () => {},
    })) as unknown as typeof vscode.window.createOutputChannel;
    mockHost.env.appName = "Cursor";
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    try {
      await activate({
        subscriptions: [],
        globalState: { get: () => undefined, update: async () => {} },
        extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
        extensionUri,
        globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
      } as unknown as vscode.ExtensionContext);
      const line = await exchange(
        layout.socketFile,
        JSON.stringify({
          name: "log",
          args: { level: "info", message: '+"mise install"', step: "create", slug: "add-auth" },
        }),
      );
      expect(JSON.parse(line)).not.toHaveProperty("error");
      expect(infos).toContain('<add-auth> [create] +"mise install"');
      expect(infos.join("")).not.toContain("cmd=");
    } finally {
      mockHost.env.appName = undefined;
      vscode.window.createOutputChannel = original;
    }
  });

  it.each([
    "cli",
    "mcp",
    "ui",
  ] as const)("appends @%s on the channel when the log request names that origin", async (origin) => {
    const infos: string[] = [];
    const original = vscode.window.createOutputChannel;
    vscode.window.createOutputChannel = ((name: string) => ({
      name,
      trace: () => {},
      debug: () => {},
      info: (message: string) => {
        if (name === "Variant Worktrees") {
          infos.push(message);
        }
      },
      warn: () => {},
      error: () => {},
      clear: () => {},
      appendLine: () => {},
      show: () => {},
      dispose: () => {},
    })) as unknown as typeof vscode.window.createOutputChannel;
    mockHost.env.appName = "Cursor";
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    try {
      await activate({
        subscriptions: [],
        globalState: { get: () => undefined, update: async () => {} },
        extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
        extensionUri,
        globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
      } as unknown as vscode.ExtensionContext);
      const line = await exchange(
        layout.socketFile,
        JSON.stringify({ name: "log", args: { level: "info", message: "listed variants", origin } }),
      );
      expect(JSON.parse(line)).not.toHaveProperty("error");
      expect(infos).toContain(`listed variants @${origin}`);
      expect(infos.join("")).not.toContain(`[${origin}]`);
      for (const message of ["list", "list --verbose"]) {
        const hidden = await exchange(
          layout.socketFile,
          JSON.stringify({ name: "log", args: { level: "info", message, slug: "demo", origin } }),
        );
        expect(JSON.parse(hidden)).not.toHaveProperty("error");
      }
      expect(infos.filter((line) => line.endsWith(`list @${origin}`) || line.includes(" list "))).toEqual([]);
    } finally {
      mockHost.env.appName = undefined;
      vscode.window.createOutputChannel = original;
      await deactivate();
    }
  });

  it("adds no suffix when the log request names an unknown origin", async () => {
    const infos: string[] = [];
    const original = vscode.window.createOutputChannel;
    vscode.window.createOutputChannel = ((name: string) => ({
      name,
      trace: () => {},
      debug: () => {},
      info: (message: string) => {
        if (name === "Variant Worktrees") {
          infos.push(message);
        }
      },
      warn: () => {},
      error: () => {},
      clear: () => {},
      appendLine: () => {},
      show: () => {},
      dispose: () => {},
    })) as typeof vscode.window.createOutputChannel;
    vscode.env.appName = "Cursor";
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    try {
      await activate({
        subscriptions: [],
        globalState: { get: () => undefined, update: async () => {} },
        extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
        extensionUri,
        globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
      } as unknown as vscode.ExtensionContext);
      const line = await exchange(
        layout.socketFile,
        JSON.stringify({ name: "log", args: { level: "info", message: "listed variants", origin: "browser" } }),
      );
      expect(JSON.parse(line)).not.toHaveProperty("error");
      expect(infos).toContain("listed variants");
      expect(infos.join("")).not.toContain("@browser");
      expect(infos.join("")).not.toContain(" [browser]");
    } finally {
      vscode.env.appName = undefined;
      vscode.window.createOutputChannel = original;
      await deactivate();
    }
  });

  it("refuses a log request that has no message and writes no channel line", async () => {
    const written: string[] = [];
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    await bindSockets(() => {
      written.push("called");
    });

    const line = await exchange(layout.socketFile, JSON.stringify({ name: "log", args: {} }));
    const body = JSON.parse(line) as { error?: { message?: string } };

    expect(body.error?.message?.length).toBeGreaterThan(0);
    expect(written).toEqual([]);
  });

  describe("setChatEmoji", () => {
    const request = (args: Record<string, unknown>) => JSON.stringify({ name: "setChatEmoji", args });

    const bound = async (
      yaml?: string,
      onChatEmoji?: (chat: { chatId: string; emoji: string; title: string }) => Promise<void>,
    ) => {
      const layout = singleRepoLayout();
      roots.push(layout.root);
      if (yaml !== undefined) {
        writeFile(join(layout.worktree, "variants.yaml"), yaml);
      }
      useFolders(layout.worktree);
      await bindSockets(undefined, onChatEmoji === undefined ? undefined : { onChatEmoji });
      return layout.socketFile;
    };

    // AIDEV-NOTE: views of earlier activations still call `setContext` in the background; only the renamer command is replaced.
    const executing = (run: (command: string, ...args: unknown[]) => unknown) =>
      spyOn(vscode.commands, "executeCommand").mockImplementation((async (command: string, ...args: unknown[]) =>
        command === "variant.setChatEmoji"
          ? run(command, ...args)
          : undefined) as typeof vscode.commands.executeCommand);

    it("runs the renamer command with the chat and the emoji, and answers the title", async () => {
      const calls: unknown[][] = [];
      const spy = executing((command, ...args) => {
        calls.push([command, ...args]);
        return "🔨 demo";
      });
      try {
        const socketFile = await bound();

        const line = await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }));

        expect(JSON.parse(line)).toEqual({ title: "🔨 demo" });
        expect(calls).toEqual([["variant.setChatEmoji", "c1", "🔨", "cli"]]);
      } finally {
        spy.mockRestore();
      }
    });

    it.each([
      [{ chatId: "c1" }],
      [{ emoji: "🔨" }],
      [{ chatId: 1, emoji: "🔨" }],
      [{ chatId: "c1", emoji: 7 }],
      [{ chatId: "", emoji: "🔨" }],
    ])("answers an error and runs nothing for the arguments %p", async (args) => {
      const calls: unknown[][] = [];
      const spy = executing((...call) => {
        calls.push(call);
        return "x";
      });
      try {
        const socketFile = await bound();

        const body = JSON.parse(await exchange(socketFile, request(args))) as { error?: { message?: string } };

        expect(body.error?.message?.length).toBeGreaterThan(0);
        expect(calls).toEqual([]);
      } finally {
        spy.mockRestore();
      }
    });

    it("answers an error that says chat renaming is off when the renamer returns false", async () => {
      const spy = executing(() => false);
      try {
        const socketFile = await bound();

        const body = JSON.parse(await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }))) as {
          error?: { message?: string };
        };

        expect(body.error?.message).toContain("chat renaming is off");
      } finally {
        spy.mockRestore();
      }
    });

    it("answers an error and renames nothing when variant.phase.titleEmoji is ignore", async () => {
      const calls: unknown[][] = [];
      const spy = executing((...call) => {
        calls.push(call);
        return "🔨 demo";
      });
      try {
        const socketFile = await bound("variant:\n  phase:\n    titleEmoji: ignore\n");

        const body = JSON.parse(await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }))) as {
          error?: { message?: string };
        };

        expect(body.error?.message).toContain("variant.phase.titleEmoji");
        expect(calls).toEqual([]);
      } finally {
        spy.mockRestore();
      }
    });

    it("still renames when variant.phase.titleEmoji is update", async () => {
      const spy = executing(() => "🔨 demo");
      try {
        const socketFile = await bound("variant:\n  phase:\n    titleEmoji: update\n");

        const line = await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }));

        expect(JSON.parse(line)).toEqual({ title: "🔨 demo" });
      } finally {
        spy.mockRestore();
      }
    });

    it("records the chat with the emoji and the new title after the rename", async () => {
      const recorded: unknown[] = [];
      const spy = executing(() => "🔨 demo2");
      try {
        const socketFile = await bound(undefined, async (chat) => {
          recorded.push(chat);
        });

        const line = await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }));

        expect(JSON.parse(line)).toEqual({ title: "🔨 demo2" });
        expect(recorded).toEqual([{ chatId: "c1", emoji: "🔨", title: "🔨 demo2" }]);
      } finally {
        spy.mockRestore();
      }
    });

    it("answers the title when the recording fails", async () => {
      const spy = executing(() => "🔨 demo2");
      try {
        const socketFile = await bound(undefined, async () => {
          throw new Error("state file is read-only");
        });

        const line = await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }));

        expect(JSON.parse(line)).toEqual({ title: "🔨 demo2" });
      } finally {
        spy.mockRestore();
      }
    });

    it("records nothing when the rename fails or titles are ignored", async () => {
      const recorded: unknown[] = [];
      const record = async (chat: unknown) => {
        recorded.push(chat);
      };
      const failing = executing(() => false);
      try {
        const socketFile = await bound(undefined, record);
        await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }));
      } finally {
        failing.mockRestore();
      }
      const ignoring = executing(() => "🔨 demo");
      try {
        const socketFile = await bound("variant:\n  phase:\n    titleEmoji: ignore\n", record);
        await exchange(socketFile, request({ chatId: "c1", emoji: "🔨" }));
      } finally {
        ignoring.mockRestore();
      }

      expect(recorded).toEqual([]);
    });

    it("answers the message of a failing command", async () => {
      const spy = executing(() => {
        throw new Error("chat c9 is not in the session catalog of Cursor");
      });
      try {
        const socketFile = await bound();

        const body = JSON.parse(await exchange(socketFile, request({ chatId: "c9", emoji: "🔨" }))) as {
          error?: { message?: string };
        };

        expect(body.error?.message).toContain("c9");
      } finally {
        spy.mockRestore();
      }
    });
  });

  it("does not know destroy as a lifecycle command any more", async () => {
    const layout = singleRepoLayout();
    roots.push(layout.root);
    useFolders(layout.worktree);
    await activate(context());

    const line = await exchange(layout.socketFile, JSON.stringify({ name: "destroy", args: {} }));
    const body = JSON.parse(line) as { error?: { message?: string } };
    expect(body.error?.message).toBe("unsupported editor request: destroy");
  });

  it("removes the socket it bound when the extension deactivates", async () => {
    const layout = linkedLayout();
    roots.push(layout.root);
    useFolders(layout.main);
    await activate(context());
    expect(existsSync(layout.socketFile)).toBe(true);

    await deactivate();

    expect(existsSync(layout.socketFile)).toBe(false);
  });

  it("deactivates and removes the socket while a client holds a connection open", async () => {
    const layout = linkedLayout();
    roots.push(layout.root);
    useFolders(layout.main);
    await activate(context());
    const client = createConnection(layout.socketFile);
    await new Promise<void>((resolve, reject) => {
      client.once("connect", () => resolve());
      client.once("error", reject);
    });

    const outcome = await Promise.race([
      deactivate().then(() => "deactivated"),
      new Promise<string>((resolve) => setTimeout(() => resolve("blocked"), 1000)),
    ]);

    expect(outcome).toBe("deactivated");
    expect(existsSync(layout.socketFile)).toBe(false);
    client.destroy();
  });

  it("leaves a live foreign socket in place on deactivate", async () => {
    const layout = singleRepoLayout();
    roots.push(layout.root);
    mkdirSync(join(layout.root, ".vscode"), { recursive: true });
    const foreign = createListener(layout.socketFile, () => ({ ok: true }));
    await foreign.start();
    useFolders(layout.worktree);

    try {
      await activate(context());
      await deactivate();
      expect(existsSync(layout.socketFile)).toBe(true);
      const line = await exchange(layout.socketFile, JSON.stringify({ name: "list", args: {} }));
      expect(line).toBe('{"ok":true}');
    } finally {
      await foreign.stop();
    }
  });
});
