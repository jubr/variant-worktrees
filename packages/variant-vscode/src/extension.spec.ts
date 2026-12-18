import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LogLevel, log, platformToken, setLogSink } from "variant-api";
import * as vscode from "vscode";
import { activate, deactivate } from "./extension.ts";
import { mockHost } from "./test/mock-host.ts";
import { setVariantVersionRunner } from "./variant-version.ts";

const registerCommand = spyOn(vscode.commands, "registerCommand");
const getCommands = spyOn(vscode.commands, "getCommands");
const executeCommand = spyOn(vscode.commands, "executeCommand");
const createOutputChannel = spyOn(vscode.window, "createOutputChannel");

const extensionUri = vscode.Uri.file(fileURLToPath(new URL("..", import.meta.url)));
const globalStorageUri = vscode.Uri.file("/tmp/vw-tree-icons");

const extensionContext: vscode.ExtensionContext = {
  subscriptions: [],
  extensionUri,
  globalStorageUri,
} as unknown as vscode.ExtensionContext;

interface StdioConfig {
  name: string;
  server: { command: string; args: string[]; env: Record<string, string> };
}

interface StdioDefinition {
  label: string;
  command: string;
  args: string[];
  env: Record<string, string | number | null>;
  version?: string;
  cwd?: { fsPath: string };
}

interface McpHost {
  cursor: {
    mcp: {
      registerServer?: (config: StdioConfig) => void;
      unregisterServer?: (name: string) => void;
    };
  };
  lm: {
    registerMcpServerDefinitionProvider?: (
      id: string,
      provider: { provideMcpServerDefinitions: () => StdioDefinition[] | Promise<StdioDefinition[]> },
    ) => { dispose: () => void };
  };
}

const host = vscode as unknown as McpHost;

const mcpContext = (extensionPath: string): vscode.ExtensionContext =>
  ({ subscriptions: [], extensionPath, extensionUri, globalStorageUri }) as unknown as vscode.ExtensionContext;

const probeCallback = () => {
  activate(extensionContext);
  const call = registerCommand.mock.calls.find((entry) => entry[0] === "variant.probeCursorCommands");
  if (!call) {
    throw new Error("probe command was not registered");
  }
  return call[1] as () => Promise<void>;
};

const captureProbeChannel = () => {
  const lines: string[] = [];
  let channelName = "";
  let shown = false;
  createOutputChannel.mockImplementation(((name: string) => {
    channelName = name;
    return {
      clear: () => {
        lines.length = 0;
      },
      appendLine: (line: string) => {
        lines.push(line);
      },
      show: () => {
        shown = true;
      },
    };
  }) as never);
  return {
    lines,
    channelName: () => channelName,
    shown: () => shown,
  };
};

