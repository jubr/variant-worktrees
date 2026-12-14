import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readClaudeTitle } from "chat-renamer";

import { createClaudeHarvestHost } from "./harvest-host.ts";

const sessionId = "11111111-2222-4333-8444-555555555555";
let home: string;
let file: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "claude-harvest-"));
  const folder = join(home, "projects", "-work-app");
  mkdirSync(folder, { recursive: true });
  file = join(folder, `${sessionId}.jsonl`);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const line = (value: unknown) => appendFileSync(file, `${JSON.stringify(value)}\n`);
const user = (text: string, at: string) =>
  line({ type: "user", message: { role: "user", content: text }, timestamp: at, cwd: "/work/app" });
const host = () => createClaudeHarvestHost({ configHome: () => home });

describe("the Claude Code harvest host", () => {
  it("reads the prompts of the session in order, the stored slash command form included", async () => {
    user("<command-name>/vw-spec-start</command-name><command-args>demo</command-args>", "2026-12-14T10:00:00.000Z");
    user("go on", "2026-12-14T10:05:00.000Z");

    const prompts = await host().readPrompts(sessionId);

    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain("/vw-spec-start");
    expect(prompts[1]).toBe("go on");
  });

  it("gives the time of the first prompt", async () => {
    user("first", "2026-12-14T10:00:00.000Z");
    user("second", "2026-12-14T11:00:00.000Z");

    expect(await host().firstPromptAt(sessionId)).toBe(Date.parse("2026-12-14T10:00:00.000Z"));
  });

  it("reads nothing of a session that has no transcript", async () => {
    expect(await host().readPrompts(sessionId)).toEqual([]);
    expect(await host().firstPromptAt(sessionId)).toBeUndefined();
  });

  it("puts the emoji in front of the title with a custom-title line and answers the title", async () => {
    user("hi", "2026-12-14T10:00:00.000Z");
    line({ type: "custom-title", sessionId, customTitle: "demo2" });

    const answer = await host().setEmoji(sessionId, "🔨");

    expect(answer).toEqual({ title: "🔨 demo2" });
    expect(await readClaudeTitle(file)).toBe("🔨 demo2");
  });

  it("replaces an emoji the title already has", async () => {
    line({ type: "custom-title", sessionId, customTitle: "▶️ demo" });

    await host().setEmoji(sessionId, "🔨");

    expect(await readClaudeTitle(file)).toBe("🔨 demo");
  });

  it("fails for a session without a title", async () => {
    user("hi", "2026-12-14T10:00:00.000Z");

    await expect(host().setEmoji(sessionId, "🔨")).rejects.toThrow("no title");
  });
});
