import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appendFileSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeConfigHome, readFixture, writeTranscript } from "./test-helpers";
import {
  claudeTitle,
  listClaudeTranscripts,
  locateClaudeTranscript,
  readClaudePrompts,
  readClaudeTitle,
  readFirstClaudePrompt,
  readTranscriptDigest,
} from "./transcript";

let env: ReturnType<typeof makeConfigHome>;
beforeEach(() => {
  env = makeConfigHome();
});
afterEach(() => env.cleanup());

const user = (content: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type: "user", message: { role: "user", content }, timestamp: "2026-12-14T10:00:00Z", ...extra });

describe("locateClaudeTranscript", () => {
  it("finds the file in the project folder of the cwd", async () => {
    const file = writeTranscript(env.home, "/Users/me/app", "s1", "");
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "s1", cwd: "/Users/me/app" })).toBe(file);
    expect(file).toContain(join("projects", "-Users-me-app", "s1.jsonl"));
  });

  it("finds a relocated session in another project folder", async () => {
    const file = writeTranscript(env.home, "/elsewhere", "s1", "");
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "s1", cwd: "/Users/me/app" })).toBe(file);
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "s1" })).toBe(file);
  });

  it("gives undefined for a missing transcript or projects folder", async () => {
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "s1", cwd: "/w" })).toBeUndefined();
    writeTranscript(env.home, "/w", "other", "");
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "s1", cwd: "/w" })).toBeUndefined();
  });

  it("refuses an id that is not a plain id and reads nothing outside projects", async () => {
    writeFileSync(join(env.home, "x.jsonl"), "");
    mkdirSync(join(env.home, "projects"), { recursive: true });
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "../x" })).toBeUndefined();
    expect(await locateClaudeTranscript({ configHome: env.home, sessionId: "a/b", cwd: "/w" })).toBeUndefined();
  });
});

describe("listClaudeTranscripts", () => {
  it("lists the transcripts of the project folders of the workspace folders and their subfolders", async () => {
    const own = writeTranscript(env.home, "/work/app", "s1", "");
    const below = writeTranscript(env.home, "/work/app/packages/a", "s2", "");
    writeTranscript(env.home, "/work/other", "s3", "");
    writeTranscript(env.home, "/work/application", "s4", "");
    mkdirSync(join(env.home, "projects", "-work-app", "memory"));

    const listed = await listClaudeTranscripts({ configHome: env.home, workspaceFolders: ["/work/app"] });

    expect(listed.map((entry) => [entry.sessionId, entry.file]).sort()).toEqual([
      ["s1", own],
      ["s2", below],
    ]);
  });

  it("reports the modification time and gives an empty list without a projects folder or folders", async () => {
    const file = writeTranscript(env.home, "/w", "s1", "");
    utimesSync(file, new Date(1_000_000), new Date(1_000_000));
    expect((await listClaudeTranscripts({ configHome: env.home, workspaceFolders: ["/w"] }))[0]?.mtimeMs).toBe(
      1_000_000,
    );
    expect(await listClaudeTranscripts({ configHome: env.home, workspaceFolders: [] })).toEqual([]);
    expect(await listClaudeTranscripts({ configHome: join(env.home, "none"), workspaceFolders: ["/w"] })).toEqual([]);
  });
});