describe("extension", () => {
  beforeEach(() => {
    registerCommand.mockClear();
    getCommands.mockClear();
    executeCommand.mockClear();
    createOutputChannel.mockClear();
    extensionContext.subscriptions.length = 0;
    mockHost.workspace.workspaceFolders = undefined;
    host.cursor.mcp.registerServer = undefined;
    host.cursor.mcp.unregisterServer = undefined;
    host.lm.registerMcpServerDefinitionProvider = undefined;
  });

  describe("activation", () => {
    it("registers the rename chat commands", () => {
      activate(extensionContext);

      const ids = registerCommand.mock.calls.map((entry) => entry[0]);
      expect(ids).toContain("variant.renameChat");
      expect(ids).toContain("variant.renameChatFromPrompt");
    });

    it("registers the Cursor command probe", () => {
      activate(extensionContext);

      const ids = registerCommand.mock.calls.map((call) => call[0]);
      expect(ids).toContain("variant.probeCursorCommands");
    });

    it("reports matching command ids in Cursor Command Probe", async () => {
      const channel = captureProbeChannel();
      getCommands.mockImplementation(async () => ["composer.renameChat", "agent.setLabel"]);

      await probeCallback()();

      expect(getCommands).toHaveBeenCalledWith(true);
      expect(channel.channelName()).toEqual("Cursor Command Probe");
      expect(channel.lines).toEqual(["agent.setLabel", "composer.renameChat"]);
      expect(channel.shown()).toBe(true);
      expect(executeCommand).not.toHaveBeenCalled();
    });

    it("replaces the previous probe report", async () => {
      const channel = captureProbeChannel();
      const commandLists = [["composer.renameChat"], ["agent.updateLabel"]];
      let call = 0;
      getCommands.mockImplementation(async () => commandLists[call++] ?? []);

      const run = probeCallback();
      await run();
      await run();

      expect(channel.lines).toEqual(["agent.updateLabel"]);
    });

    it("reports the empty-result line when nothing matches", async () => {
      const channel = captureProbeChannel();
      getCommands.mockImplementation(async () => ["cursor.openChat"]);

      await probeCallback()();

      expect(channel.lines).toEqual(["No rename-like commands found in this build."]);
      expect(executeCommand).not.toHaveBeenCalled();
    });

    it("contributes the probe command, which activates the extension without an explicit event", () => {
      const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
        activationEvents: string[];
        contributes: { commands: { command: string; title: string }[] };
      };
      const command = manifest.contributes.commands.find((entry) => entry.command === "variant.probeCursorCommands");

      // VS Code activates on every contributed command, so no onCommand events are listed.
      expect(manifest.activationEvents.filter((event) => event.startsWith("onCommand:"))).toEqual([]);
      expect(command?.title).toEqual("Variant: Probe Cursor Chat Commands");
    });

    it("logs to a Variant Worktrees log channel, which Show Logs lists", () => {
      const noop = () => {};
      createOutputChannel.mockImplementation((() => ({
        trace: noop,
        debug: noop,
        info: noop,
        warn: noop,
        error: noop,
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      mockHost.env.appName = "Cursor";
      try {
        activate({
          subscriptions: [],
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
      } finally {
        mockHost.env.appName = undefined;
      }

      expect(createOutputChannel.mock.calls).toEqual([["Variant Worktrees", { log: true }]]);
    });

    it("shows the one Variant Worktrees log channel from variant.showLogs, with no folder open", async () => {
      const noop = () => {};
      const shown: Array<boolean | undefined> = [];
      createOutputChannel.mockImplementation((() => ({
        trace: noop,
        debug: noop,
        info: noop,
        warn: noop,
        error: noop,
        show: (preserveFocus?: boolean) => shown.push(preserveFocus),
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      getCommands.mockImplementation(async () => [
        "workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1",
      ]);
      mockHost.env.appName = "Cursor";
      try {
        activate({
          subscriptions: [],
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
      } finally {
        mockHost.env.appName = undefined;
      }
      const show = registerCommand.mock.calls.find((entry) => entry[0] === "variant.showLogs")?.[1] as
        | (() => Promise<void>)
        | undefined;

      await show?.();
      await show?.();

      expect(show).toBeDefined();
      expect(createOutputChannel.mock.calls).toEqual([["Variant Worktrees", { log: true }]]);
      expect(shown).toEqual([true, true]);
      expect(executeCommand.mock.calls).toEqual([
        ["workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1"],
        ["workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1"],
      ]);
    });

    it("hands every chat title event of the renamer to the phase harvest", async () => {
      const directory = mkdtempSync(join("/tmp", "variant-vscode-harvest-"));
      writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");
      const traces: string[] = [];
      const errors: string[] = [];
      const noop = () => {};
      createOutputChannel.mockImplementation((() => ({
        trace: (message: string) => traces.push(message),
        debug: noop,
        info: noop,
        warn: noop,
        error: (message: string) => errors.push(message),
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      const cursor = (
        vscode as unknown as {
          cursor: {
            onDidChangeAgentHostSessionCatalogTitle?: (
              listener: (change: { sessionId: string; title?: string }) => void,
            ) => { dispose(): void };
          };
        }
      ).cursor;
      const listeners: Array<(change: { sessionId: string; title?: string }) => void> = [];
      cursor.onDidChangeAgentHostSessionCatalogTitle = (next) => {
        listeners.push(next);
        return { dispose: () => {} };
      };
      mockHost.workspace.workspaceFolders = [
        { uri: { fsPath: directory }, name: "p", index: 0 },
      ] as unknown as vscode.WorkspaceFolder[];
      mockHost.env.appName = "Cursor";
      const subscriptions: vscode.ExtensionContext["subscriptions"] = [];
      try {
        await activate({
          subscriptions,
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
        // The renamer sets its listeners up asynchronously: the title event one, then the existing chats one.
        for (let waited = 0; waited < 3000 && listeners.length < 2; waited += 20) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        for (const listener of listeners) {
          listener({ sessionId: "c1", title: "🧪 notes" });
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        for (const item of subscriptions) {
          item.dispose();
        }
        await deactivate();
        cursor.onDidChangeAgentHostSessionCatalogTitle = undefined;
        mockHost.env.appName = undefined;
        rmSync(directory, { recursive: true, force: true });
      }

      expect(listeners.length).toBeGreaterThan(0);
      expect(traces.some((line) => line.includes("skip: no title"))).toBe(false);
      expect(errors.filter((line) => line.includes("[harvest] failed"))).toEqual([]);
    }, 20000);

    it("hands the chats of the existing-chats window to the phase harvest at startup", async () => {
      const directory = mkdtempSync(join("/tmp", "variant-vscode-window-"));
      writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");
      const traces: string[] = [];
      const noop = () => {};
      createOutputChannel.mockImplementation((() => ({
        trace: (message: string) => traces.push(message),
        debug: noop,
        info: noop,
        warn: noop,
        error: noop,
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      const cursor = (
        vscode as unknown as {
          cursor: { listAgentHostSessionCatalog?: () => Promise<Array<{ sessionId: string; title?: string }>> };
        }
      ).cursor;
      cursor.listAgentHostSessionCatalog = async () => [{ sessionId: "c1", title: "demo" }, { sessionId: "c2" }];
      mockHost.workspace.workspaceFolders = [
        { uri: { fsPath: directory }, name: "p", index: 0 },
      ] as unknown as vscode.WorkspaceFolder[];
      mockHost.env.appName = "Cursor";
      const subscriptions: vscode.ExtensionContext["subscriptions"] = [];
      try {
        await activate({
          subscriptions,
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
        // The renamer runs the existing chats a moment after the start.
        for (
          let waited = 0;
          waited < 15000 && !traces.some((line) => line.startsWith("[harvest] window") && !line.includes("editor="));
          waited += 50
        ) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      } finally {
        for (const item of subscriptions) {
          item.dispose();
        }
        await deactivate();
        cursor.listAgentHostSessionCatalog = undefined;
        mockHost.env.appName = undefined;
        rmSync(directory, { recursive: true, force: true });
      }

      expect(traces.find((line) => line.startsWith("[harvest] window") && !line.includes("editor="))).toMatch(
        /^\[harvest\] window trigger="startup" days=\d+ notBefore="[^"]+" chats=2$/,
      );
    }, 20000);

    // openspec/specs/variant-vscode/claude-code-harvest/spec.md
    it("hands the Claude Code sessions of the existing-chats window to the phase harvest at startup", async () => {
      const directory = mkdtempSync(join("/tmp", "variant-vscode-claude-"));
      const claudeHome = mkdtempSync(join("/tmp", "variant-vscode-claude-home-"));
      writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");
      const sessionId = "11111111-2222-4333-8444-555555555555";
      const project = join(claudeHome, "projects", directory.replace(/[^A-Za-z0-9]/g, "-"));
      mkdirSync(project, { recursive: true });
      const at = new Date(Date.now() - 86_400_000).toISOString();
      writeFileSync(
        join(project, `${sessionId}.jsonl`),
        [
          { type: "user", message: { role: "user", content: "hello" }, timestamp: at, cwd: directory },
          { type: "custom-title", sessionId, customTitle: "demo" },
        ]
          .map((line) => `${JSON.stringify(line)}\n`)
          .join(""),
      );
      const traces: string[] = [];
      const noop = () => {};
      createOutputChannel.mockImplementation((() => ({
        trace: (message: string) => traces.push(message),
        debug: noop,
        info: noop,
        warn: noop,
        error: noop,
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      vscode.workspace.workspaceFolders = [
        { uri: { fsPath: directory }, name: "p", index: 0 },
      ] as unknown as vscode.WorkspaceFolder[];
      vscode.env.appName = "Visual Studio Code";
      const previousHome = process.env.CLAUDE_CONFIG_DIR;
      process.env.CLAUDE_CONFIG_DIR = claudeHome;
      const subscriptions: vscode.ExtensionContext["subscriptions"] = [];
      const claudeWindow = (line: string) => line.startsWith("[harvest] window") && line.includes("editor=");
      try {
        await activate({
          subscriptions,
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
        for (let waited = 0; waited < 15000 && !traces.some(claudeWindow); waited += 50) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      } finally {
        for (const item of subscriptions) {
          item.dispose();
        }
        await deactivate();
        vscode.env.appName = undefined;
        if (previousHome === undefined) {
          delete process.env.CLAUDE_CONFIG_DIR;
        } else {
          process.env.CLAUDE_CONFIG_DIR = previousHome;
        }
        rmSync(directory, { recursive: true, force: true });
        rmSync(claudeHome, { recursive: true, force: true });
      }

      expect(traces.find(claudeWindow)).toMatch(
        /^\[harvest\] window trigger="startup" editor="claudeCode" days=\d+ notBefore="[^"]+" chats=1$/,
      );
    }, 20000);

    it("lists the long version after the activation line", () => {
      const infos: string[] = [];
      const noop = () => {};
      createOutputChannel.mockImplementation((() => ({
        trace: noop,
        debug: noop,
        info: (message: string) => infos.push(message),
        warn: noop,
        error: noop,
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      mockHost.env.appName = "Cursor";
      try {
        activate({
          subscriptions: [],
          globalState: { get: () => undefined, update: async () => {} },
          extension: {
            id: "jubr.variant-worktrees",
            packageJSON: { version: "0.0.7", identifier: { value: "jubr.variant-worktrees" } },
          },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
      } finally {
        mockHost.env.appName = undefined;
      }

      expect(infos[0]).toBe(`activating variant-worktrees (Cursor ${vscode.version ?? ""})`.trim());
      expect(infos[1]?.startsWith("0.0.7")).toBe(true);
      expect(infos[1]).toContain(" _ ");
      expect(infos[1]).toContain(
        `${platformToken(process.platform, process.arch)}, https://github.com/jubr/variant-worktrees`,
      );
      expect(infos[1]).not.toContain("\u001b");
    });

    it("writes a contact warning to the Variant Worktrees channel and opens no second channel", () => {
      const warnings: string[] = [];
      const noop = () => {};
      createOutputChannel.mockImplementation(((name: string) => ({
        name,
        trace: noop,
        debug: noop,
        info: noop,
        warn: (message: string) => warnings.push(`${name}:${message}`),
        error: noop,
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      mockHost.env.appName = "Cursor";
      const message = "Cannot contact postgres database app at 127.0.0.1:5432";
      try {
        activate({
          subscriptions: [],
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
        log(LogLevel.warn, message);
      } finally {
        mockHost.env.appName = undefined;
        setLogSink(undefined);
      }

      expect(warnings).toEqual([`Variant Worktrees:${message}`]);
      expect(createOutputChannel.mock.calls.map((call) => call[0])).toEqual(["Variant Worktrees"]);
    });

    it("writes a mise command with the slug first", () => {
      const infos: string[] = [];
      const noop = () => {};
      createOutputChannel.mockImplementation((() => ({
        trace: noop,
        debug: noop,
        info: (message: string) => infos.push(message),
        warn: noop,
        error: noop,
        append: noop,
        clear: noop,
        dispose: noop,
      })) as unknown as typeof vscode.window.createOutputChannel);
      mockHost.env.appName = "Cursor";
      try {
        activate({
          subscriptions: [],
          globalState: { get: () => undefined, update: async () => {} },
          extension: { id: "jubr.variant-worktrees", packageJSON: { identifier: { value: "jubr.variant-worktrees" } } },
          extensionUri,
          globalStorageUri: { fsPath: "/tmp/variant-worktrees-test" },
        } as unknown as vscode.ExtensionContext);
        log(LogLevel.info, '+"mise install"', { step: "create", slug: "add-auth" });
        log(LogLevel.info, "create schema app", { step: "provision", slug: "demo" });
      } finally {
        mockHost.env.appName = undefined;
        setLogSink(undefined);
      }

      expect(infos.slice(-2)).toEqual(['<add-auth> [create] +"mise install"', "<demo> [provision] create schema app"]);
    });

    it("activates on startup so the log channel is listed without running a command", () => {
      const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
        activationEvents: string[];
      };

      expect(manifest.activationEvents).toContain("onStartupFinished");
    });

    it("registers the Variants view and its commands for the first workspace folder", () => {
      const createTreeView = spyOn(vscode.window, "createTreeView");
      createTreeView.mockClear();
      mockHost.workspace.workspaceFolders = [{ uri: { fsPath: "/tmp/variant-vscode-no-config" } }];
      try {
        activate(extensionContext);
      } finally {
        mockHost.workspace.workspaceFolders = undefined;
      }

      const ids = registerCommand.mock.calls.map((entry) => entry[0]);
      expect(createTreeView.mock.calls.map((call) => call[0])).toEqual(["variant.variants", "variant.worktrees"]);
      expect(ids.filter((id) => id === "variant.play")).toEqual(["variant.play"]);
      expect(ids).toEqual(expect.arrayContaining(["variant.play", "variant.stop", "variant.implode"]));
    });

    describe("variant command version", () => {
      const settle = async (ready: () => boolean): Promise<void> => {
        for (let attempt = 0; attempt < 100 && !ready(); attempt += 1) {
          await Bun.sleep(10);
        }
      };

      it("warns when Mise provides an older variant command, without delaying the activation", async () => {
        const showWarning = spyOn(vscode.window, "showWarningMessage");
        showWarning.mockClear();
        const commands: string[][] = [];
        let answerVersion: (value: string) => void = () => {};
        setVariantVersionRunner((_binary, args) => {
          commands.push(args);
          return args[0] === "x" ? new Promise<string>((resolve) => (answerVersion = resolve)) : Promise.resolve("[]");
        });
        const binary = join(mkdtempSync(join("/tmp", "variant-vscode-mise-")), "mise");
        writeFileSync(binary, "#!/bin/sh\n", { mode: 0o755 });
        const configuration = spyOn(vscode.workspace, "getConfiguration").mockReturnValue({
          get: (key: string) => (key === "mise.binPath" ? binary : undefined),
        } as unknown as vscode.WorkspaceConfiguration);
        mockHost.workspace.workspaceFolders = [{ uri: { fsPath: "/tmp/variant-vscode-no-config" } }];
        try {
          await activate(extensionContext);
          expect(showWarning.mock.calls.some((call) => String(call[0]).includes("variant cli"))).toBe(false);

          answerVersion("0.0.1 (2026-01-01)\n");
          const versionWarnings = () =>
            showWarning.mock.calls.filter((call) => String(call[0]).includes("variant cli"));
          await settle(() => versionWarnings().length > 0);

          expect(commands[0]).toEqual(["x", "--", "variant", "--version"]);
          expect(versionWarnings()).toHaveLength(1);
          expect(String(versionWarnings()[0]?.[0])).toContain("0.0.1");
          expect(String(versionWarnings()[0]?.[1])).toBe("mise upgrade");
        } finally {
          configuration.mockRestore();
          mockHost.workspace.workspaceFolders = undefined;
          rmSync(join(binary, ".."), { recursive: true, force: true });
        }
      });

      it("does not run the check without a workspace folder", async () => {
        const commands: string[][] = [];
        setVariantVersionRunner(async (_binary, args) => {
          commands.push(args);
          return "0.0.1\n";
        });
        mockHost.workspace.workspaceFolders = undefined;

        await activate(extensionContext);
        await Bun.sleep(20);

        expect(commands).toEqual([]);
      });
    });

    it("registers no Variants view without a workspace folder", () => {
      const createTreeView = spyOn(vscode.window, "createTreeView");
      createTreeView.mockClear();

      activate(extensionContext);

      expect(createTreeView).not.toHaveBeenCalled();
    });

    it("does not register a hello world command", () => {
      activate(extensionContext);

      const ids = registerCommand.mock.calls.map((entry) => entry[0]);
      expect(ids).not.toContain("variant-worktrees.helloworld");
    });
  });
});

/**
 * Specification: openspec/specs/variant-vscode/mcp-registration/spec.md
 */
describe("mcp registration", () => {
  const folders = [{ uri: { fsPath: "/repo" } }, { uri: { fsPath: "/other" } }];
  const scriptArgs = (extensionPath: string, folder: string): string[] => [
    join(extensionPath, "dist", "mcp.mjs"),
    "--cwd",
    folder,
  ];

  beforeEach(() => {
    mockHost.workspace.workspaceFolders = undefined;
    host.cursor.mcp.registerServer = undefined;
    host.cursor.mcp.unregisterServer = undefined;
    host.lm.registerMcpServerDefinitionProvider = undefined;
  });

  it("registers one Cursor server for the first folder and unregisters it once", async () => {
    const registered: StdioConfig[] = [];
    const unregistered: string[] = [];
    let providers = 0;
    host.cursor.mcp.registerServer = (config) => {
      registered.push(config);
    };
    host.cursor.mcp.unregisterServer = (name) => {
      unregistered.push(name);
    };
    host.lm.registerMcpServerDefinitionProvider = () => {
      providers += 1;
      return { dispose: () => {} };
    };
    mockHost.workspace.workspaceFolders = folders;

    await activate(mcpContext("/ext"));
    await deactivate();
    await deactivate();

    expect(registered).toEqual([
      {
        name: "variant",
        server: {
          command: process.execPath,
          args: scriptArgs("/ext", "/repo"),
          env: { ELECTRON_RUN_AS_NODE: "1" },
        },
      },
    ]);
    expect(providers).toBe(0);
    expect(unregistered).toEqual(["variant"]);
  });

  it("registers the VS Code provider when Cursor's API is absent", async () => {
    const extensionPath = mkdtempSync(join("/tmp", "variant-mcp-ext-"));
    writeFileSync(join(extensionPath, "package.json"), JSON.stringify({ version: "9.9.9" }));
    let providerId = "";
    let definitions: StdioDefinition[] = [];
    const seen: Array<{ provide: () => StdioDefinition[] | Promise<StdioDefinition[]> }> = [];
    host.lm.registerMcpServerDefinitionProvider = (id, provider) => {
      providerId = id;
      const disposable = { dispose: () => {}, provide: () => provider.provideMcpServerDefinitions() };
      seen.push(disposable);
      return disposable;
    };
    mockHost.workspace.workspaceFolders = [{ uri: { fsPath: "/repo" } }];
    try {
      await activate(mcpContext(extensionPath));
      definitions = (await seen[0]?.provide()) ?? [];
    } finally {
      rmSync(extensionPath, { recursive: true, force: true });
      mockHost.workspace.workspaceFolders = undefined;
    }

    expect(providerId).toBe("variant");
    expect(definitions).toEqual([
      expect.objectContaining({
        label: "variant",
        command: process.execPath,
        args: scriptArgs(extensionPath, "/repo"),
        env: { ELECTRON_RUN_AS_NODE: "1" },
        version: "9.9.9",
        cwd: expect.objectContaining({ fsPath: "/repo" }),
      }),
    ]);
  });

  it("registers nothing without a workspace folder", async () => {
    let cursorCalls = 0;
    let providerCalls = 0;
    host.cursor.mcp.registerServer = () => {
      cursorCalls += 1;
    };
    host.lm.registerMcpServerDefinitionProvider = () => {
      providerCalls += 1;
      return { dispose: () => {} };
    };

    await activate(extensionContext);

    expect(cursorCalls).toBe(0);
    expect(providerCalls).toBe(0);
  });

  it("activates when the host has neither registration API", async () => {
    mockHost.workspace.workspaceFolders = folders;

    await expect(activate(mcpContext("/ext"))).resolves.toBeUndefined();
  });

  it("registers in a workspace that has no mcp.json and leaves that file absent", async () => {
    const directory = mkdtempSync(join("/tmp", "variant-mcp-ws-"));
    const registered: StdioConfig[] = [];
    host.cursor.mcp.registerServer = (config) => {
      registered.push(config);
    };
    mockHost.workspace.workspaceFolders = [{ uri: { fsPath: directory } }];
    try {
      await activate(mcpContext("/ext"));
      expect(existsSync(join(directory, "mcp.json"))).toBe(false);
      expect(registered).toHaveLength(1);
    } finally {
      rmSync(directory, { recursive: true, force: true });
      mockHost.workspace.workspaceFolders = undefined;
    }
  });

  it("does not import the bundled MCP entry", () => {
    const source = readFileSync(new URL("./extension.ts", import.meta.url), "utf8");
    expect(source).not.toContain("mcp-entry");
  });
});
