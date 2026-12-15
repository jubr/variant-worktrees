import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compilePatterns, DEFAULT_ACTIVATION_PATTERNS, type Logger, readClaudeTitle } from "chat-renamer-api";

import { type ClaudeCommands, createClaudeCommands } from "./commands";

const silent = (): Logger => {
  const log = {
    trace: () => {},
    debug: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
    child: () => log,
  };
  return log as unknown as Logger;
};

const line = (value: unknown): string => `${JSON.stringify(value)}\n`;
const user = (text: string, at = "2026-12-14T10:00:00Z") =>
  line({ type: "user", timestamp: at, message: { role: "user", content: text } });

describe("createClaudeCommands", () => {
  let home: string;
  let folder: string;
  let enabled: boolean;
  let tabs: Array<{ sessionId: string; title: string }>;
  let commands: ClaudeCommands;
  let pid = 1000;

  const transcript = (sessionId: string): string => join(home, "projects", "-w", `${sessionId}.jsonl`);
  const session = (sessionId: string, input: { prompt?: string; title?: string; updatedAt?: number } = {}): void => {
    mkdirSync(join(home, "projects", "-w"), { recursive: true });
    mkdirSync(join(home, "sessions"), { recursive: true });
    writeFileSync(
      transcript(sessionId),
      (input.prompt === undefined ? "" : user(input.prompt)) +
        (input.title === undefined ? "" : line({ type: "custom-title", sessionId, customTitle: input.title })),
    );
    writeFileSync(
      join(home, "sessions", `${++pid}.json`),
      JSON.stringify({
        pid,
        sessionId,
        cwd: folder,
        entrypoint: "claude-vscode",
        status: "idle",
        updatedAt: input.updatedAt ?? 1,
      }),
    );
  };
  const titleOf = (sessionId: string) => readClaudeTitle(transcript(sessionId));

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "claude-commands-"));
    folder = "/w";
    enabled = true;
    tabs = [];
    commands = createClaudeCommands({
      log: silent(),
      options: { patterns: compilePatterns(DEFAULT_ACTIVATION_PATTERNS).patterns },
      configHome: () => home,
      workspaceFolders: () => [folder],
      providerOn: () => enabled,
      panelTabs: async () => tabs,
      isRunning: () => true,
    });
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  describe("has", () => {
    it("is true for a session with a transcript", async () => {
      session("s1", { title: "demo" });
      expect(await commands.has("s1")).toBe(true);
    });

    it("is false for an id without a transcript", async () => {
      expect(await commands.has("c1")).toBe(false);
    });

    it("is false while the provider is off", async () => {
      session("s1", { title: "demo" });
      enabled = false;
      expect(await commands.has("s1")).toBe(false);
    });
  });

  describe("setEmoji", () => {
    it("puts the emoji in front of the title", async () => {
      session("s1", { title: "demo" });
      expect(await commands.setEmoji("s1", "🔨")).toBe("🔨 demo");
      expect(await titleOf("s1")).toBe("🔨 demo");
    });

    it("replaces the emoji of an earlier phase", async () => {
      session("s1", { title: "▶️ demo" });
      expect(await commands.setEmoji("s1", "🧪")).toBe("🧪 demo");
    });

    it("writes nothing when the title already has the emoji", async () => {
      session("s1", { title: "🔨 demo" });
      const before = (await Bun.file(transcript("s1")).text()).length;
      expect(await commands.setEmoji("s1", "🔨")).toBe("🔨 demo");
      expect((await Bun.file(transcript("s1")).text()).length).toBe(before);
    });

    it("fails for a session without a title", async () => {
      session("s1", { prompt: "hello" });
      await expect(commands.setEmoji("s1", "🔨")).rejects.toThrow("s1 has no title");
    });
  });

  describe("rename", () => {
    it("writes the title as it is", async () => {
      session("s1", { prompt: "hello" });
      session("s2", { title: "abc" });
      await commands.rename("s1", "abc");
      expect(await titleOf("s1")).toBe("abc");
    });

    it("fails for an empty title", async () => {
      session("s1", { prompt: "hello" });
      await expect(commands.rename("s1", "  ")).rejects.toThrow();
    });
  });

  describe("renameFromPrompt", () => {
    it("numbers a pattern title against the registry titles", async () => {
      session("s1", { prompt: "hello" });
      session("s2", { title: "abc" });
      expect(await commands.renameFromPrompt("s1", "/vw-spec-start abc")).toBe(true);
      expect(await titleOf("s1")).toBe("abc2");
    });

    it("numbers against an open tab without a process", async () => {
      session("s1", { prompt: "hello" });
      tabs = [{ sessionId: "s7", title: "abc" }];
      await commands.renameFromPrompt("s1", "/vw-spec-start abc");
      expect(await titleOf("s1")).toBe("abc2");
    });

    it("is false for a prompt without a request", async () => {
      session("s1", { prompt: "hello" });
      expect(await commands.renameFromPrompt("s1", "fix the build")).toBe(false);
    });
  });

  describe("renameActive", () => {
    it("renames the session of the window that was updated last", async () => {
      session("old", { prompt: "/vw-spec-start first", updatedAt: 1 });
      session("new", { prompt: "/vw-spec-start second", updatedAt: 2 });
      expect(await commands.renameActive()).toEqual({ kind: "renamed", sessionId: "new", title: "second" });
      expect(await titleOf("new")).toBe("second");
      expect(await titleOf("old")).toBeUndefined();
    });

    it("has no age limit and reads the whole prompt", async () => {
      const lines = `${Array.from({ length: 20 }, () => "text").join("\n")}\n/vw-spec-start late`;
      session("s1", { prompt: lines });
      expect((await commands.renameActive()).kind).toBe("renamed");
    });

    it("reports that no session was found", async () => {
      expect(await commands.renameActive()).toEqual({ kind: "none", reason: "no chat found" });
    });

    it("ignores a session of another folder", async () => {
      session("s1", { prompt: "/vw-spec-start abc" });
      folder = "/elsewhere";
      expect((await commands.renameActive()).kind).toBe("none");
    });

    it("keeps a prompt without a request", async () => {
      session("s1", { prompt: "fix the build" });
      expect(await commands.renameActive()).toEqual({ kind: "kept", sessionId: "s1", reason: "no rename request" });
      appendFileSync(transcript("s1"), "");
      expect(await titleOf("s1")).toBeUndefined();
    });

    it("keeps a session that already has the base", async () => {
      session("s1", { prompt: "/vw-spec-start abc", title: "abc" });
      expect((await commands.renameActive()).kind).toBe("kept");
    });
  });
});
