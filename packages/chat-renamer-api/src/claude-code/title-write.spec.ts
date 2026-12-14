import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { chmodSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { makeConfigHome, readFixture, writeTranscript } from "./test-helpers";
import { writeClaudeTitle } from "./title-write";
import { readClaudeTitle } from "./transcript";

let env: ReturnType<typeof makeConfigHome>;
beforeEach(() => {
  env = makeConfigHome();
});
afterEach(() => env.cleanup());

const id = "11111111-2222-4333-8444-555555555555";

describe("writeClaudeTitle", () => {
  it("appends one custom-title line and leaves the lines before it unchanged", async () => {
    const original = readFixture("transcript-plain.jsonl");
    const file = writeTranscript(env.home, "/work/app", id, original);

    expect(await writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/work/app", title: " abc " })).toBe(
      "written",
    );

    const text = readFileSync(file, "utf8");
    expect(text.startsWith(original)).toBe(true);
    expect(text.slice(original.length)).toBe(
      `${JSON.stringify({ type: "custom-title", sessionId: id, customTitle: "abc" })}\n`,
    );
    expect(await readClaudeTitle(file)).toBe("abc");
  });

  it("starts a new line when the file does not end in one", async () => {
    const file = writeTranscript(env.home, "/w", id, '{"type":"ai-title","aiTitle":"T"}');
    await writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/w", title: "abc" });
    expect(readFileSync(file, "utf8").split("\n")).toHaveLength(3);
    expect(await readClaudeTitle(file)).toBe("abc");
  });

  it("escapes the title as JSON", async () => {
    const file = writeTranscript(env.home, "/w", id, "");
    await writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/w", title: 'say "hi" 🔨' });
    expect(await readClaudeTitle(file)).toBe('say "hi" 🔨');
  });

  it("skips a session without a transcript and creates nothing", async () => {
    expect(await writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/w", title: "abc" })).toBe("skipped");
    expect(existsSync(join(env.home, "projects"))).toBe(false);
  });

  it("refuses an empty title or a title with a line break and leaves the file alone", async () => {
    const file = writeTranscript(env.home, "/w", id, "{}\n");
    await expect(writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/w", title: "   " })).rejects.toThrow(
      /empty/,
    );
    await expect(writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/w", title: "a\nb" })).rejects.toThrow(
      /line break/,
    );
    expect(readFileSync(file, "utf8")).toBe("{}\n");
  });

  it("fails when the transcript cannot be appended to", async () => {
    const file = writeTranscript(env.home, "/w", id, "{}\n");
    chmodSync(file, 0o444);
    if (process.getuid?.() === 0) {
      return;
    }
    await expect(writeClaudeTitle({ configHome: env.home, sessionId: id, cwd: "/w", title: "abc" })).rejects.toThrow();
  });
});
