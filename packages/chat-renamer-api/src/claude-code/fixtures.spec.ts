import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "../test/claude-code");
const files = readdirSync(dir);

describe("Claude Code fixtures", () => {
  it("lists a registry record per status, the transcripts and the workspace memento", () => {
    expect(files).toEqual(
      expect.arrayContaining([
        "registry-busy.json",
        "registry-idle.json",
        "registry-shell.json",
        "registry-waiting.json",
        "transcript-custom-title.jsonl",
        "transcript-plain.jsonl",
        "transcript-slash.jsonl",
        "workspace-memento.json",
      ]),
    );
    for (const status of ["busy", "idle", "shell", "waiting"]) {
      expect(JSON.parse(readFileSync(join(dir, `registry-${status}.json`), "utf8")).status).toBe(status);
    }
  });

  it("holds an ai title, a custom title, a slash command and a long request line", () => {
    const read = (name: string) => readFileSync(join(dir, name), "utf8");
    expect(read("transcript-plain.jsonl")).toContain('"type":"ai-title"');
    expect(
      Math.max(
        ...read("transcript-plain.jsonl")
          .split("\n")
          .map((line) => line.length),
      ),
    ).toBeGreaterThan(10_000);
    expect(read("transcript-custom-title.jsonl")).toContain('"type":"custom-title"');
    expect(read("transcript-slash.jsonl")).toContain("<command-name>/vw-spec-start</command-name>");
  });

  it("holds no email address, token or machine path", () => {
    for (const name of files) {
      const text = readFileSync(join(dir, name), "utf8");
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
      expect(text).not.toMatch(/sk-[A-Za-z0-9]{8,}|accountUuid|organizationUuid|Bearer /);
      expect(text).not.toMatch(/\/(Users|home)\/[^/"]+/);
    }
  });
});
