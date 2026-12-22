import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import * as fs from "node:fs";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type AwakeProcess,
  activationPatternSources,
  DEFAULT_ACTIVATION_PATTERNS,
  installChatRenameHook,
} from "chat-renamer-api";
import * as vscode from "vscode";
import { type RegisterChatRenamerOptions, registerChatRenamer as register } from "./register";
import { captureLog, quiet } from "./test/log";
import { vscodeMock } from "./test/vscode-mock";

type Disposable = { dispose(): void };

/** Polls until `done` holds, so a loaded machine slows the test and does not fail it; the expectation after it still fails when `done` never holds. */
const until = async (done: () => boolean, timeoutMs = 3000): Promise<void> => {
  for (let waited = 0; !done() && waited < timeoutMs; waited += 10) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

describe("trigger", () => {
  let listeners: Array<(change: { sessionId: string; title?: string }) => void>;
  let registerUriHandler: ReturnType<typeof spyOn>;
  let created: Array<{ subscriptions: Disposable[] }>;
  let homeDir: string;

  // Always point user-scope hooks at a temporary home so tests never touch the real ~/.cursor.
  const registerChatRenamer = (ctx: vscode.ExtensionContext, options: RegisterChatRenamerOptions) =>
    register(ctx, { homeDir, ...options });

  const memento = () => {
    const data = new Map<string, unknown>();
    return {
      get: <T>(key: string, fallback?: T) => (data.has(key) ? (data.get(key) as T) : fallback),
      update: async (key: string, value: unknown) => {
        data.set(key, value);
      },
    };
  };

  const context = (extensionId: string, globalState = memento()) => {
    const ctx = {
      subscriptions: [] as Disposable[],
      globalState,
      extension: { id: extensionId, packageJSON: { identifier: { value: extensionId }, isBuiltin: false } },
      globalStorageUri: { fsPath: join(tmpdir(), "chat-renamer-test", "globalStorage", extensionId) },
    };
    created.push(ctx);
    return ctx as unknown as vscode.ExtensionContext;
  };

  const configure = (values: Record<string, unknown>) => {
    // Everything configured here counts as set by the user.
    spyOn(vscode.workspace, "getConfiguration").mockImplementation((() => ({
      get: (key: string) => values[key],
      inspect: (key: string) => ({ globalValue: values[key] }),
    })) as unknown as typeof vscode.workspace.getConfiguration);
  };

  const hookScript = (prefix: string) => join(homeDir, ".cursor", "hooks", `${prefix}-chat-rename.sh`);

  beforeEach(() => {
    homeDir = mkdtempSync(join(tmpdir(), "chat-renamer-home-"));
    created = [];
    listeners = [];
    vscodeMock.env.appName = "Cursor";
    vscodeMock.extensions.getExtension = () => ({
      packageJSON: { identifier: { value: "anysphere.cursor-agent-host" }, isBuiltin: true, enabledApiProposals: [] },
    });
    vscodeMock.extensions.all = [];
    vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = (listener) => {
      listeners.push(listener);
      return { dispose: () => {} };
    };
    registerUriHandler = spyOn(vscode.window, "registerUriHandler");
    registerUriHandler.mockClear();
    // Existing-chat renaming has its own listener and runs; the other suites switch it off to count only theirs.
    configure({ renameExistingDays: 0 });
  });

  afterEach(() => {
    // Releases the host-wide ownership claim so tests stay independent.
    for (const ctx of created) {
      for (const disposable of ctx.subscriptions) {
        disposable.dispose();
      }
    }
    vscodeMock.env.appName = undefined;
    vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = undefined;
  });

  describe("one active instance", () => {
    it("lets a single extension listen for title events and handle URIs", async () => {
      await registerChatRenamer(context("variant.chat-renamer"), { log: quiet }).ready;

      expect(listeners).toHaveLength(1);
      expect(registerUriHandler).toHaveBeenCalledTimes(1);
    });

    it("still listens when the agent host extension is not enumerable", async () => {
      vscodeMock.extensions.getExtension = () => undefined;
      const { log, entries } = captureLog();

      await registerChatRenamer(context("variant.chat-renamer"), { log }).ready;

      expect(listeners).toHaveLength(1);
      expect(entries.filter((entry) => entry.level === "error")).toEqual([]);
      expect(
        entries
          .filter((entry) => entry.level === "warn")
          .map((entry) => entry.message)
          .join("\n"),
      ).not.toContain("is not installed");
    });

    it("keeps a second extension idle while the first one is active", async () => {
      await registerChatRenamer(context("variant.variant-vscode"), { log: quiet }).ready;
      await registerChatRenamer(context("variant.chat-renamer"), { log: quiet }).ready;

      expect(listeners).toHaveLength(1);
      expect(registerUriHandler).toHaveBeenCalledTimes(1);
    });

    it("leaves chat-renamer idle when variant-worktrees is installed", async () => {
      vscodeMock.extensions.all = [{ id: "jubr.variant-worktrees" }];
      const captured = captureLog();
      const { log } = captured;

      await registerChatRenamer(context("jubr.chat-renamer"), { log }).ready;

      expect(listeners).toHaveLength(0);
      expect(registerUriHandler).not.toHaveBeenCalled();
      expect(captured.lines.some((line) => line.includes("jubr.variant-worktrees") && line.includes("idle"))).toBe(
        true,
      );

      await registerChatRenamer(context("jubr.variant-worktrees"), { log: quiet }).ready;

      expect(listeners).toHaveLength(1);
    });

    it("registers rename active chat on the idle instance too", async () => {
      const registerCommand = spyOn(vscode.commands, "registerCommand");
      try {
        await registerChatRenamer(context("variant.variant-vscode"), {
          log: quiet,
          commandPrefix: "variant",
        }).ready;
        await registerChatRenamer(context("variant.chat-renamer"), { log: quiet }).ready;

        const ids = registerCommand.mock.calls.map((call) => call[0]);
        expect(ids).toContain("variant.renameActiveChat");
        expect(ids).toContain("chat-renamer.renameActiveChat");
      } finally {
        registerCommand.mockRestore();
      }
    });

    it("tells the log which extension owns renaming", async () => {
      const captured = captureLog();
      const { log } = captured;
      await registerChatRenamer(context("variant.variant-vscode"), { log: quiet }).ready;

      await registerChatRenamer(context("variant.chat-renamer"), { log }).ready;

      expect(captured.lines.some((line) => line.includes("variant.variant-vscode") && line.includes("idle"))).toBe(
        true,
      );
    });

    it("hands renaming to the next extension once the owner is disposed", async () => {
      const first = context("variant.variant-vscode");
      await registerChatRenamer(first, { log: quiet }).ready;
      for (const disposable of (first as unknown as { subscriptions: Disposable[] }).subscriptions) {
        disposable.dispose();
      }
      listeners.length = 0;

      await registerChatRenamer(context("variant.chat-renamer"), { log: quiet }).ready;

      expect(listeners).toHaveLength(1);
    });

    describe("with the hook trigger", () => {
      beforeEach(() => configure({ trigger: "hook", hookScope: "user" }));

      it("installs the hook script for the active extension", async () => {
        await registerChatRenamer(context("variant.variant-vscode"), { commandPrefix: "owner", log: quiet }).ready;

        expect(existsSync(hookScript("owner"))).toBe(true);
      });

      it("does not install a hook for an idle extension", async () => {
        await registerChatRenamer(context("variant.variant-vscode"), { commandPrefix: "owner", log: quiet }).ready;

        await registerChatRenamer(context("variant.chat-renamer"), { commandPrefix: "idle", log: quiet }).ready;

        expect(existsSync(hookScript("idle"))).toBe(false);
      });

      it("removes a hook an idle extension wrote while it was active before", async () => {
        const cursorDir = join(homeDir, ".cursor");
        await installChatRenameHook({
          cursorDir,
          command: hookScript("idle"),
          script: "#!/bin/sh\n",
          scriptName: "idle-chat-rename.sh",
        });
        await registerChatRenamer(context("variant.variant-vscode"), { commandPrefix: "owner", log: quiet }).ready;

        await registerChatRenamer(context("variant.chat-renamer"), { commandPrefix: "idle", log: quiet }).ready;

        expect(existsSync(hookScript("idle"))).toBe(false);
        expect(readFileSync(join(cursorDir, "hooks.json"), "utf8")).not.toContain("idle-chat-rename.sh");
      });
    });
  });

  describe("realtime renaming only", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    let renamed: Array<{ sessionId: string; title: string }>;
    let prompts: Record<string, { text: string; submittedAtMs?: number }>;

    const start = async () => {
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: quiet,
        now: () => STARTED,
        readFirstPrompt: async (sessionId) => prompts[sessionId],
      }).ready;
    };
    const titleEvent = async (sessionId: string) => {
      listeners[0]?.({ sessionId, title: "Some AI title" });
      await new Promise((resolve) => setTimeout(resolve, 5));
    };

    beforeEach(() => {
      renamed = [];
      prompts = {};
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    });

    it("renames a chat whose first prompt was sent after the renamer started", async () => {
      prompts.fresh = { text: "/chat-rename wanted", submittedAtMs: STARTED + 1_000 };
      await start();

      await titleEvent("fresh");

      expect(renamed).toEqual([{ sessionId: "fresh", title: "wanted" }]);
    });

    it("ignores chats that already existed when the editor loaded them", async () => {
      prompts.old = { text: "/chat-rename wanted", submittedAtMs: STARTED - 5_000 };
      await start();

      await titleEvent("old");

      expect(renamed).toEqual([]);
    });

    it("handles each chat on its first title event only", async () => {
      prompts.fresh = { text: "/chat-rename wanted", submittedAtMs: STARTED + 1_000 };
      await start();

      await titleEvent("fresh");
      await titleEvent("fresh");

      expect(renamed).toHaveLength(1);
    });
  });

  describe("title event prompt lines", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    let renamed: Array<{ sessionId: string; title: string }>;
    let configListeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void>;
    /** 12 lines; `/vw-spec-start abc` is on `requestLine`. */
    const prompt = (requestLine: number) =>
      Array.from({ length: 12 }, (_, index) =>
        index + 1 === requestLine ? "/vw-spec-start abc" : `filler ${index + 1}`,
      ).join("\n");

    const start = async (text: string, options: Partial<RegisterChatRenamerOptions> = {}) => {
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: quiet,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text, submittedAtMs: STARTED + 1_000 }),
        ...options,
      }).ready;
    };
    const titleEvent = async (sessionId: string) => {
      // The mock listener list keeps disposed subscriptions, so the live one is the last.
      listeners.at(-1)?.({ sessionId, title: "Some AI title" });
      await new Promise((resolve) => setTimeout(resolve, 5));
    };

    beforeEach(() => {
      renamed = [];
      configListeners = [];
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        configListeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    });

    it("reads 10 lines by default", async () => {
      await start(prompt(10));
      await titleEvent("inside");

      expect(renamed).toEqual([{ sessionId: "inside", title: "abc" }]);
    });

    it("ignores a request on line 11 by default", async () => {
      await start(prompt(11));
      await titleEvent("beyond");

      expect(renamed).toEqual([]);
    });

    it("reads as many lines as variants.yaml asks for", async () => {
      await start(prompt(11), { fileConfig: { titleEventPromptLines: 20 } });
      await titleEvent("wide");

      expect(renamed).toEqual([{ sessionId: "wide", title: "abc" }]);
    });

    it("lets the editor setting win over variants.yaml", async () => {
      configure({ titleEventPromptLines: 1, renameExistingDays: 0 });

      await start(prompt(2), { fileConfig: { titleEventPromptLines: 20 } });
      await titleEvent("narrow");

      expect(renamed).toEqual([]);
    });

    it("applies a changed setting to the next chat without a reload", async () => {
      configure({ titleEventPromptLines: 10, renameExistingDays: 0 });
      await start(prompt(11));
      await titleEvent("before");

      configure({ titleEventPromptLines: 20, renameExistingDays: 0 });
      for (const listener of configListeners) {
        listener({ affectsConfiguration: () => true });
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
      await titleEvent("after");

      expect(renamed).toEqual([{ sessionId: "after", title: "abc" }]);
    });

    it("writes the lines it read to the log at trace level", async () => {
      const captured = captureLog();
      await start(prompt(11), { log: captured.log });
      await titleEvent("traced");

      const trace = captured.entries.filter((entry) => entry.level === "trace");
      expect(trace).toHaveLength(1);
      expect(trace[0]?.message).toContain("[title-event] prompt");
      expect(trace[0]?.message).toContain("lines=10 dropped=2");
    });
  });

  describe("title event decisions and failures", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    let renamed: Array<{ sessionId: string; title: string }>;
    let warnings: string[];
    let captured: ReturnType<typeof captureLog>;

    const start = async (text: string, submittedAtMs = STARTED + 1_000) => {
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: captured.log,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text, submittedAtMs }),
      }).ready;
    };
    const titleEvent = async (sessionId: string) => {
      listeners[0]?.({ sessionId, title: "Some AI title" });
      await new Promise((resolve) => setTimeout(resolve, 5));
    };
    const decisions = () => captured.entries.filter((entry) => entry.message.startsWith("[title-event] decision"));

    beforeEach(() => {
      captured = captureLog();
      renamed = [];
      warnings = [];
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
      spyOn(vscode.window, "showWarningMessage").mockImplementation((async (...args: unknown[]) => {
        warnings.push(String(args[0]));
      }) as typeof vscode.window.showWarningMessage);
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    });

    it("logs one decision with the matched pattern when it renames", async () => {
      await start("/vw-spec-start abc");
      await titleEvent("fresh");

      expect(decisions()).toEqual([
        {
          level: "debug",
          message:
            '[title-event] decision session="fresh" matched=true pattern=2 decision="rename" reason="rename request" title="abc"',
        },
      ]);
    });

    it("logs a prompt without a request as not matched and shows no notification", async () => {
      await start("hello there");
      await titleEvent("fresh");

      expect(decisions()).toEqual([
        {
          level: "info",
          message: '[title-event] decision session="fresh" matched=false decision="ignore" reason="no rename request"',
        },
      ]);
      expect(warnings).toEqual([]);
    });

    it("logs a chat that existed before startup as one trace event and one trace decision", async () => {
      await start("/vw-spec-start abc", STARTED - 5_000);
      await titleEvent("old");

      const lines = captured.entries.filter((entry) => entry.message.includes('session="old"'));
      expect(lines.map((entry) => entry.level)).toEqual(["trace", "trace"]);
      expect(lines[0]?.message).toContain("[title-event] event");
      expect(lines[1]?.message).toContain('reason="before startup"');
      expect(captured.entries.some((entry) => entry.level === "debug" && entry.message.includes('session="old"'))).toBe(
        false,
      );
    });

    it("logs a title event at debug once the prompt time is known, and a later one at debug on arrival", async () => {
      await start("/vw-spec-start abc");
      await titleEvent("fresh");
      listeners[0]?.({ sessionId: "fresh", title: "Renamed by hand" });
      listeners[0]?.({ sessionId: "other" });
      await new Promise((resolve) => setTimeout(resolve, 5));

      const events = captured.entries.filter((entry) => entry.message.startsWith("[title-event] event"));
      expect(events).toEqual([
        { level: "debug", message: '[title-event] event session="fresh" title="Some AI title"' },
        { level: "debug", message: '[title-event] event session="fresh" title="Renamed by hand"' },
        { level: "debug", message: '[title-event] event session="other"' },
      ]);
    });

    it("logs no decision for a later title event of the same chat", async () => {
      await start("/vw-spec-start abc");
      await titleEvent("fresh");
      await titleEvent("fresh");

      expect(decisions()).toHaveLength(1);
    });

    it("reports a failing rename in the log and in a notification with the reason", async () => {
      vscodeMock.cursor.projectAgentHostSessionTitle = async () => {
        throw new Error("gate closed");
      };
      await start("/vw-spec-start abc");
      await titleEvent("fresh");

      expect(decisions()).toEqual([
        {
          level: "error",
          message:
            '[title-event] decision session="fresh" decision="ignore" reason="title event failed" detail="gate closed"',
        },
      ]);
      expect(warnings).toEqual(["Chat rename failed for fresh: gate closed"]);
    });
  });

  describe("unreadable first prompt of a new chat", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    let renamed: Array<{ sessionId: string; title: string }>;
    let warnings: string[];
    let captured: ReturnType<typeof captureLog>;
    let readable: Set<string>;

    const start = async () => {
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: captured.log,
        now: () => STARTED,
        firstPromptRetry: { attempts: 1, delayMs: 0 },
        readFirstPrompt: async (sessionId) =>
          readable.has(sessionId) ? { text: "/vw-spec-start abc", submittedAtMs: STARTED + 1_000 } : undefined,
        probeFirstPromptStore: async (sessionId) => ({
          record: 18,
          listedHeaders: 0,
          headerRows: sessionId === "no-rows" ? 0 : 1,
        }),
      }).ready;
    };
    const titleEvent = async (sessionId: string) => {
      listeners[0]?.({ sessionId, title: "Some AI title" });
      await new Promise((resolve) => setTimeout(resolve, 5));
    };
    const unreadable = () => captured.entries.filter((entry) => entry.message.startsWith("[title-event] unreadable"));

    beforeEach(() => {
      captured = captureLog();
      renamed = [];
      warnings = [];
      readable = new Set();
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
      spyOn(vscode.window, "showWarningMessage").mockImplementation((async (...args: unknown[]) => {
        warnings.push(String(args[0]));
      }) as typeof vscode.window.showWarningMessage);
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    });

    it("traces what the store holds for the first unreadable chat and shows one warning naming it", async () => {
      await start();
      await titleEvent("no-rows");

      expect(unreadable()).toEqual([
        {
          level: "trace",
          message: '[title-event] unreadable session="no-rows" attempt=1 record=18 listedHeaders=0 headerRows=0',
        },
      ]);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain("no-rows");
      expect(warnings[0]).toContain("chat store");
    });

    it("traces a second unreadable chat as attempt 2 without another warning", async () => {
      await start();
      await titleEvent("first");
      await titleEvent("second");

      expect(unreadable().map((entry) => entry.message)).toEqual([
        '[title-event] unreadable session="first" attempt=1 record=18 listedHeaders=0 headerRows=1',
        '[title-event] unreadable session="second" attempt=2 record=18 listedHeaders=0 headerRows=1',
      ]);
      expect(warnings).toHaveLength(1);
    });

    it("traces only the first 5 unreadable chats", async () => {
      await start();
      for (const id of ["c1", "c2", "c3", "c4", "c5", "c6"]) {
        await titleEvent(id);
      }

      expect(unreadable()).toHaveLength(5);
      expect(unreadable().at(-1)?.message).toContain('session="c5" attempt=5');
      expect(captured.entries.filter((entry) => entry.message.includes('decision session="c6"'))).toHaveLength(1);
      expect(warnings).toHaveLength(1);
    });

    it("counts only chats ignored for an unreadable prompt", async () => {
      readable.add("fine");
      await start();
      await titleEvent("fine");

      expect(unreadable()).toEqual([]);
      expect(warnings).toEqual([]);
      expect(renamed).toEqual([{ sessionId: "fine", title: "abc" }]);
    });

    it("renames a readable chat after an unreadable one", async () => {
      readable.add("fine");
      await start();
      await titleEvent("broken");
      await titleEvent("fine");

      expect(renamed).toEqual([{ sessionId: "fine", title: "abc" }]);
      expect(unreadable()).toHaveLength(1);
    });

    it("still warns when the probe itself fails", async () => {
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: captured.log,
        now: () => STARTED,
        firstPromptRetry: { attempts: 1, delayMs: 0 },
        readFirstPrompt: async () => undefined,
        probeFirstPromptStore: async () => {
          throw new Error("probe broke");
        },
      }).ready;
      await titleEvent("broken");

      expect(warnings).toHaveLength(1);
      expect(unreadable()).toHaveLength(1);
      expect(unreadable()[0]?.message).toContain('error="probe broke"');
    });
  });

  describe("the title event callback", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

    it("is called for every title event, also for a chat that was handled before", async () => {
      const seen: Array<{ sessionId: string; title?: string }> = [];
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: quiet,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text: "hello", submittedAtMs: STARTED + 1_000 }),
        onTitleEvent: async (change) => {
          seen.push(change);
        },
      }).ready;

      listeners[0]?.({ sessionId: "c1", title: "demo" });
      listeners[0]?.({ sessionId: "c1", title: "demo2" });
      await settle();

      expect(seen).toEqual([
        { sessionId: "c1", title: "demo" },
        { sessionId: "c1", title: "demo2" },
      ]);
    });

    it("is never called by an idle instance", async () => {
      vscodeMock.extensions.all = [{ id: "jubr.variant-worktrees" }];
      const seen: string[] = [];

      await registerChatRenamer(context("jubr.chat-renamer"), {
        log: quiet,
        onTitleEvent: async (change) => {
          seen.push(change.sessionId);
        },
      }).ready;

      expect(listeners).toHaveLength(0);
      expect(seen).toEqual([]);
    });

    it("logs a rejection once and still decides about the chat", async () => {
      const captured = captureLog();
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: captured.log,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text: "hello", submittedAtMs: STARTED + 1_000 }),
        onTitleEvent: async () => {
          throw new Error("harvest broke");
        },
      }).ready;

      listeners[0]?.({ sessionId: "c1", title: "demo" });
      await settle();

      expect(captured.entries.filter((entry) => entry.level === "error")).toHaveLength(1);
      expect(captured.entries.some((entry) => entry.message.includes("[title-event] decision"))).toBe(true);
    });

    it("logs a callback that throws at once", async () => {
      const captured = captureLog();
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: captured.log,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text: "hello", submittedAtMs: STARTED + 1_000 }),
        onTitleEvent: () => {
          throw new Error("sync break");
        },
      }).ready;

      listeners[0]?.({ sessionId: "c1", title: "demo" });
      await settle();

      expect(captured.entries.filter((entry) => entry.level === "error")).toHaveLength(1);
      expect(captured.entries.some((entry) => entry.message.includes("[title-event] decision"))).toBe(true);
    });
  });

  describe("dragged-in worktree folders", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    let renamed: Array<{ sessionId: string; title: string }>;

    const run = async (prompt: string, options: Partial<RegisterChatRenamerOptions> = {}) => {
      await registerChatRenamer(context("variant.chat-renamer"), {
        log: quiet,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text: prompt, submittedAtMs: STARTED + 1_000 }),
        ...options,
      }).ready;
      listeners[0]?.({ sessionId: "fresh", title: "Some AI title" });
      await new Promise((resolve) => setTimeout(resolve, 5));
    };

    beforeEach(() => {
      renamed = [];
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    });

    it("derives the last path segment when no prefix is configured", async () => {
      await run("/vw-spec-iterate @/Users/me/_v-outer/_v-inner");

      expect(renamed).toEqual([{ sessionId: "fresh", title: "inner" }]);
    });

    it("ignores a prefix the host did not configure", async () => {
      await run("/vw-spec-iterate @/Users/me/vw/_v-my-slug", { fileConfig: { worktreePrefixes: ["_work-"] } });

      expect(renamed).toEqual([]);
    });

    it("honours the worktreePrefixes setting", async () => {
      configure({ worktreePrefixes: ["_work-"] });

      await run("/vw-spec-iterate @/Users/me/vw/_work-my-slug");

      expect(renamed).toEqual([{ sessionId: "fresh", title: "my-slug" }]);
    });

    it("lets the editor setting replace the prefixes a host supplies", async () => {
      configure({ worktreePrefixes: ["_work-"] });

      await run("/vw-spec-iterate @/Users/me/vw/_wt-my-slug", { fileConfig: { worktreePrefixes: ["_wt-"] } });

      expect(renamed).toEqual([]);
    });

    it("uses the prefixes from variants.yaml when the editor sets none", async () => {
      await run("/vw-spec-iterate @/Users/me/vw/_wt-my-slug", { fileConfig: { worktreePrefixes: ["_wt-"] } });

      expect(renamed).toEqual([{ sessionId: "fresh", title: "my-slug" }]);
    });

    it("uses the default path pattern when the editor empties the prefix list", async () => {
      configure({ worktreePrefixes: [] });

      await run("/vw-spec-iterate @/Users/me/vw/_wt-my-slug", { fileConfig: { worktreePrefixes: ["_wt-"] } });

      expect(renamed).toEqual([{ sessionId: "fresh", title: "my-slug" }]);
    });

    it("copies the worktree patterns into the hook script", async () => {
      configure({ trigger: "hook", hookScope: "user", worktreePrefixes: ["_work-"] });
      await registerChatRenamer(context("variant.chat-renamer"), { commandPrefix: "wt", log: quiet }).ready;

      const script = readFileSync(join(homeDir, ".cursor", "hooks", "wt-chat-rename.sh"), "utf8");
      const patterns = activationPatternSources(["_work-"], [...DEFAULT_ACTIVATION_PATTERNS]);
      expect(script).toContain(Buffer.from(JSON.stringify(patterns), "utf8").toString("base64"));
    });
  });

  describe("rename active chat", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    let renamed: Array<{ sessionId: string; title: string }>;
    let commands: Record<string, (...args: unknown[]) => unknown>;
    let warnings: unknown[][];
    let selected: unknown;
    /** First prompts by chat id; any other chat gets the prompt passed to `start`. */
    let prompts: Map<string, string>;
    let executeCommand: { mockRestore(): void };
    let registerCommand: { mockRestore(): void };
    let showWarningMessage: { mockRestore(): void };

    const start = (prompt: string, log = quiet) =>
      registerChatRenamer(context("variant.chat-renamer"), {
        log,
        now: () => STARTED,
        readFirstPrompt: async (sessionId) =>
          prompts.has(sessionId)
            ? { text: prompts.get(sessionId) ?? "", submittedAtMs: STARTED - 60_000 }
            : { text: prompt, submittedAtMs: STARTED - 60_000 },
      }).ready;

    beforeEach(() => {
      prompts = new Map();
      renamed = [];
      commands = {};
      warnings = [];
      selected = ["chat-1"];
      configure({ renameExistingDays: 0 });
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
      registerCommand = spyOn(vscode.commands, "registerCommand").mockImplementation(((id: string, callback: never) => {
        commands[id] = callback;
        return { dispose: () => {} };
      }) as unknown as typeof vscode.commands.registerCommand);
      executeCommand = spyOn(vscode.commands, "executeCommand").mockImplementation((async (command: string) => {
        if (command === "composer.getOrderedSelectedComposerIds") {
          return selected;
        }
        return undefined;
      }) as typeof vscode.commands.executeCommand);
      showWarningMessage = spyOn(vscode.window, "showWarningMessage").mockImplementation((async (
        ...args: unknown[]
      ) => {
        warnings.push(args);
        return undefined;
      }) as typeof vscode.window.showWarningMessage);
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
      vscodeMock.cursor.listAgentHostSessionCatalog = undefined;
      registerCommand.mockRestore();
      executeCommand.mockRestore();
      showWarningMessage.mockRestore();
    });

    it("renames a selected chat from an old pattern prompt when existing chats are off", async () => {
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "chat-1", title: "abc" }]);
    });

    it("tells the user when no chat is selected", async () => {
      selected = undefined;
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([]);
      expect(warnings).toHaveLength(1);
    });

    it("tells the user why when the first prompt holds no rename request", async () => {
      await start("fix the build");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([]);
      expect(warnings).toEqual([["This chat was not renamed: no rename request"]]);
    });

    it("tells the user the parse reason of a malformed request", async () => {
      await start("/chat-rename two words");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([]);
      expect(warnings).toHaveLength(1);
      expect(String(warnings[0]?.[0])).toStartWith("This chat was not renamed: malformed request: ");
      expect(String(warnings[0]?.[0]).length).toBeGreaterThan("This chat was not renamed: malformed request: ".length);
    });

    it("tells the user why when the rename throws, and still fails the command", async () => {
      vscodeMock.cursor.projectAgentHostSessionTitle = async () => {
        throw new Error("gate closed");
      };
      await start("/vw-spec-start abc");

      await expect(commands["chat-renamer.renameActiveChat"]?.()).rejects.toThrow("gate closed");

      expect(warnings).toEqual([["Chat rename failed: gate closed"]]);
    });

    it("is not limited to the title event's prompt lines", async () => {
      const lines = Array.from({ length: 40 }, (_, index) => `filler ${index + 1}`);
      lines[38] = "/vw-spec-start abc";
      await start(lines.join("\n"));

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "chat-1", title: "abc" }]);
    });

    it("renames the selected chat the catalog lists as most recently updated", async () => {
      selected = ["pane-chat", "editor-chat"];
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [
        { sessionId: "pane-chat", title: "AI one", updatedAt: 1000 },
        { sessionId: "editor-chat", title: "AI two", updatedAt: 2000 },
      ];
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "editor-chat", title: "abc" }]);
    });

    it("renames the most recently updated chat when Cursor reports none selected", async () => {
      selected = [];
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [
        { sessionId: "old", title: "AI one", updatedAt: 1000 },
        { sessionId: "recent", title: "AI two", updatedAt: 2000 },
      ];
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "recent", title: "abc" }]);
      expect(warnings).toEqual([]);
    });

    it("renames a selected chat the catalog does not list, taking the first of them", async () => {
      selected = ["first", "second"];
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [{ sessionId: "other", updatedAt: 9000 }];
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "first", title: "abc" }]);
    });

    it("accepts a selected chat given as an object with a composerId", async () => {
      selected = [{ composerId: "chat-1" }];
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "chat-1", title: "abc" }]);
    });

    it("still renames the first selected chat when the catalog cannot be read", async () => {
      selected = ["first", "second"];
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => {
        throw new Error("catalog down");
      };
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([{ sessionId: "first", title: "abc" }]);
      expect(warnings).toEqual([]);
    });

    it("traces how the active chat was found", async () => {
      selected = ["a", "b"];
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [
        { sessionId: "a", title: "AI a", updatedAt: 1000 },
        { sessionId: "b", title: "AI b", updatedAt: 2000 },
        { sessionId: "c", title: "AI c", updatedAt: 3000 },
      ];
      const { log, entries } = captureLog();
      await start("/vw-spec-start abc", log);

      await commands["chat-renamer.renameActiveChat"]?.();

      const active = entries.filter((entry) => entry.message.startsWith("[active-chat] "));
      expect(active.slice(0, 3)).toEqual([
        { level: "trace", message: '[active-chat] selection type="array" count=2 ids=["a","b"]' },
        {
          level: "trace",
          message:
            '[active-chat] catalog count=3 chats=[{"id":"a","title":"AI a","updatedAt":1000},{"id":"b","title":"AI b","updatedAt":2000}]',
        },
        { level: "trace", message: '[active-chat] chosen session="b" rule="newest selected"' },
      ]);
      // The first prompt and the decision follow, as a title event logs them.
      expect(active.slice(3).map((entry) => entry.message.split(" ").slice(0, 3).join(" "))).toEqual([
        '[active-chat] prompt session="b"',
        '[active-chat] decision session="b"',
      ]);
    });

    it("logs why nothing was renamed when no chat can be found", async () => {
      selected = [];
      const { log, entries } = captureLog();
      await start("/vw-spec-start abc", log);

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(entries.filter((entry) => entry.message.startsWith("[active-chat] "))).toEqual([
        { level: "trace", message: '[active-chat] selection type="array" count=0 ids=[]' },
        { level: "trace", message: "[active-chat] catalog count=0 chats=[]" },
        { level: "trace", message: '[active-chat] chosen rule="none"' },
        { level: "warn", message: '[active-chat] not renamed reason="no chat found"' },
      ]);
      expect(warnings).toHaveLength(1);
    });

    it("logs the reason when the first prompt holds no rename request", async () => {
      const { log, entries } = captureLog();
      await start("fix the build", log);

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(entries).toContainEqual({
        level: "warn",
        message: '[active-chat] not renamed reason="no rename request"',
      });
    });

    it("logs the reason and detail of a malformed request", async () => {
      const { log, entries } = captureLog();
      await start("/chat-rename two words", log);

      await commands["chat-renamer.renameActiveChat"]?.();

      const warned = entries.filter((entry) => entry.level === "warn" && entry.message.includes("not renamed"));
      expect(warned).toHaveLength(1);
      expect(warned[0]?.message).toStartWith('[active-chat] not renamed reason="malformed request: ');
    });

    it("logs a warning that names an unreadable catalog and counts it as empty", async () => {
      selected = ["first", "second"];
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => {
        throw new Error("catalog down");
      };
      const { log, entries } = captureLog();
      await start("/vw-spec-start abc", log);

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(entries).toContainEqual({ level: "warn", message: "[active-chat] catalog unreadable: catalog down" });
      expect(entries).toContainEqual({ level: "trace", message: "[active-chat] catalog count=0 chats=[]" });
      expect(entries).toContainEqual({
        level: "trace",
        message: '[active-chat] chosen session="first" rule="first selected"',
      });
    });

    it("writes the selection, catalog and choice at trace level only", async () => {
      const { log, entries } = captureLog();
      await start("/vw-spec-start abc", log);

      await commands["chat-renamer.renameActiveChat"]?.();

      const loud = entries.filter((entry) => entry.level !== "trace" && entry.message.startsWith("[active-chat] "));
      expect(loud.map((entry) => entry.message.split(" ")[1])).toEqual(["decision"]);
    });

    it("does not warn when the current title already shares the base", async () => {
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [{ sessionId: "chat-1", title: "abc" }];
      await start("/vw-spec-start abc");

      await commands["chat-renamer.renameActiveChat"]?.();

      expect(renamed).toEqual([]);
      expect(warnings).toEqual([]);
    });
  });

  describe("existing chats", () => {
    const STARTED = Date.parse("2026-10-12T09:00:00.000Z");
    const DAY = 86_400_000;
    const names = { commandPrefix: "variant", configSection: "variant" };
    const SETTING = "variant.renameExistingDays";

    let renamed: Array<{ sessionId: string; title: string }>;
    let catalog: Array<{ sessionId: string; title?: string }>;
    let prompts: Record<string, { text: string; submittedAtMs?: number }>;
    let commands: Record<string, (...args: unknown[]) => unknown>;
    let configListeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void>;
    let listCalls: number;

    const captured = captureLog();
    const log = captured.log;
    const emit = (change: { sessionId: string; title?: string }) => {
      for (const listener of [...listeners]) {
        listener(change);
      }
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 25));
    const aged = (text: string, ageMs: number) => ({ text, submittedAtMs: STARTED - ageMs });

    const start = async (state = memento(), extensionId = "variant.variant-vscode") => {
      const ctx = context(extensionId, state);
      await registerChatRenamer(ctx, {
        ...names,
        log,
        now: () => STARTED,
        readFirstPrompt: async (sessionId) => prompts[sessionId],
        existingChatsDelayMs: 0,
      }).ready;
      await settle();
      return ctx;
    };

    beforeEach(() => {
      configure({});
      renamed = [];
      catalog = [];
      prompts = {};
      captured.entries.length = 0;
      commands = {};
      configListeners = [];
      listCalls = 0;
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => {
        listCalls += 1;
        return catalog;
      };
      spyOn(vscode.commands, "registerCommand").mockImplementation(((id: string, callback: never) => {
        commands[id] = callback;
        return { dispose: () => {} };
      }) as unknown as typeof vscode.commands.registerCommand);
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        configListeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
      spyOn(vscode.window, "showWarningMessage").mockClear();
      spyOn(vscode.window, "showInformationMessage").mockClear();
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
      vscodeMock.cursor.listAgentHostSessionCatalog = undefined;
    });

    const oldChats = () => {
      catalog = [
        { sessionId: "newest", title: "AI 3" },
        { sessionId: "oldest", title: "AI 1" },
        { sessionId: "middle", title: "AI 2" },
      ];
      prompts = {
        newest: aged("/vw-spec-start abc", 1 * DAY),
        oldest: aged("/vw-spec-start abc", 3 * DAY),
        middle: aged("/vw-spec-start abc", 2 * DAY),
      };
    };

    it("renames existing chats at startup, oldest first, by default", async () => {
      oldChats();

      await start();

      expect(renamed).toEqual([
        { sessionId: "oldest", title: "abc" },
        { sessionId: "middle", title: "abc2" },
        { sessionId: "newest", title: "abc3" },
      ]);
    });

    it("logs existing-chats activity at debug", async () => {
      oldChats();

      await start();

      const activity = captured.entries.filter((entry) => entry.message.startsWith("[existing-chats]"));
      expect(activity.length).toBeGreaterThan(0);
      expect(activity.every((entry) => entry.level === "debug")).toBe(true);
    });

    it("logs the trigger and the exact setting the run obeys", async () => {
      oldChats();

      await start();

      const started = captured.lines.find((line) => line.includes("run started"));
      expect(started?.startsWith("[existing-chats]")).toBe(true);
      expect(started).toContain("startup");
      expect(started).toContain(`${SETTING}=7`);
      expect(
        captured.lines.some((line) => line.startsWith("[existing-chats]") && line.includes("renamed oldest")),
      ).toBe(true);
      expect(captured.lines.some((line) => line.startsWith("[existing-chats]") && line.includes("renamed 3"))).toBe(
        true,
      );
      expect(
        captured.lines.some(
          (line) =>
            line.startsWith("[existing-chats]") && line.includes("existing chats plan") && line.includes('"abc"'),
        ),
      ).toBe(true);
    });

    it("does nothing and says why when renameExistingDays is 0", async () => {
      configure({ renameExistingDays: 0 });
      oldChats();

      await start();
      emit({ sessionId: "oldest", title: "AI" });
      await settle();

      expect(renamed).toEqual([]);
      expect(listCalls).toBe(0);
      expect(captured.lines.some((line) => line.startsWith("[existing-chats]") && line.includes(`${SETTING}=0`))).toBe(
        true,
      );
    });

    it("leaves chats older than the window alone", async () => {
      catalog = [{ sessionId: "stale", title: "AI" }];
      prompts = { stale: aged("/vw-spec-start abc", 8 * DAY) };

      await start();

      expect(renamed).toEqual([]);
    });

    it("renames older chats once the window is wide enough", async () => {
      configure({ renameExistingDays: 30 });
      catalog = [{ sessionId: "stale", title: "AI" }];
      prompts = { stale: aged("/vw-spec-start abc", 8 * DAY) };

      await start();

      expect(renamed).toEqual([{ sessionId: "stale", title: "abc" }]);
    });

    it("does not touch a chat an earlier run examined", async () => {
      oldChats();
      const state = memento();
      const first = await start(state);
      for (const disposable of (first as unknown as { subscriptions: Disposable[] }).subscriptions) {
        disposable.dispose();
      }
      renamed.length = 0;

      await start(state, "variant.chat-renamer");

      expect(renamed).toEqual([]);
    });

    it("does not start an existing-chats run from one title event", async () => {
      await start();
      expect(renamed).toEqual([]);
      catalog = [{ sessionId: "late", title: "AI" }];
      prompts = { late: aged("/vw-spec-start abc", DAY) };

      emit({ sessionId: "late", title: "AI" });
      await settle();

      expect(renamed).toEqual([]);
      expect(captured.lines.some((line) => line.includes("title events settled"))).toBe(false);
    });

    it("lets only the active instance run", async () => {
      oldChats();
      await start(memento(), "variant.variant-vscode");
      await start(memento(), "variant.chat-renamer");

      expect(listCalls).toBe(1);
    });

    describe("the existing-chats callback", () => {
      type Window = { notBeforeMs: number; startedAtMs: number; days: number; trigger: string };
      let calls: Array<{ chats: Array<{ sessionId: string; title?: string }>; window: Window }>;

      const startWith = async (onExistingChats: (chats: never, window: never) => Promise<void> | void) => {
        const ctx = context("variant.variant-vscode");
        await registerChatRenamer(ctx, {
          ...names,
          log,
          now: () => STARTED,
          readFirstPrompt: async (sessionId) => prompts[sessionId],
          existingChatsDelayMs: 0,
          onExistingChats: onExistingChats as never,
        }).ready;
        await settle();
      };
      const record = (chats: never, window: never) => {
        calls.push({ chats, window } as never);
      };

      beforeEach(() => {
        calls = [];
      });

      it("gets the listed chats and the window at startup", async () => {
        configure({ renameExistingDays: 3 });
        catalog = [
          { sessionId: "a", title: "one" },
          { sessionId: "b", title: "two" },
        ];

        await startWith(record);

        expect(calls).toEqual([
          {
            chats: [
              { sessionId: "a", title: "one" },
              { sessionId: "b", title: "two" },
            ],
            window: { notBeforeMs: STARTED - 3 * DAY, startedAtMs: STARTED, days: 3, trigger: "startup" },
          },
        ]);
      });

      it("gets the chats titled as the run left them", async () => {
        configure({ renameExistingDays: 30 });
        catalog = [{ sessionId: "c1", title: "AI 1" }];
        prompts = { c1: aged("/vw-spec-start abc", DAY) };
        vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
          renamed.push({ sessionId, title });
          catalog = catalog.map((chat) => (chat.sessionId === sessionId ? { ...chat, title } : chat));
        };

        await startWith(record);

        expect(renamed).toEqual([{ sessionId: "c1", title: "abc" }]);
        expect(calls[0]?.chats).toEqual([{ sessionId: "c1", title: "abc" }]);
      });

      it("is called again with the new window when the setting changes", async () => {
        configure({ renameExistingDays: 3 });
        await startWith(record);

        configure({ renameExistingDays: 7 });
        for (const listener of configListeners) {
          listener({ affectsConfiguration: (section) => section === names.configSection });
        }
        await until(() => calls.length >= 2);

        expect(calls.map((call) => [call.window.days, call.window.trigger])).toEqual([
          [3, "startup"],
          [7, "setting changed"],
        ]);
        expect(calls[1]?.window.notBeforeMs).toBe(STARTED - 7 * DAY);
      });

      it("is not called when the setting is 0", async () => {
        configure({ renameExistingDays: 0 });

        await startWith(record);

        expect(calls).toEqual([]);
      });

      it("logs a failing callback once and keeps the outcome of the run", async () => {
        configure({ renameExistingDays: 30 });
        catalog = [{ sessionId: "c1", title: "AI 1" }];
        prompts = { c1: aged("/vw-spec-start abc", DAY) };

        await startWith(() => {
          throw new Error("harvest broke");
        });

        expect(renamed).toEqual([{ sessionId: "c1", title: "abc" }]);
        expect(captured.entries.filter((entry) => entry.level === "error")).toHaveLength(1);
      });
    });

    it("reconfigures without a reload when the setting changes", async () => {
      configure({ renameExistingDays: 0 });
      oldChats();
      await start();
      expect(renamed).toEqual([]);

      configure({ renameExistingDays: 7 });
      for (const listener of configListeners) {
        listener({ affectsConfiguration: (section) => section === names.configSection });
      }
      await until(() => renamed.length >= 3);

      expect(renamed).toHaveLength(3);
      expect(captured.lines.some((line) => line.includes("run started") && line.includes("setting changed"))).toBe(
        true,
      );
    });

    it("re-examines recorded chats when the command runs", async () => {
      oldChats();
      await start();
      renamed.length = 0;

      await commands["variant.renameExistingChats"]?.();

      expect(renamed).toHaveLength(3);
      expect(captured.lines.some((line) => line.includes("run started") && line.includes("command"))).toBe(true);
    });

    it("tells the user which setting switched the command off", async () => {
      configure({ renameExistingDays: 0 });
      oldChats();
      await start();

      await commands["variant.renameExistingChats"]?.();

      expect(renamed).toEqual([]);
      const warning = (vscode.window.showWarningMessage as unknown as { mock: { calls: unknown[][] } }).mock.calls.at(
        -1,
      );
      expect(String(warning?.[0])).toContain(`${SETTING}`);
    });

    describe("values from variants.yaml", () => {
      const startWith = async (fileConfig: Record<string, unknown>) => {
        await registerChatRenamer(context("variant.variant-vscode"), {
          ...names,
          log,
          now: () => STARTED,
          readFirstPrompt: async (sessionId) => prompts[sessionId],
          existingChatsDelayMs: 0,
          fileConfig,
        }).ready;
        await settle();
      };

      beforeEach(() => {
        configure({});
        catalog = [{ sessionId: "stale", title: "AI" }];
        prompts = { stale: aged("/vw-spec-start abc", 8 * DAY) };
      });

      it("widens the window when variants.yaml asks for more days", async () => {
        await startWith({ renameExistingDays: 30 });

        expect(renamed).toEqual([{ sessionId: "stale", title: "abc" }]);
        expect(captured.lines.some((line) => line.includes("run started") && line.includes(`${SETTING}=30`))).toBe(
          true,
        );
      });

      it("switches existing chats off when variants.yaml says 0", async () => {
        await startWith({ renameExistingDays: 0 });

        expect(renamed).toEqual([]);
        expect(
          captured.lines.some((line) => line.startsWith("[existing-chats]") && line.includes(`${SETTING}=0`)),
        ).toBe(true);
      });

      it("lets the editor setting win over variants.yaml", async () => {
        configure({ renameExistingDays: 0 });

        await startWith({ renameExistingDays: 30 });

        expect(renamed).toEqual([]);
      });
    });
  });

  describe("variant.enable", () => {
    const STARTED = Date.parse("2026-10-12T08:30:00.000Z");
    const names = { commandPrefix: "variant", configSection: "variant" };
    let renamed: Array<{ sessionId: string; title: string }>;

    beforeEach(() => {
      renamed = [];
      configure({ enable: false, renameExistingDays: 0 });
      vscodeMock.cursor.projectAgentHostSessionTitle = async (sessionId, title) => {
        renamed.push({ sessionId, title });
      };
    });

    afterEach(() => {
      vscodeMock.cursor.projectAgentHostSessionTitle = undefined;
    });

    it("does not rename on a title event when enable is false", async () => {
      await registerChatRenamer(context("jubr.variant-worktrees"), {
        ...names,
        log: quiet,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text: "/vw-spec-start abc", submittedAtMs: STARTED + 1_000 }),
      }).ready;

      listeners[0]?.({ sessionId: "fresh", title: "Some AI title" });
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(listeners).toHaveLength(0);
      expect(renamed).toEqual([]);
    });

    it("does not rename existing chats when enable is false", async () => {
      configure({ enable: false });
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [{ sessionId: "old", title: "AI" }];
      await registerChatRenamer(context("jubr.variant-worktrees"), {
        ...names,
        log: quiet,
        now: () => STARTED,
        existingChatsDelayMs: 0,
        readFirstPrompt: async () => ({ text: "/vw-spec-start abc", submittedAtMs: STARTED - 86_400_000 }),
      }).ready;
      await new Promise((resolve) => setTimeout(resolve, 25));

      expect(renamed).toEqual([]);
    });

    it("does not install a hook when enable is false", async () => {
      configure({ enable: false, trigger: "hook", hookScope: "user" });

      await registerChatRenamer(context("jubr.variant-worktrees"), { ...names, log: quiet }).ready;

      expect(existsSync(hookScript("variant"))).toBe(false);
    });

    it("removes a hook it installed once enable becomes false", async () => {
      const listeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void> = [];
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        listeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
      configure({ trigger: "hook", hookScope: "user", renameExistingDays: 0 });
      await registerChatRenamer(context("jubr.variant-worktrees"), { ...names, log: quiet }).ready;
      expect(existsSync(hookScript("variant"))).toBe(true);

      configure({ enable: false, trigger: "hook", hookScope: "user", renameExistingDays: 0 });
      for (const listener of listeners) {
        listener({ affectsConfiguration: (section) => section === "variant" });
      }
      await new Promise((resolve) => setTimeout(resolve, 25));

      expect(existsSync(hookScript("variant"))).toBe(false);
    });

    it("installs no hook and listens to no title event while the Cursor provider is cleared, and removes a hook once it is", async () => {
      const listeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void> = [];
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        listeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
      configure({ trigger: "hook", hookScope: "user", renameExistingDays: 0 });
      await registerChatRenamer(context("jubr.variant-worktrees"), { ...names, log: quiet }).ready;
      expect(existsSync(hookScript("variant"))).toBe(true);

      const off = {
        trigger: "hook",
        hookScope: "user",
        renameExistingDays: 0,
        "providers.enabled": { "Cursor/Grok Build IDE": false },
      };
      configure(off);
      for (const listener of listeners) {
        listener({ affectsConfiguration: (section) => section === "variant" });
      }
      for (let waited = 0; existsSync(hookScript("variant")) && waited < 2000; waited += 25) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      expect(existsSync(hookScript("variant"))).toBe(false);
    });

    it("tells the user and does not rename the active chat when enable is false", async () => {
      const commands: Record<string, (...args: unknown[]) => unknown> = {};
      const warnings: unknown[][] = [];
      spyOn(vscode.commands, "registerCommand").mockImplementation(((id: string, callback: never) => {
        commands[id] = callback;
        return { dispose: () => {} };
      }) as unknown as typeof vscode.commands.registerCommand);
      spyOn(vscode.commands, "executeCommand").mockImplementation((async () => [
        "chat-1",
      ]) as typeof vscode.commands.executeCommand);
      spyOn(vscode.window, "showWarningMessage").mockImplementation((async (...args: unknown[]) => {
        warnings.push(args);
        return undefined;
      }) as typeof vscode.window.showWarningMessage);
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [{ sessionId: "chat-1", title: "New Chat" }];

      await registerChatRenamer(context("jubr.variant-worktrees"), {
        ...names,
        log: quiet,
        now: () => STARTED,
        readFirstPrompt: async () => ({ text: "/vw-spec-start abc", submittedAtMs: STARTED - 60_000 }),
      }).ready;
      await commands["variant.renameActiveChat"]?.();

      expect(renamed).toEqual([]);
      expect(String(warnings.at(-1)?.[0])).toContain("variant.enable");
      expect(String(warnings.at(-1)?.[0])).toContain("false");
    });

    it("starts renaming without a reload when enable changes from false to true", async () => {
      const configListeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void> = [];
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        configListeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
      configure({ enable: false });
      vscodeMock.cursor.listAgentHostSessionCatalog = async () => [{ sessionId: "old", title: "AI" }];
      await registerChatRenamer(context("jubr.variant-worktrees"), {
        ...names,
        log: quiet,
        now: () => STARTED,
        existingChatsDelayMs: 0,
        readFirstPrompt: async () => ({ text: "/vw-spec-start abc", submittedAtMs: STARTED - 86_400_000 }),
      }).ready;
      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(renamed).toEqual([]);

      configure({ renameExistingDays: 7 });
      for (const listener of configListeners) {
        listener({ affectsConfiguration: (section) => section === "variant" });
      }
      await until(() => renamed.length >= 1);

      expect(renamed).toEqual([{ sessionId: "old", title: "abc" }]);
    });
  });

  // openspec/specs/chat-renamer/awake/spec.md
  describe("awake", () => {
    type Child = { args: readonly string[]; killed: NodeJS.Signals[] };

    const fakeSpawn = (children: Child[]) => {
      const awakeSpawn = (args: readonly string[]): AwakeProcess => {
        const child: Child = { args, killed: [] };
        children.push(child);
        return {
          pid: 4242 + children.length,
          kill: (signal: NodeJS.Signals = "SIGTERM") => {
            child.killed.push(signal);
            return true;
          },
          once: () => {},
        };
      };
      return awakeSpawn;
    };

    it("holds the machine awake while a session generates even when enable is false", async () => {
      const children: Child[] = [];
      configure({ enable: false, renameExistingDays: 0 });

      await registerChatRenamer(context("jubr.variant-worktrees"), {
        commandPrefix: "variant",
        configSection: "variant",
        log: quiet,
        readAwakeActivity: async () => true,
        awakeSpawn: fakeSpawn(children),
        caffeinateAvailable: () => true,
        parentPid: 5151,
      }).ready;

      expect(children.map((child) => child.args)).toEqual([["/usr/bin/caffeinate", "-disu", "-w", "5151"]]);
    });

    it("stops caffeinate without a reload when awake.when becomes never", async () => {
      const children: Child[] = [];
      const configListeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void> = [];
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        configListeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
      const values: Record<string, unknown> = { renameExistingDays: 0, "awake.when": "chatsActive" };
      configure(values);

      await registerChatRenamer(context("jubr.variant-worktrees"), {
        commandPrefix: "variant",
        configSection: "variant",
        log: quiet,
        readAwakeActivity: async () => true,
        awakeSpawn: fakeSpawn(children),
        caffeinateAvailable: () => true,
      }).ready;
      expect(children).toHaveLength(1);

      values["awake.when"] = "never";
      configure(values);
      for (const listener of configListeners) {
        listener({ affectsConfiguration: (section) => section === "variant" });
      }
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(children[0]?.killed).toContain("SIGTERM");
      expect(children).toHaveLength(1);
    });

    it("does not start caffeinate from an idle instance", async () => {
      const children: Child[] = [];
      await registerChatRenamer(context("jubr.variant-worktrees"), { log: quiet }).ready;

      await registerChatRenamer(context("jubr.chat-renamer"), {
        log: quiet,
        readAwakeActivity: async () => true,
        awakeSpawn: fakeSpawn(children),
        caffeinateAvailable: () => {
          throw new Error("idle instance probed caffeinate");
        },
      }).ready;

      expect(children).toEqual([]);
    });

    it("stops caffeinate when the owner is disposed", async () => {
      const children: Child[] = [];
      const ctx = context("jubr.variant-worktrees");
      await registerChatRenamer(ctx, {
        log: quiet,
        readAwakeActivity: async () => true,
        awakeSpawn: fakeSpawn(children),
        caffeinateAvailable: () => true,
      }).ready;
      expect(children).toHaveLength(1);

      for (const disposable of ctx.subscriptions) {
        disposable.dispose();
      }

      expect(children[0]?.killed).toContain("SIGTERM");
    });

    it("follows this window's turns and polls the focused composers every 5 seconds", async () => {
      const children: Child[] = [];
      const commands: string[] = [];
      const walks: string[] = [];
      const delays: number[] = [];
      let starts = 0;
      let disposed = 0;
      let emitStart: (event: { sessionId: string; turnId: string }) => void = () => {};
      let emitEnd: (event: { sessionId: string; turnId: string }) => void = () => {};
      const previousGetExtension = vscodeMock.extensions.getExtension;
      vscodeMock.extensions.getExtension = (id) =>
        id === "anysphere.cursor-retrieval"
          ? {
              packageJSON: {
                identifier: { value: id, _lower: id },
                isBuiltin: true,
                enabledApiProposals: ["cursorAgentHost"],
              },
            }
          : previousGetExtension(id);
      vscodeMock.workspace.workspaceFolders = [{ uri: { fsPath: "/tmp/awake-focused-workspace" } }];
      vscodeMock.cursor.createAgentHostTurnWatcher = () => {
        starts += 1;
        return {
          onDidStartTurn: (listener) => {
            emitStart = listener;
            return { dispose: () => {} };
          },
          onDidEndTurn: (listener) => {
            emitEnd = listener;
            return { dispose: () => {} };
          },
          dispose: () => {
            disposed += 1;
          },
        };
      };
      const execute = spyOn(vscode.commands, "executeCommand");
      execute.mockImplementation((async (command: string) => {
        commands.push(command);
        return [];
      }) as typeof vscode.commands.executeCommand);
      const originalReadDir = fs.readdirSync;
      const readDir = spyOn(fs, "readdirSync");
      readDir.mockImplementation(((...args: Parameters<typeof fs.readdirSync>) => {
        walks.push(String(args[0]));
        return originalReadDir(...args);
      }) as typeof fs.readdirSync);
      const originalTimeout = globalThis.setTimeout;
      const timeout = spyOn(globalThis, "setTimeout");
      timeout.mockImplementation(((handler: Parameters<typeof setTimeout>[0], ms?: number, ...args: unknown[]) => {
        delays.push(ms ?? 0);
        return originalTimeout(handler, ms, ...(args as []));
      }) as typeof setTimeout);
      const configListeners: Array<(event: { affectsConfiguration: (section: string) => boolean }) => void> = [];
      spyOn(vscode.workspace, "onDidChangeConfiguration").mockImplementation(((listener: never) => {
        configListeners.push(listener);
        return { dispose: () => {} };
      }) as unknown as typeof vscode.workspace.onDidChangeConfiguration);
      configure({ renameExistingDays: 0, "awake.when": "chatsActive" });
      const ctx = context("jubr.variant-worktrees");

      try {
        await registerChatRenamer(ctx, {
          commandPrefix: "variant",
          configSection: "variant",
          log: quiet,
          awakeSpawn: fakeSpawn(children),
          caffeinateAvailable: () => true,
          parentPid: 5151,
          now: () => 1_000_000,
        }).ready;

        expect(starts).toBe(1);
        expect(delays).toContain(5000);
        // The only 1-second timer is the startup probe window. The poll is not one second.
        expect(delays.filter((delay) => delay === 1000)).toHaveLength(1);
        expect(commands).not.toContain("composer.getOrderedSelectedComposerIds");
        expect(walks.some((path) => path.includes("agent-transcripts"))).toBe(false);

        emitStart({ sessionId: "sess-1", turnId: "turn-1" });
        expect(children.map((child) => child.args)).toEqual([["/usr/bin/caffeinate", "-disu", "-w", "5151"]]);

        emitEnd({ sessionId: "sess-1", turnId: "turn-1" });
        expect(delays).toContain(180_000);

        configure({ renameExistingDays: 0, "awake.when": "never" });
        for (const listener of configListeners) {
          listener({ affectsConfiguration: () => true });
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(disposed).toBeGreaterThan(0);

        for (const disposable of ctx.subscriptions) {
          disposable.dispose();
        }
        expect(children[0]?.killed).toContain("SIGTERM");
      } finally {
        timeout.mockRestore();
        readDir.mockRestore();
        execute.mockRestore();
        vscodeMock.extensions.getExtension = previousGetExtension;
        vscodeMock.workspace.workspaceFolders = undefined;
        vscodeMock.cursor.createAgentHostTurnWatcher = undefined;
      }
    });

    it("applies a checked high-volume category on the next turn event", async () => {
      const captured = captureLog();
      const values: Record<string, unknown> = { renameExistingDays: 0, "awake.when": "chatsActive" };
      configure(values);
      let emitStart: (event: { sessionId: string; turnId: string }) => void = () => {};
      let emitEnd: (event: { sessionId: string; turnId: string }) => void = () => {};
      vscodeMock.cursor.createAgentHostTurnWatcher = () => ({
        onDidStartTurn: (listener) => {
          emitStart = listener;
          return { dispose: () => {} };
        },
        onDidEndTurn: (listener) => {
          emitEnd = listener;
          return { dispose: () => {} };
        },
        dispose: () => {},
      });
      const children: Child[] = [];
      const ctx = context("jubr.variant-worktrees");

      try {
        await registerChatRenamer(ctx, {
          commandPrefix: "variant",
          configSection: "variant",
          log: captured.log,
          awakeSpawn: fakeSpawn(children),
          caffeinateAvailable: () => true,
          parentPid: 5151,
        }).ready;

        emitStart({ sessionId: "sess-1", turnId: "turn-1" });
        expect(captured.entries.some((entry) => entry.message.includes("sess-1"))).toBe(false);

        values["log.highVolumeCategories"] = ["awake.agentHostEvents"];
        emitEnd({ sessionId: "sess-1", turnId: "turn-1" });

        expect(
          captured.entries.some(
            (entry) =>
              entry.level === "trace" &&
              entry.message.includes("sess-1") &&
              entry.message.includes("turn-1") &&
              entry.message.includes("end"),
          ),
        ).toBe(true);
      } finally {
        vscodeMock.cursor.createAgentHostTurnWatcher = undefined;
        for (const disposable of ctx.subscriptions) {
          disposable.dispose();
        }
      }
    });

    it("traces a poll that turns active with the composer id, once", async () => {
      const captured = captureLog();
      const children: Child[] = [];
      const ctx = context("jubr.variant-worktrees");
      configure({ renameExistingDays: 0, "awake.when": "chatsActive" });

      await registerChatRenamer(ctx, {
        commandPrefix: "variant",
        configSection: "variant",
        log: captured.log,
        readAwakeActivity: async () => ["abc-1"],
        awakeSpawn: fakeSpawn(children),
        caffeinateAvailable: () => true,
        parentPid: 5151,
      }).ready;

      const lines = captured.entries.filter((entry) => entry.message.startsWith("[awake] activity"));
      expect(lines).toHaveLength(1);
      expect(lines[0]?.level).toBe("trace");
      expect(lines[0]?.message).toContain("abc-1");
      expect(lines[0]?.message).toContain("poll");
      expect(children).toHaveLength(1);

      for (const disposable of ctx.subscriptions) {
        disposable.dispose();
      }
    });

    it("starts the idle delay after the last turn ends when the focused row is stale", async () => {
      const root = mkdtempSync(join(tmpdir(), "awake-stale-"));
      const staleRunAt = Date.now() - 24 * 60 * 60 * 1000;
      const globalStorage = join(root, "User", "globalStorage");
      const workspaceStorage = join(root, "User", "workspaceStorage", "ws-1");
      fs.mkdirSync(globalStorage, { recursive: true });
      fs.mkdirSync(workspaceStorage, { recursive: true });
      const globalDb = new Database(join(globalStorage, "state.vscdb"));
      globalDb.run("create table cursorDiskKV (key text primary key, value text)");
      globalDb.run("insert into cursorDiskKV (key, value) values (?, ?)", [
        "composerData:stale-chat",
        JSON.stringify({ status: "aborted", unfinishedRunAt: staleRunAt, chatGenerationUUID: "old-run" }),
      ]);
      globalDb.run("insert into cursorDiskKV (key, value) values (?, ?)", [
        "composerData:done-chat",
        JSON.stringify({ status: "completed", chatGenerationUUID: "old-run", generatingBubbleIds: [] }),
      ]);
      globalDb.close();
      const workspaceDb = new Database(join(workspaceStorage, "state.vscdb"));
      workspaceDb.run("create table ItemTable (key text primary key, value text)");
      workspaceDb.run("insert into ItemTable (key, value) values (?, ?)", [
        "composer.composerData",
        JSON.stringify({ lastFocusedComposerIds: ["stale-chat", "done-chat"] }),
      ]);
      workspaceDb.close();

      const children: Child[] = [];
      const delays: number[] = [];
      const graceRuns: Array<() => void> = [];
      let emitStart: (event: { sessionId: string; turnId: string }) => void = () => {};
      let emitEnd: (event: { sessionId: string; turnId: string }) => void = () => {};
      vscodeMock.cursor.createAgentHostTurnWatcher = () => ({
        onDidStartTurn: (listener) => {
          emitStart = listener;
          return { dispose: () => {} };
        },
        onDidEndTurn: (listener) => {
          emitEnd = listener;
          return { dispose: () => {} };
        },
        dispose: () => {},
      });
      const originalTimeout = globalThis.setTimeout;
      const timeout = spyOn(globalThis, "setTimeout");
      timeout.mockImplementation(((handler: Parameters<typeof setTimeout>[0], ms?: number, ...args: unknown[]) => {
        delays.push(ms ?? 0);
        if (ms === 180_000) {
          graceRuns.push(handler as () => void);
        }
        return originalTimeout(handler, ms, ...(args as []));
      }) as typeof setTimeout);
      configure({ renameExistingDays: 0, "awake.when": "chatsActive" });
      const ctx = context("jubr.variant-worktrees");
      Object.assign(ctx, {
        globalStorageUri: { fsPath: join(globalStorage, "jubr.variant-worktrees") },
        storageUri: { fsPath: join(workspaceStorage, "jubr.variant-worktrees") },
      });

      try {
        await registerChatRenamer(ctx, {
          commandPrefix: "variant",
          configSection: "variant",
          log: quiet,
          awakeSpawn: fakeSpawn(children),
          caffeinateAvailable: () => true,
          parentPid: 5151,
          now: () => 1_000_000,
        }).ready;

        emitStart({ sessionId: "sess-1", turnId: "turn-1" });
        expect(children.map((child) => child.args)).toEqual([["/usr/bin/caffeinate", "-disu", "-w", "5151"]]);

        emitEnd({ sessionId: "sess-1", turnId: "turn-1" });
        expect(delays).toContain(180_000);

        graceRuns[0]?.();
        expect(children[0]?.killed).toContain("SIGTERM");
      } finally {
        timeout.mockRestore();
        vscodeMock.cursor.createAgentHostTurnWatcher = undefined;
        for (const disposable of ctx.subscriptions) {
          disposable.dispose();
        }
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  });

  describe("a host without Cursor's agent-host API", () => {
    beforeEach(() => {
      vscodeMock.env.appName = "Visual Studio Code";
      vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = undefined;
    });

    it("sets up without a warning message or an error line and says so once at info", async () => {
      const warning = spyOn(vscode.window, "showWarningMessage");
      warning.mockClear();
      const captured = captureLog();

      await registerChatRenamer(context("variant.chat-renamer"), { log: captured.log }).ready;

      expect(warning).not.toHaveBeenCalled();
      expect(captured.entries.filter((entry) => entry.level === "error" || entry.level === "warn")).toEqual([]);
      const notices = captured.entries.filter(
        (entry) => entry.level === "info" && entry.message.includes("agent-host API"),
      );
      expect(notices).toHaveLength(1);
      expect(listeners).toHaveLength(0);
    });

    it("is a failure in Cursor: one error line and one warning message", async () => {
      vscodeMock.env.appName = "Cursor";
      const warning = spyOn(vscode.window, "showWarningMessage");
      warning.mockClear();
      const captured = captureLog();

      await registerChatRenamer(context("variant.chat-renamer"), { log: captured.log }).ready;

      expect(warning).toHaveBeenCalledTimes(1);
      expect(String(warning.mock.calls[0]?.[0])).toContain("onDidChangeAgentHostSessionCatalogTitle is not available");
      expect(captured.entries.filter((entry) => entry.level === "error")).toHaveLength(1);
    });

    it("still registers the URI handler and the rename commands", async () => {
      await registerChatRenamer(context("variant.chat-renamer"), { log: quiet }).ready;

      expect(registerUriHandler).toHaveBeenCalledTimes(1);
    });
  });

  // openspec/specs/chat-renamer/{chat-renaming,claude-code-awake}/spec.md
  describe("Claude Code sessions", () => {
    const sessionId = "11111111-2222-4333-8444-555555555555";
    const folder = "/work/claude-app";
    let claudeHome: string;
    const watch = { isRunning: () => true, debounceMs: 5, pollMs: 40 };
    const registry = (status: string, entrypoint = "claude-vscode") => {
      fs.mkdirSync(join(claudeHome, "sessions"), { recursive: true });
      fs.writeFileSync(
        join(claudeHome, "sessions", "4242.json"),
        JSON.stringify({ pid: 4242, sessionId, cwd: folder, entrypoint, status }),
      );
    };
    const transcriptFile = () =>
      join(claudeHome, "projects", folder.replace(/[^A-Za-z0-9]/g, "-"), `${sessionId}.jsonl`);
    const writePrompt = (text: string) => {
      fs.mkdirSync(join(transcriptFile(), ".."), { recursive: true });
      fs.appendFileSync(
        transcriptFile(),
        `${JSON.stringify({ type: "user", message: { role: "user", content: text }, timestamp: new Date().toISOString(), cwd: folder })}\n`,
      );
    };
    const customTitles = (): string[] =>
      existsSync(transcriptFile())
        ? readFileSync(transcriptFile(), "utf8")
            .split("\n")
            .filter((line) => line.includes('"custom-title"'))
            .map((line) => JSON.parse(line).customTitle as string)
        : [];
    const until = async (condition: () => boolean, what: string, ms = 3000) => {
      for (let waited = 0; waited < ms; waited += 15) {
        if (condition()) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
      throw new Error(`timed out waiting for ${what}`);
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 150));
    const slash = "<command-name>/vw-spec-start</command-name><command-args>abc</command-args>";
    const children: Array<{ args: readonly string[]; killed: NodeJS.Signals[] }> = [];
    const awakeSpawn = (args: readonly string[]): AwakeProcess => {
      const child = { args, killed: [] as NodeJS.Signals[] };
      const exits: Array<() => void> = [];
      children.push(child);
      return {
        pid: 5000 + children.length,
        kill: (signal = "SIGTERM") => {
          child.killed.push(signal);
          for (const exit of exits) {
            exit();
          }
          return true;
        },
        once: (event, listener) => {
          if (event === "exit") {
            exits.push(() => listener());
          }
        },
      };
    };

    beforeEach(() => {
      claudeHome = mkdtempSync(join(tmpdir(), "claude-trigger-"));
      children.length = 0;
      vscodeMock.env.appName = "Visual Studio Code";
      vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = undefined;
      vscodeMock.workspace.workspaceFolders = [{ uri: { fsPath: folder } }];
    });
    afterEach(() => {
      vscodeMock.workspace.workspaceFolders = undefined;
      fs.rmSync(claudeHome, { recursive: true, force: true });
    });

    const start = (values: Record<string, unknown> = {}, options: Partial<RegisterChatRenamerOptions> = {}) => {
      configure({ renameExistingDays: 0, "awake.when": "chatsActive", ...values });
      const captured = captureLog();
      const ready = registerChatRenamer(context("variant.chat-renamer"), {
        log: captured.log,
        env: { CLAUDE_CONFIG_DIR: claudeHome },
        claudeWatch: watch,
        awakeSpawn,
        caffeinateAvailable: () => true,
        ...options,
      }).ready;
      return { captured, ready };
    };

    it("renames a new Claude Code session from its first prompt in a host without Cursor's API", async () => {
      registry("idle");
      const { ready, captured } = start();
      await ready;

      writePrompt(slash);
      await until(() => customTitles().length > 0, "a custom-title line");

      expect(customTitles()).toEqual(["abc"]);
      expect(captured.entries.filter((entry) => entry.level === "error" || entry.level === "warn")).toEqual([]);
    });

    it("runs no Cursor existing-chats run in a host without Cursor's API and logs no error", async () => {
      registry("idle");
      const { ready, captured } = start({ renameExistingDays: 7 }, { existingChatsDelayMs: 0 });
      await ready;
      await settle();

      expect(captured.entries.filter((entry) => entry.level === "error" || entry.level === "warn")).toEqual([]);
      expect(captured.lines.some((line) => line.includes("[claude-code.existing-chats] run finished"))).toBe(true);
    });

    it("follows no session when the Claude Code provider is off, and says so", async () => {
      registry("idle");
      const { ready, captured } = start({ "providers.enabled": { "Claude Code Extension": false } });
      await ready;

      writePrompt(slash);
      await settle();

      expect(customTitles()).toEqual([]);
      expect(
        captured.entries.some((entry) => entry.level === "info" && entry.message.includes("Claude Code Extension")),
      ).toBe(true);
    });

    it("does not follow a session of the claude terminal command", async () => {
      registry("idle", "cli");
      const { ready } = start();
      await ready;

      writePrompt(slash);
      await settle();

      expect(customTitles()).toEqual([]);
    });

    it("keeps renaming Claude Code when the Cursor provider is off, with no title listener", async () => {
      vscodeMock.env.appName = "Cursor";
      vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = (listener) => {
        listeners.push(listener);
        return { dispose: () => {} };
      };
      registry("idle");
      const { ready } = start({ "providers.enabled": { "Cursor/Grok Build IDE": false } });
      await ready;

      writePrompt(slash);
      await until(() => customTitles().length > 0, "a custom-title line");

      expect(listeners).toHaveLength(0);
      expect(customTitles()).toEqual(["abc"]);
    });

    it("keeps the Cursor listener and follows no Claude Code session when only Claude Code is off", async () => {
      vscodeMock.env.appName = "Cursor";
      vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = (listener) => {
        listeners.push(listener);
        return { dispose: () => {} };
      };
      registry("idle");
      const { ready } = start({ "providers.enabled": { "Claude Code Extension": false } });
      await ready;

      writePrompt(slash);
      await settle();

      expect(listeners).toHaveLength(1);
      expect(customTitles()).toEqual([]);
    });

    it("holds the machine awake while a Claude Code session is busy and not while it is idle", async () => {
      registry("idle");
      const { ready, captured } = start({ "awake.graceDelaySecs": 0 });
      await ready;
      // Only the startup probe runs, and it ends by itself.
      await until(() => children[0]?.killed.includes("SIGTERM") === true, "the probe to end");
      expect(children).toHaveLength(1);

      registry("busy");
      await until(() => children.length === 2, "caffeinate for the busy session");
      expect(children[1]?.killed).toEqual([]);

      registry("idle");
      await until(() => children[1]?.killed.includes("SIGTERM") === true, "caffeinate to end");
      expect(captured.lines.some((line) => line.includes("read failed"))).toBe(false);
      expect(captured.entries.filter((entry) => entry.level === "error" || entry.level === "warn")).toEqual([]);
    });

    it("does not hold the machine awake for a Claude Code session when its provider is off", async () => {
      registry("busy");
      const { ready } = start({ "providers.enabled": { "Claude Code Extension": false } });
      await ready;
      await until(() => children[0]?.killed.includes("SIGTERM") === true, "the probe to end");
      await settle();

      expect(children).toHaveLength(1);
    });

    it("names Claude Code in the awake detection of a Cursor host", async () => {
      vscodeMock.env.appName = "Cursor";
      vscodeMock.cursor.onDidChangeAgentHostSessionCatalogTitle = (listener) => {
        listeners.push(listener);
        return { dispose: () => {} };
      };
      vscodeMock.cursor.createAgentHostTurnWatcher = () => ({
        onDidStartTurn: () => ({ dispose: () => {} }),
        onDidEndTurn: () => ({ dispose: () => {} }),
        dispose: () => {},
      });
      try {
        const { ready, captured } = start();
        await ready;

        expect(captured.lines.some((line) => line.includes('method="agentHost+poll+claudeCode"'))).toBe(true);
      } finally {
        vscodeMock.cursor.createAgentHostTurnWatcher = undefined;
      }
    });
  });
});
