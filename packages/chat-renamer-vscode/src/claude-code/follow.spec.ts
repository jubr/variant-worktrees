import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compilePatterns, DEFAULT_ACTIVATION_PATTERNS, readClaudeTitle } from "chat-renamer-api";

import { captureLog } from "../test/log";
import { type ClaudeFollow, type ClaudeFollowInput, startClaudeFollow } from "./follow";

const id = (n: number) => `1111111${n}-2222-4333-8444-555555555555`;
const cwd = "/work/app";

let home: string;
let follows: ClaudeFollow[];
let captured: ReturnType<typeof captureLog>;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "claude-follow-"));
  follows = [];
  captured = captureLog();
});
afterEach(() => {
  for (const follow of follows) {
    follow.dispose();
  }
  rmSync(home, { recursive: true, force: true });
});

const registry = (pid: number, sessionId: string, extra: Record<string, unknown> = {}) => {
  mkdirSync(join(home, "sessions"), { recursive: true });
  writeFileSync(
    join(home, "sessions", `${pid}.json`),
    JSON.stringify({ pid, sessionId, cwd, entrypoint: "claude-vscode", status: "idle", ...extra }),
  );
};

const transcriptFile = (sessionId: string, folder = cwd) =>
  join(home, "projects", folder.replace(/[^A-Za-z0-9]/g, "-"), `${sessionId}.jsonl`);

const promptLine = (text: string, at: number) =>
  `${JSON.stringify({ type: "user", message: { role: "user", content: text }, timestamp: new Date(at).toISOString(), cwd })}\n`;

const writePrompt = (sessionId: string, text: string, at = Date.now()) => {
  const file = transcriptFile(sessionId);
  mkdirSync(join(file, ".."), { recursive: true });
  appendFileSync(file, promptLine(text, at));
  return file;
};

const slash = (title: string) => `<command-name>/vw-spec-start</command-name><command-args>${title}</command-args>`;

const waitFor = async (condition: () => boolean | Promise<boolean>, what: string, ms = 3000) => {
  for (let waited = 0; waited < ms; waited += 15) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error(`timed out waiting for ${what}\n${captured.lines.join("\n")}`);
};

const decided = (reason: string) => () => captured.lines.some((line) => line.includes(`reason="${reason}"`));

const customTitles = (file: string): string[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.includes('"custom-title"'))
    .map((line) => JSON.parse(line).customTitle as string);

const start = async (overrides: Partial<ClaudeFollowInput> = {}) => {
  const follow = await startClaudeFollow({
    log: captured.log,
    options: { patterns: compilePatterns(DEFAULT_ACTIVATION_PATTERNS).patterns },
    configHome: home,
    workspaceFolders: ["/work/app"],
    startedAtMs: Date.now(),
    now: Date.now,
    maxLines: 20,
    watch: { isRunning: () => true, debounceMs: 5, pollMs: 40 },
    ...overrides,
  });
  follows.push(follow);
  return follow;
};

