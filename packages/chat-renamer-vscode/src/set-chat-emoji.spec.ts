/**
 * Specification: openspec/specs/chat-renamer/chat-emoji/spec.md
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as vscode from "vscode";
import { registerChatRenamer } from "./register";
import { captureLog } from "./test/log";
import { vscodeMock } from "./test/vscode-mock";

type Command = (...args: unknown[]) => Promise<unknown>;
type Disposable = { dispose(): void };

describe("the setChatEmoji command", () => {
  let commands: Record<string, Command>;
  let renamed: Array<{ sessionId: string; title: string }>;
  let warnings: unknown[][];
  let catalog: Array<{ sessionId: string; title?: string }>;
  let created: Array<{ subscriptions: Disposable[] }>;
  let restore: Array<{ mockRestore(): void }>;

  const context = (extensionId: string) => {
    const ctx = {
      subscriptions: [] as Disposable[],
      globalState: { get: <T>(_key: string, fallback?: T) => fallback, update: async () => {} },
      extension: { id: extensionId, packageJSON: { identifier: { value: extensionId }, isBuiltin: false } },
      globalStorageUri: { fsPath: join(tmpdir(), "chat-renamer-test", "globalStorage", extensionId) },
    };
    created.push(ctx);
    return ctx as unknown as vscode.ExtensionContext;
  };

  const configure = (values: Record<string, unknown>) => {
    const spy = spyOn(vscode.workspace, "getConfiguration").mockImplementation((() => ({
      get: (key: string) => values[key],
      inspect: (key: string) => ({ globalValue: values[key] }),
    })) as unknown as typeof vscode.workspace.getConfiguration);
    restore.push(spy);
  };

  const start = async (options: Parameters<typeof registerChatRenamer>[1] = {}) => {
    const captured = captureLog();
    await registerChatRenamer(context("variant.chat-renamer"), {
      log: captured.log,
      homeDir: mkdtempSync(join(tmpdir(), "chat-renamer-home-")),
      ...options,
    }).ready;
    return captured;
  };

  beforeEach(() => {
    created = [];
    restore = [];
    commands = {};
    renamed = [];
    warnings = [];
    catalog = [{ sessionId: "c1", title: "demo" }];
    vscodeMock.env.appName = "Cursor";
    vscodeMock.extensions.getExtension = () => ({
      packageJSON: { identifier: { value: "anysphere.cursor-agent-host" }, isBuiltin: true, enabledApiProposals: [] },
    });
    vscodeMock.extensions.all = [];
    vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = () => ({ dispose: () => {} });
    vscodeMock.cursor.listAgentHostSessionCatalog = async () => catalog;
    vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
      renamed.push({ sessionId, title });
    };
    configure({ renameExistingDays: 0 });
    restore.push(
      spyOn(vscode.commands, "registerCommand").mockImplementation(((id: string, callback: never) => {
        commands[id] = callback;
        return { dispose: () => {} };
      }) as unknown as typeof vscode.commands.registerCommand),
      spyOn(vscode.window, "showWarningMessage").mockImplementation((async (...args: unknown[]) => {
        warnings.push(args);
        return undefined;
      }) as typeof vscode.window.showWarningMessage),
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
    vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = undefined;
    vscodeMock.cursor.listAgentHostSessionCatalog = undefined;
    vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
  });

  it("puts the emoji on the title of the chat and returns the title", async () => {
    await start();

    const title = await commands["chat-renamer.setChatEmoji"]?.("c1", "🧪");

    expect(title).toBe("🧪 demo");
    expect(renamed).toEqual([{ sessionId: "c1", title: "🧪 demo" }]);
  });

  it("replaces the emoji the title has", async () => {
    catalog = [{ sessionId: "c1", title: "▶️ demo" }];
    await start();

    await expect(commands["chat-renamer.setChatEmoji"]?.("c1", "🔨")).resolves.toBe("🔨 demo");

    expect(renamed).toEqual([{ sessionId: "c1", title: "🔨 demo" }]);
  });

  it("is registered under the prefix of the host, too", async () => {
    await start({ commandPrefix: "variant", configSection: "variant" });

    await expect(commands["variant.setChatEmoji"]?.("c1", "🧪")).resolves.toBe("🧪 demo");
  });

  it("returns false with a warning and renames nothing when renaming is off", async () => {
    configure({ renameExistingDays: 0, enable: false });
    await start();

    await expect(commands["chat-renamer.setChatEmoji"]?.("c1", "🧪")).resolves.toBe(false);

    expect(renamed).toEqual([]);
    expect(String(warnings[0]?.[0])).toContain("chat-renamer.enable=false");
  });

  it("logs one trace line with its arguments and its result", async () => {
    const { entries } = await start();

    await commands["chat-renamer.setChatEmoji"]?.("c1", "🧪");

    const lines = entries.filter((entry) => entry.message.startsWith("setChatEmoji"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toEqual({ level: "trace", message: 'setChatEmoji("c1", "🧪") -> "🧪 demo"' });
  });

  it("logs one debug line when the CLI calls it, and the line does not name the caller", async () => {
    const { entries } = await start();

    await commands["chat-renamer.setChatEmoji"]?.("c1", "🧪", "cli");

    const lines = entries.filter((entry) => entry.message.startsWith("setChatEmoji"));
    expect(lines).toEqual([{ level: "debug", message: 'setChatEmoji("c1", "🧪") -> "🧪 demo"' }]);
  });

  it("rejects naming the chat and logs one error line when the chat is not listed", async () => {
    const { entries } = await start();

    await expect(commands["chat-renamer.setChatEmoji"]?.("c9", "🧪")).rejects.toThrow(/c9/);

    const lines = entries.filter((entry) => entry.message.startsWith("setChatEmoji"));
    expect(lines.map((line) => line.level)).toEqual(["error"]);
    expect(renamed).toEqual([]);
  });
});
