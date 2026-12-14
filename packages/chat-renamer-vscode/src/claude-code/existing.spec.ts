import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compilePatterns, DEFAULT_ACTIVATION_PATTERNS, readClaudeTitle } from "chat-renamer-api";

import { captureLog } from "../test/log";
import { createClaudeExistingRunner } from "./existing";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-14T12:00:00Z");
const id = (n: number) => `1111111${n}-2222-4333-8444-555555555555`;

let home: string;
let captured: ReturnType<typeof captureLog>;
let days: number;
let recorded: Set<string>;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "claude-existing-"));
  captured = captureLog();
  days = 7;
  recorded = new Set();
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const session = (n: number, text: string, ageDays: number, cwd = "/work/app") => {
  const dir = join(home, "projects", cwd.replace(/[^A-Za-z0-9]/g, "-"));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${id(n)}.jsonl`);
  const at = NOW - ageDays * DAY;
  writeFileSync(
    file,
    `${JSON.stringify({ type: "user", message: { role: "user", content: text }, timestamp: new Date(at).toISOString(), cwd })}\n`,
  );
  utimesSync(file, new Date(at + 1000), new Date(at + 1000));
  return file;
};

const slash = (title: string) => `<command-name>/vw-spec-start</command-name><command-args>${title}</command-args>`;

const runner = (overrides: Partial<Parameters<typeof createClaudeExistingRunner>[0]> = {}) =>
  createClaudeExistingRunner({
    log: captured.log,
    options: { patterns: compilePatterns(DEFAULT_ACTIVATION_PATTERNS).patterns },
    configHome: () => home,
    workspaceFolders: () => ["/work/app"],
    startedAtMs: NOW,
    days: () => days,
    now: () => NOW + 5,
    isRecorded: (sessionId) => recorded.has(sessionId),
    record: (ids) => {
      for (const sessionId of ids) {
        recorded.add(sessionId);
      }
    },
    ...overrides,
  });

describe("the existing Claude Code sessions run", () => {
  it("titles a session whose first prompt is inside the window", async () => {
    const file = session(1, slash("abc"), 2);

    const outcome = await runner().run("startup");

    expect(outcome).toMatchObject({
      kind: "done",
      result: { listed: 1, renamed: [expect.objectContaining({ title: "abc" })] },
    });
    expect(await readClaudeTitle(file)).toBe("abc");
  });

  it("leaves a session outside the window and renames it when a wider window comes", async () => {
    const file = session(1, slash("abc"), 9);
    const existing = runner();

    await existing.run("startup");
    expect(await readClaudeTitle(file)).toBeUndefined();
    expect(recorded.size).toBe(0);

    days = 14;
    await existing.run("setting changed");
    expect(await readClaudeTitle(file)).toBe("abc");
  });

  it("does nothing and reads nothing when the window is 0", async () => {
    const file = session(1, slash("abc"), 2);
    days = 0;

    expect(await runner().run("startup")).toMatchObject({ kind: "off" });
    expect(await readClaudeTitle(file)).toBeUndefined();
  });

  it("numbers sessions that ask for the same name by creation order", async () => {
    const newer = session(2, "/vw-spec-start @/w/_v-abc", 1);
    const older = session(1, "/vw-spec-start @/w/_v-abc", 3);
    const oldest = session(3, "/vw-spec-start @/w/_v-abc", 5);

    await runner({
      options: { patterns: compilePatterns(["/vw-spec-start\\s+@\\S*_v-([A-Za-z0-9_-]+)"]).patterns },
    }).run("startup");

    expect(await readClaudeTitle(oldest)).toBe("abc");
    expect(await readClaudeTitle(older)).toBe("abc2");
    expect(await readClaudeTitle(newer)).toBe("abc3");
  });

  it("leaves an ordinary session, a session of another folder and a session already examined alone", async () => {
    const ordinary = session(1, "fix the build", 2);
    const other = session(2, slash("abc"), 2, "/work/other");
    const examined = session(3, slash("def"), 2);
    recorded.add(id(3));

    await runner().run("startup");

    expect(await readClaudeTitle(ordinary)).toBeUndefined();
    expect(await readClaudeTitle(other)).toBeUndefined();
    expect(await readClaudeTitle(examined)).toBeUndefined();
  });

  it("leaves a session that began after the renamer started to the realtime path", async () => {
    const fresh = session(1, slash("abc"), -0.001);
    await runner().run("startup");
    expect(await readClaudeTitle(fresh)).toBeUndefined();
  });

  it("does not write a title again when the session already has it", async () => {
    const file = session(1, slash("abc"), 2);
    appendFileSync(file, `${JSON.stringify({ type: "custom-title", customTitle: "abc" })}\n`);

    expect(await runner().run("startup")).toMatchObject({ kind: "done", result: { renamed: [] } });
  });

  it("records the sessions it examined", async () => {
    session(1, "fix the build", 2);
    await runner().run("startup");
    expect([...recorded]).toEqual([id(1)]);
  });

  it("logs one debug summary with the sessions listed, renamed and skipped and the time", async () => {
    session(1, slash("abc"), 2);
    session(2, "fix the build", 2);
    session(3, slash("old"), 30);

    await runner().run("startup");

    const lines = captured.entries.filter(
      (e) => e.level === "debug" && e.message.startsWith("[claude-code.existing-chats]"),
    );
    const summary = lines.find((line) => line.message.includes("run finished"));
    expect(summary?.message).toMatch(/listed 3, renamed 1, skipped 2 in \d+ms/);
  });

  it("logs a failed rename at warn and renames the others", async () => {
    const bad = session(1, slash("abc"), 3);
    const good = session(2, slash("def"), 2);
    chmodSync(bad, 0o444);

    const outcome = await runner().run("startup");

    expect(await readClaudeTitle(good)).toBe("def");
    expect(outcome).toMatchObject({
      kind: "done",
      result: { failed: [expect.objectContaining({ sessionId: id(1) })] },
    });
    expect(captured.entries.some((e) => e.level === "warn" && e.message.includes(id(1)))).toBe(true);
  });

  it("serializes runs", async () => {
    session(1, slash("abc"), 2);
    const existing = runner();
    const [a, b] = await Promise.all([existing.run("startup"), existing.run("command")]);
    expect([a.kind, b.kind]).toEqual(["done", "done"]);
  });

  describe("telling the host", () => {
    it("hands over the sessions of the window with their titles after the renames", async () => {
      session(1, slash("abc"), 2);
      session(2, "fix the build", 3);
      session(3, slash("old"), 20);
      session(4, slash("abc"), 2, "/work/other");
      const told: Array<{ chats: unknown; window: unknown }> = [];

      await runner({ onSessions: (chats, window) => void told.push({ chats, window }) }).run("startup");

      expect(told).toHaveLength(1);
      expect(told[0]?.chats).toEqual([{ sessionId: id(1), title: "abc" }, { sessionId: id(2) }]);
      expect(told[0]?.window).toEqual({
        notBeforeMs: NOW - 7 * DAY,
        startedAtMs: NOW,
        days: 7,
        trigger: "startup",
      });
    });

    it("hands over a session an earlier run examined too", async () => {
      session(1, slash("abc"), 2);
      const told: string[][] = [];
      const existing = runner({ onSessions: (chats) => void told.push(chats.map((chat) => chat.sessionId)) });

      await existing.run("startup");
      await existing.run("setting changed");

      expect(told).toEqual([[id(1)], [id(1)]]);
    });

    it("is not told when the window is 0, and a failure of the host is logged only", async () => {
      session(1, slash("abc"), 2);
      let calls = 0;
      days = 0;
      await runner({
        onSessions: () => {
          calls += 1;
        },
      }).run("startup");
      expect(calls).toBe(0);

      days = 7;
      const outcome = await runner({
        onSessions: () => {
          throw new Error("boom");
        },
      }).run("startup");

      expect(outcome.kind).toBe("done");
      expect(captured.entries.some((entry) => entry.level === "error" && entry.message.includes("boom"))).toBe(true);
    });
  });
});