describe("startClaudeFollow", () => {
  it("logs under claude-code that it started, with the config home", async () => {
    await start();
    expect(
      captured.entries.some(
        (e) => e.level === "info" && e.message.startsWith("[claude-code] ") && e.message.includes(home),
      ),
    ).toBe(true);
  });

  it("logs once at info per start when there is no sessions folder", async () => {
    await start();
    await start();
    expect(captured.entries.filter((e) => e.level === "info" && e.message.includes("no sessions folder"))).toHaveLength(
      2,
    );
    expect(captured.entries.filter((e) => e.level !== "info" && e.level !== "debug" && e.level !== "trace")).toEqual(
      [],
    );
  });

  describe("renaming a new session", () => {
    it("titles a session whose first prompt is a slash command", async () => {
      await start();
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"));

      await waitFor(() => customTitles(file).length === 1, "the rename");
      expect(customTitles(file)).toEqual(["abc"]);
      expect(await readClaudeTitle(file)).toBe("abc");
      expect(
        captured.entries.some(
          (e) => e.level === "info" && e.message.startsWith("[claude-code") && e.message.includes('title "abc"'),
        ),
      ).toBe(true);
    });

    it("titles a session whose first prompt matches an activation pattern", async () => {
      await start();
      registry(4242, id(1));
      const file = writePrompt(id(1), "/vw-spec-iterate @/work/_v-my-slug");

      await waitFor(() => customTitles(file).length === 1, "the rename");
      expect(customTitles(file)).toEqual(["my-slug"]);
    });

    it("titles a session that existed without a prompt when it starts", async () => {
      registry(4242, id(1));
      await start();
      const file = writePrompt(id(1), slash("abc"));
      await waitFor(() => customTitles(file).length === 1, "the rename");
    });

    it("numbers the title against the titles of other listed sessions", async () => {
      registry(4241, id(1));
      const first = writePrompt(id(1), "hello");
      appendFileSync(first, `${JSON.stringify({ type: "custom-title", customTitle: "abc" })}\n`);
      await start();
      registry(4242, id(2));
      const file = writePrompt(id(2), slash("abc"));

      await waitFor(() => customTitles(file).length === 1, "the rename");
      expect(customTitles(file)).toEqual(["abc2"]);
    });

    it("numbers the title against the open panel tabs, also those without a process", async () => {
      await start({
        panelTabs: async () => [
          { sessionId: "tab-1", title: "abc" },
          { sessionId: "tab-2", title: "abc3" },
        ],
      });
      registry(4242, id(2));
      const file = writePrompt(id(2), slash("abc"));

      await waitFor(() => customTitles(file).length === 1, "the rename");
      expect(customTitles(file)).toEqual(["abc4"]);
    });

    it("numbers against the registry titles only when the panel tabs cannot be read", async () => {
      await start({
        panelTabs: async () => {
          throw new Error("locked");
        },
      });
      registry(4242, id(2));
      const file = writePrompt(id(2), slash("abc"));

      await waitFor(() => customTitles(file).length === 1, "the rename");
      expect(customTitles(file)).toEqual(["abc"]);
    });

    it("leaves a session from before startup alone", async () => {
      await start();
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"), Date.now() - 5000);

      await waitFor(decided("before startup"), "the decision");
      expect(customTitles(file)).toEqual([]);
    });

    it("leaves a prompt older than 30 seconds alone", async () => {
      await start({ startedAtMs: Date.now() - 120_000 });
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"), Date.now() - 40_000);

      await waitFor(decided("too old"), "the decision");
      expect(customTitles(file)).toEqual([]);
    });

    it("leaves an ordinary prompt alone", async () => {
      await start();
      registry(4242, id(1));
      const file = writePrompt(id(1), "fix the build");

      await waitFor(decided("no rename request"), "the decision");
      expect(customTitles(file)).toEqual([]);
    });

    it("leaves a malformed request alone and logs the reason", async () => {
      await start();
      registry(4242, id(1));
      const file = writePrompt(id(1), '/chat-rename "unterminated');

      await waitFor(decided("malformed request"), "the decision");
      expect(customTitles(file)).toEqual([]);
    });

    it("does not write a title that already has the requested base", async () => {
      await start();
      registry(4242, id(1));
      const file = transcriptFile(id(1));
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, `${JSON.stringify({ type: "custom-title", customTitle: "abc" })}\n`);
      appendFileSync(file, promptLine(slash("abc"), Date.now()));

      await waitFor(decided("current title shares the base"), "the decision");
      expect(customTitles(file)).toEqual(["abc"]);
    });

    it("logs a failed write at error and handles the next session", async () => {
      await start();
      registry(4242, id(1));
      const locked = writePrompt(id(1), slash("abc"));
      chmodSync(locked, 0o444);
      await waitFor(() => captured.entries.some((e) => e.level === "error"), "the error");

      registry(4243, id(2));
      const next = writePrompt(id(2), slash("def"));
      await waitFor(() => customTitles(next).length === 1, "the next rename");
      expect(customTitles(next)).toEqual(["def"]);
    });

    it("ignores later prompts of the session", async () => {
      await start();
      registry(4242, id(1));
      const file = writePrompt(id(1), "fix the build");
      await waitFor(decided("no rename request"), "the decision");

      appendFileSync(file, promptLine(slash("abc"), Date.now()));
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(customTitles(file)).toEqual([]);
    });
  });

  describe("which sessions are followed", () => {
    it("follows a session whose cwd is below a workspace folder", async () => {
      await start({ workspaceFolders: ["/work"] });
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"));
      await waitFor(() => customTitles(file).length === 1, "the rename");
    });

    it("does not follow a session of another workspace", async () => {
      await start({ workspaceFolders: ["/work/other"] });
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"));
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(customTitles(file)).toEqual([]);
    });

    it("does not follow a session whose folder only starts with the same characters", async () => {
      await start({ workspaceFolders: ["/work/ap"] });
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"));
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(customTitles(file)).toEqual([]);
    });

    it("does not follow a terminal session", async () => {
      await start();
      registry(4242, id(1), { entrypoint: "cli" });
      const file = writePrompt(id(1), slash("abc"));
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(customTitles(file)).toEqual([]);
    });

    it("follows no session without workspace folders", async () => {
      await start({ workspaceFolders: [] });
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"));
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(customTitles(file)).toEqual([]);
    });
  });

  describe("title events", () => {
    it("tells the host the title of a followed session when it appears", async () => {
      const titles: Array<{ sessionId: string; title: string }> = [];
      await start({ onTitle: (change) => void titles.push({ sessionId: change.sessionId, title: change.title }) });
      registry(4242, id(1));
      const file = writePrompt(id(1), slash("abc"));

      await waitFor(() => titles.length >= 1, "the title event");
      expect(titles[0]).toEqual({ sessionId: id(1), title: "abc" });
      expect(readFileSync(file, "utf8")).toContain("custom-title");
    });

    it("does not tell the host of a session that is not followed", async () => {
      const titles: unknown[] = [];
      await start({ onTitle: (change) => void titles.push(change) });
      registry(4242, id(1), { entrypoint: "cli" });
      const file = writePrompt(id(1), "hi");
      appendFileSync(file, `${JSON.stringify({ type: "ai-title", aiTitle: "T" })}\n`);
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(titles).toEqual([]);
    });
  });
});
