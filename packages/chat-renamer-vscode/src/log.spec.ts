import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import * as vscode from "vscode";
import { createExtensionLog, createExtensionLogChannel, DEFAULT_LOG_CHANNEL_NAME } from "./log";
import { vscodeMock } from "./test/vscode-mock";

const context = () =>
  ({
    subscriptions: [] as unknown[],
    extension: { id: "jubr.variant-worktrees" },
  }) as unknown as vscode.ExtensionContext;

type Entry = { level: string; message: string };

describe("createExtensionLog", () => {
  let createOutputChannel: ReturnType<typeof spyOn>;
  let entries: Entry[];

  beforeEach(() => {
    entries = [];
    const at = (level: string) => (message: string) => {
      entries.push({ level, message });
    };
    createOutputChannel = spyOn(vscode.window, "createOutputChannel").mockImplementation((() => ({
      trace: at("trace"),
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      dispose: () => {},
    })) as unknown as typeof vscode.window.createOutputChannel);
    vscodeMock.env.appName = "Cursor";
  });

  afterEach(() => {
    createOutputChannel.mockRestore();
    vscodeMock.env.appName = undefined;
  });

  it("creates the Chat Renamer channel as a log output channel", () => {
    createExtensionLog(context());

    expect(createOutputChannel).toHaveBeenCalledTimes(1);
    expect(createOutputChannel).toHaveBeenCalledWith("Chat Renamer", { log: true });
    expect(DEFAULT_LOG_CHANNEL_NAME).toBe("Chat Renamer");
  });

  it("uses the channel name a host extension passes and creates no other channel", () => {
    createExtensionLog(context(), "Variant Worktrees");

    expect(createOutputChannel.mock.calls).toEqual([["Variant Worktrees", { log: true }]]);
  });

  it("sends each level to the channel's own level method", () => {
    const log = createExtensionLog(context());

    log.trace("t");
    log.debug("d");
    log.info("i");
    log.warn("w");
    log.error("e");
    log.child("title-event").info("decision", { matched: true });

    expect(entries).toEqual([
      { level: "trace", message: "t" },
      { level: "debug", message: "d" },
      { level: "info", message: "i" },
      { level: "warn", message: "w" },
      { level: "error", message: "e" },
      { level: "info", message: "[title-event] decision matched=true" },
    ]);
  });

  it("disposes the channel with the extension", () => {
    const ctx = context();

    createExtensionLog(ctx);

    expect(ctx.subscriptions).toHaveLength(1);
  });

  it("logs nothing and creates no channel outside an editor host", () => {
    vscodeMock.env.appName = undefined;

    const log = createExtensionLog(context());

    expect(() => log.child("x").info("y")).not.toThrow();
    expect(createOutputChannel).not.toHaveBeenCalled();
  });
});

describe("createExtensionLogChannel", () => {
  let createOutputChannel: ReturnType<typeof spyOn>;
  let shown: Array<boolean | undefined>;

  beforeEach(() => {
    shown = [];
    createOutputChannel = spyOn(vscode.window, "createOutputChannel").mockImplementation((() => ({
      trace: () => {},
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
      show: (preserveFocus?: boolean) => {
        shown.push(preserveFocus);
      },
      dispose: () => {},
    })) as unknown as typeof vscode.window.createOutputChannel);
    vscodeMock.env.appName = "Cursor";
  });

  afterEach(() => {
    createOutputChannel.mockRestore();
    vscodeMock.env.appName = undefined;
  });

  it("reveals the one channel it created", () => {
    const channel = createExtensionLogChannel(context(), "Variant Worktrees");

    channel.show();
    channel.show();

    expect(createOutputChannel.mock.calls).toEqual([["Variant Worktrees", { log: true }]]);
    expect(shown).toEqual([true, true]);
  });

  it("does nothing and does not throw outside an editor host", () => {
    vscodeMock.env.appName = undefined;

    const channel = createExtensionLogChannel(context());

    expect(() => channel.show()).not.toThrow();
    expect(() => channel.log.info("x")).not.toThrow();
    expect(createOutputChannel).not.toHaveBeenCalled();
    expect(shown).toEqual([]);
  });
  it("selects its own channel with the editor's output command for it and no other", async () => {
    const getCommands = spyOn(vscode.commands, "getCommands").mockResolvedValue([
      "workbench.action.output.show.jubr.variant-worktrees.Other Channel.workspaceId-1",
      "workbench.action.output.show.someone.else.Variant Worktrees.workspaceId-1",
      "workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1",
      "workbench.action.toggleSidebarVisibility",
    ]);
    const executeCommand = spyOn(vscode.commands, "executeCommand").mockResolvedValue(undefined);
    try {
      await createExtensionLogChannel(context(), "Variant Worktrees").show();

      expect(getCommands).toHaveBeenCalledWith(true);
      expect(executeCommand.mock.calls).toEqual([
        ["workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1"],
      ]);
    } finally {
      getCommands.mockRestore();
      executeCommand.mockRestore();
    }
  });

  it("does not throw and runs no command when listing the commands fails or none matches", async () => {
    const getCommands = spyOn(vscode.commands, "getCommands");
    const executeCommand = spyOn(vscode.commands, "executeCommand").mockResolvedValue(undefined);
    try {
      const channel = createExtensionLogChannel(context(), "Variant Worktrees");

      getCommands.mockRejectedValue(new Error("no commands"));
      await expect(channel.show()).resolves.toBeUndefined();

      getCommands.mockResolvedValue(["workbench.action.toggleSidebarVisibility"]);
      await expect(channel.show()).resolves.toBeUndefined();

      expect(executeCommand).not.toHaveBeenCalled();
      expect(shown).toEqual([true, true]);
    } finally {
      getCommands.mockRestore();
      executeCommand.mockRestore();
    }
  });

  it("does not select a channel whose name only starts with its own", async () => {
    const getCommands = spyOn(vscode.commands, "getCommands").mockResolvedValue([
      "workbench.action.output.show.extension-output-jubr.variant-worktrees-#4-Variant Worktrees - demo",
      "workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees - demo.workspaceId-1",
      "workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1",
    ]);
    const executeCommand = spyOn(vscode.commands, "executeCommand").mockResolvedValue(undefined);
    try {
      await createExtensionLogChannel(context(), "Variant Worktrees").show();

      expect(executeCommand.mock.calls).toEqual([
        ["workbench.action.output.show.jubr.variant-worktrees.Variant Worktrees.workspaceId-1"],
      ]);
    } finally {
      getCommands.mockRestore();
      executeCommand.mockRestore();
    }
  });
});