describe("readFirstClaudePrompt", () => {
  it("reads a plain prompt and its time, skipping IDE context blocks", async () => {
    const file = writeTranscript(env.home, "/work/app", "s1", readFixture("transcript-plain.jsonl"));
    expect(await readFirstClaudePrompt(file)).toEqual({
      text: "fix the build",
      submittedAtMs: Date.parse("2026-12-14T10:00:00.200Z"),
      cwd: "/work/app",
    });
  });

  it("reads a typed slash command as the command and its arguments", async () => {
    const file = writeTranscript(env.home, "/work/app", "s1", readFixture("transcript-slash.jsonl"));
    expect((await readFirstClaudePrompt(file))?.text).toBe("/vw-spec-start abc");
  });

  it("reads a slash command without arguments", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [
      user(
        "<command-name>/clear</command-name>\n<command-message>clear</command-message>\n<command-args></command-args>",
      ),
    ]);
    expect((await readFirstClaudePrompt(file))?.text).toBe("/clear");
  });

  it("skips meta, sidechain, system-reminder-only, tool-result and command-output lines", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [
      "not json",
      user("meta", { isMeta: true }),
      user("side", { isSidechain: true }),
      user("<system-reminder>be nice</system-reminder>"),
      user([{ type: "tool_result", content: "ok" }]),
      user("<local-command-stdout>done</local-command-stdout>"),
      user([{ type: "text", text: "[Request interrupted by user]" }]),
      user("<system-reminder>x</system-reminder>hello"),
    ]);
    expect((await readFirstClaudePrompt(file))?.text).toBe("hello");
  });

  it("omits the time when the timestamp does not parse", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [user("hi", { timestamp: "soon" })]);
    expect(await readFirstClaudePrompt(file)).toEqual({ text: "hi" });
  });

  it("gives undefined when there is no prompt or the file cannot be read", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [{ type: "ai-title", aiTitle: "T" }]);
    expect(await readFirstClaudePrompt(file)).toBeUndefined();
    expect(await readFirstClaudePrompt(join(env.home, "missing.jsonl"))).toBeUndefined();
  });

  it("finds a first prompt after a multi-megabyte line without reading the whole file", async () => {
    const huge = JSON.stringify({ type: "api-request", params: { system: "x".repeat(3 * 1024 * 1024) } });
    const file = writeTranscript(
      env.home,
      "/w",
      "s1",
      `${huge}\n${user("found me")}\n${"y".repeat(20 * 1024 * 1024)}\n`,
    );
    const started = performance.now();
    expect((await readFirstClaudePrompt(file))?.text).toBe("found me");
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe("readClaudePrompts", () => {
  it("lists every prompt in order", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [
      user("<command-name>/vw-spec-start</command-name><command-args>abc</command-args>"),
      user([{ type: "tool_result", content: "x" }]),
      user("then this"),
    ]);
    expect(await readClaudePrompts(file)).toEqual(["/vw-spec-start abc", "then this"]);
  });

  it("gives an empty list for an unreadable file", async () => {
    expect(await readClaudePrompts(join(env.home, "missing.jsonl"))).toEqual([]);
  });
});

describe("claudeTitle and readClaudeTitle", () => {
  it("prefers the last custom title over any ai title", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [
      { type: "ai-title", aiTitle: "A" },
      { type: "custom-title", customTitle: "B" },
      { type: "ai-title", aiTitle: "C" },
    ]);
    expect(await readClaudeTitle(file)).toBe("B");
  });

  it("uses the last ai title without a custom title, and none without either", async () => {
    const file = writeTranscript(env.home, "/w", "s1", readFixture("transcript-plain.jsonl"));
    expect(await readClaudeTitle(file)).toBe("Fix the build");
    const bare = writeTranscript(env.home, "/w", "s2", [user("hi")]);
    expect(await readClaudeTitle(bare)).toBeUndefined();
  });

  it("reads the title of the custom-title fixture", async () => {
    const file = writeTranscript(env.home, "/w", "s1", readFixture("transcript-custom-title.jsonl"));
    expect(await readClaudeTitle(file)).toBe("abc");
  });

  it("gives undefined for an unreadable transcript", async () => {
    expect(await readClaudeTitle(join(env.home, "missing.jsonl"))).toBeUndefined();
  });

  it("derives the title from a digest", () => {
    expect(claudeTitle({ customTitle: "c", aiTitle: "a" })).toBe("c");
    expect(claudeTitle({ aiTitle: "a" })).toBe("a");
    expect(claudeTitle({})).toBeUndefined();
  });
});

describe("readTranscriptDigest", () => {
  it("parses only the appended lines on a second read", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [user("first")]);
    const one = await readTranscriptDigest(file);
    expect(one?.firstPrompt?.text).toBe("first");
    expect(one?.prompts).toBe(1);

    appendFileSync(file, `${user("second")}\n${JSON.stringify({ type: "ai-title", aiTitle: "T" })}\n`);
    const two = await readTranscriptDigest(file, one);
    expect(two?.prompts).toBe(2);
    expect(two?.firstPrompt?.text).toBe("first");
    expect(claudeTitle(two ?? {})).toBe("T");
    expect(two?.offset).toBeGreaterThan(one?.offset ?? 0);
  });

  it("leaves a partial last line for the next read", async () => {
    const file = writeTranscript(env.home, "/w", "s1", "");
    appendFileSync(file, `${user("whole")}\n${user("part").slice(0, 20)}`);
    const one = await readTranscriptDigest(file);
    expect(one?.prompts).toBe(1);
    appendFileSync(file, `${user("part").slice(20)}\n`);
    expect((await readTranscriptDigest(file, one))?.prompts).toBe(2);
  });

  it("starts over when the file is shorter than the offset", async () => {
    const file = writeTranscript(env.home, "/w", "s1", [user("first"), user("second")]);
    const one = await readTranscriptDigest(file);
    writeFileSync(file, `${user("fresh")}\n`);
    const two = await readTranscriptDigest(file, one);
    expect(two?.firstPrompt?.text).toBe("fresh");
    expect(two?.prompts).toBe(1);
  });

  it("gives undefined for an unreadable file", async () => {
    expect(await readTranscriptDigest(join(env.home, "missing.jsonl"))).toBeUndefined();
  });
});
