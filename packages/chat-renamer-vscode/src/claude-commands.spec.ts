/**
 * Specification: openspec/specs/chat-renamer/claude-code-commands/spec.md
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readClaudeTitle } from "chat-renamer-api";
import * as vscode from "vscode";
import { registerChatRenamer } from "./register";
import { captureLog } from "./test/log";
import { vscodeMock } from "./test/vscode-mock";

type Command = (...args: unknown[]) => Promise<unknown>;
type Disposable = { dispose(): void };

const line = (value: unknown): string => `${JSON.stringify(value)}\n`;

describe("the rename commands for Claude Code sessions", () => {
  let commands: Record<string, Command>;
  let config: string;
  let home: string;
  let values: Record<string, unknown>;
  let warnings: string[];
  let infos: string[];
  let cursorRenames: Array<{ sessionId: string; title: string }>;
  let catalog: Array<{ sessionId: string; title?: string; updatedAt?: number }> | undefined;
  let created: Array<{ subscriptions: Disposable[] }>;
  let restore: Array<{ mockRestore(): void }>;
  let pid = 2000;

  const context = () => {
    const ctx = {
      subscriptions: [] as Disposable[],
      globalState: { get: <T>(_key: string, fallback?: T) => fallback, update: async () => {} },
      extension: { id: "variant.chat-renamer", packageJSON: { identifier: { value: "x" }, isBuiltin: false } },
      globalStorageUri: { fsPath: join(home, "globalStorage") },
    };
    created.push(ctx);
    return ctx as unknown as vscode.ExtensionContext;
  };

  const transcript = (sessionId: string): string => join(config, "projects", "-w", `${sessionId}.jsonl`);
  const session = (
    sessionId: string,
    input: { prompt?: string; title?: string; updatedAt?: number; ageMs?: number } = {},
  ): void => {
    mkdirSync(join(config, "projects", "-w"), { recursive: true });
    mkdirSync(join(config, "sessions"), { recursive: true });
    const at = new Date(Date.now() - (input.ageMs ?? 60_000)).toISOString();
    writeFileSync(
      transcript(sessionId),
      (input.prompt === undefined
        ? ""
        : line({ type: "user", cwd: "/w", timestamp: at, message: { role: "user", content: input.prompt } })) +
        (input.title === undefined ? "" : line({ type: "custom-title", sessionId, customTitle: input.title })),
    );
    writeFileSync(
      join(config, "sessions", `${++pid}.json`),
      JSON.stringify({
        pid,
        sessionId,
        cwd: "/w",
        entrypoint: "claude-vscode",
        status: "idle",
        updatedAt: input.updatedAt ?? 1,
      }),
    );
  };
  const titleOf = (sessionId: string) => readClaudeTitle(transcript(sessionId));

  const start = async (options: Parameters<typeof registerChatRenamer>[1] = {}) => {
    const captured = captureLog();
    await registerChatRenamer(context(), {
      log: captured.log,
      homeDir: home,
      env: { CLAUDE_CONFIG_DIR: config },
      existingChatsDelayMs: 3_600_000,
      claudeWatch: { isRunning: () => true },
      ...options,
    }).ready;
    return captured;
  };

  const configure = (next: Record<string, unknown>) => {
    values = { renameExistingDays: 0, ...next };
  };

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "claude-commands-spec-"));
    config = join(home, ".claude");
    created = [];
    restore = [];
    commands = {};
    warnings = [];
    infos = [];
    cursorRenames = [];
    catalog = undefined;
    configure({});
    vscodeMock.env.appName = "Visual Studio Code";
    vscodeMock.extensions.all = [];
    vscodeMock.workspace.workspaceFolders = [{ uri: { fsPath: "/w" } }];
    restore.push(
      spyOn(vscode.workspace, "getConfiguration").mockImplementation((() => ({
        get: (key: string) => values[key],
        inspect: (key: string) => ({ globalValue: values[key] }),
      })) as unknown as typeof vscode.workspace.getConfiguration),
      spyOn(vscode.commands, "registerCommand").mockImplementation(((id: string, callback: never) => {
        commands[id] = callback;
        return { dispose: () => {} };
      }) as unknown as typeof vscode.commands.registerCommand),
      spyOn(vscode.window, "showWarningMessage").mockImplementation((async (message: string) => {
        warnings.push(message);
        return undefined;
      }) as unknown as typeof vscode.window.showWarningMessage),
      spyOn(vscode.window, "showInformationMessage").mockImplementation((async (message: string) => {
        infos.push(message);
        return undefined;
      }) as unknown as typeof vscode.window.showInformationMessage),
    );
  });

  afterEach(() => {
    for (const ctx of created) {
      for (const disposable of ctx.subscriptions) {
        disposable.dispose();
      }
    }
    for (const spy of restore) {
      spy.mockRestore();
    }
    vscodeMock.env.appName = undefined;
    vscodeMock.workspace.workspaceFolders = undefined;
    vscodeMock.cursor.listAgentHostSessionCatalog = undefined;
    vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    rmSync(home, { recursive: true, force: true });
  });

  const asCursor = () => {
    vscodeMock.env.appName = "Cursor";
    vscodeMock.extensions.getExtension = () => ({
      packageJSON: { identifier: { value: "anysphere.cursor-agent-host" }, isBuiltin: true, enabledApiProposals: [] },
    });
    vscodeMock.cursor.listAgentHostSessionCatalog = async () => catalog ?? [];
    vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
      cursorRenames.push({ sessionId, title });
    };
  };

  describe("setChatEmoji", () => {
    it("marks a session and returns the title", async () => {
      session("s1", { title: "demo" });
      await start();
      await expect(commands["chat-renamer.setChatEmoji"]?.("s1", "🔨")).resolves.toBe("🔨 demo");
      expect(await titleOf("s1")).toBe("🔨 demo");
    });

    it("handles an id without a transcript as a Cursor chat", async () => {
      await start();
      await expect(commands["chat-renamer.setChatEmoji"]?.("c9", "🔨")).rejects.toThrow();
    });

    it("writes nothing while Claude Code Extension is cleared", async () => {
      session("s1", { title: "demo" });
      configure({ "providers.enabled": { "Claude Code Extension": false } });
      await start();
      await expect(commands["chat-renamer.setChatEmoji"]?.("s1", "🔨")).rejects.toThrow();
      expect(await titleOf("s1")).toBe("demo");
    });

    it("returns false and warns when renaming is off", async () => {
      session("s1", { title: "demo" });
      configure({ enable: false });
      await start();
      await expect(commands["chat-renamer.setChatEmoji"]?.("s1", "🔨")).resolves.toBe(false);
      expect(await titleOf("s1")).toBe("demo");
    });

    it("still marks a Cursor chat in Cursor", async () => {
      asCursor();
      catalog = [{ sessionId: "c1", title: "demo" }];
      await start();
      await expect(commands["chat-renamer.setChatEmoji"]?.("c1", "🧪")).resolves.toBe("🧪 demo");
      expect(cursorRenames).toEqual([{ sessionId: "c1", title: "🧪 demo" }]);
    });
  });

  describe("renameChat and renameChatFromPrompt", () => {
    it("renames a session to the explicit title", async () => {
      session("s1", { prompt: "hello" });
      await start();
      await commands["chat-renamer.renameChat"]?.("s1", "abc");
      expect(await titleOf("s1")).toBe("abc");
    });

    it("renames a session from a prompt and numbers it against the registry", async () => {
      session("s1", { prompt: "hello" });
      session("s2", { title: "abc" });
      await start();
      await expect(commands["chat-renamer.renameChatFromPrompt"]?.("s1", "/vw-spec-start abc")).resolves.toBe(true);
      expect(await titleOf("s1")).toBe("abc2");
    });
  });

  describe("renameActiveChat", () => {
    it("renames the newest session of the window in VS Code", async () => {
      session("old", { prompt: "/vw-spec-start first", updatedAt: 1 });
      session("new", { prompt: "/vw-spec-start second", updatedAt: 2 });
      await start();
      await expect(commands["chat-renamer.renameActiveChat"]?.()).resolves.toBe(true);
      expect(await titleOf("new")).toBe("second");
      expect(await titleOf("old")).toBeUndefined();
    });

    it("tells the user when no chat is found", async () => {
      await start();
      await expect(commands["chat-renamer.renameActiveChat"]?.()).resolves.toBe(false);
      expect(warnings.join("\n")).toContain("No chat found");
    });

    it("tells the user the reason when the prompt holds no request", async () => {
      session("s1", { prompt: "fix the build" });
      await start();
      await expect(commands["chat-renamer.renameActiveChat"]?.()).resolves.toBe(false);
      expect(warnings.join("\n")).toContain("no rename request");
      expect(await titleOf("s1")).toBeUndefined();
    });

    it("falls back to a session in Cursor when Cursor lists no chat", async () => {
      asCursor();
      catalog = [];
      session("s1", { prompt: "/vw-spec-start abc" });
      await start();
      await expect(commands["chat-renamer.renameActiveChat"]?.()).resolves.toBe(true);
      expect(await titleOf("s1")).toBe("abc");
    });

    it("prefers the Cursor chat in Cursor", async () => {
      asCursor();
      catalog = [{ sessionId: "c1", title: "AI title", updatedAt: 5 }];
      session("s1", { prompt: "/vw-spec-start abc" });
      await start({ readFirstPrompt: async () => ({ text: "/vw-spec-start cur", submittedAtMs: 1 }) });
      await commands["chat-renamer.renameActiveChat"]?.();
      expect(cursorRenames).toEqual([{ sessionId: "c1", title: "cur" }]);
      expect(await titleOf("s1")).toBeUndefined();
    });

    it("does nothing for a session while Claude Code Extension is cleared", async () => {
      session("s1", { prompt: "/vw-spec-start abc" });
      configure({ "providers.enabled": { "Claude Code Extension": false } });
      await start();
      await expect(commands["chat-renamer.renameActiveChat"]?.()).resolves.toBe(false);
      expect(await titleOf("s1")).toBeUndefined();
    });
  });

  describe("renameExistingChats", () => {
    const day = 86_400_000;

    it("examines the sessions of the window again in VS Code and counts them", async () => {
      session("s1", { prompt: "/vw-spec-start abc", ageMs: 2 * day });
      configure({ renameExistingDays: 7 });
      await start();
      await commands["chat-renamer.renameExistingChats"]?.();
      expect(await titleOf("s1")).toBe("abc");
      expect(infos.join("\n")).toContain("renamed 1");
    });

    it("tells the user when the setting is 0", async () => {
      session("s1", { prompt: "/vw-spec-start abc", ageMs: 2 * day });
      await start();
      await commands["chat-renamer.renameExistingChats"]?.();
      expect(warnings.join("\n")).toContain("renameExistingDays");
      expect(await titleOf("s1")).toBeUndefined();
    });

    it("leaves the sessions alone while Claude Code Extension is cleared", async () => {
      session("s1", { prompt: "/vw-spec-start abc", ageMs: 2 * day });
      configure({ renameExistingDays: 7, "providers.enabled": { "Claude Code Extension": false } });
      await start();
      await commands["chat-renamer.renameExistingChats"]?.();
      expect(await titleOf("s1")).toBeUndefined();
    });
  });
});
