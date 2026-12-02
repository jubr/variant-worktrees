import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readUserPrompts, userQueryOf } from "./chat-prompts";

const rows = (...texts: unknown[]): string => JSON.stringify(texts.map((v) => ({ v })));

const line = (role: string, text: string): string =>
  JSON.stringify({ role, message: { content: [{ type: "text", text }] } });

const withProjects = async (run: (projectsDir: string) => Promise<void>): Promise<void> => {
  const projectsDir = mkdtempSync(join(tmpdir(), "chat-prompts-"));
  try {
    await run(projectsDir);
  } finally {
    rmSync(projectsDir, { recursive: true, force: true });
  }
};

const transcript = (projectsDir: string, project: string, chat: string, lines: string[], nested = true): void => {
  const folder = join(projectsDir, project, "agent-transcripts", ...(nested ? [chat] : []));
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${chat}.jsonl`), `${lines.join("\n")}\n`);
};

describe("userQueryOf", () => {
  it("takes the content of the user_query element and trims it", () => {
    expect(userQueryOf("<timestamp>x</timestamp>\n<user_query>\n/vw-spec-start demo\n</user_query>")).toBe(
      "/vw-spec-start demo",
    );
  });

  it("takes the whole text when there is no element", () => {
    expect(userQueryOf("  plain words ")).toBe("plain words");
  });
});

describe("readUserPrompts", () => {
  it("reads the user bubbles of the store, in the order the query gives, and names the store", async () => {
    const queries: string[] = [];
    const run = async (_db: string, sql: string): Promise<string> => {
      queries.push(sql);
      return rows("/vw-spec-start demo", "  ", "later words");
    };

    const result = await readUserPrompts({ dbPath: "/db", sessionId: "c1", run, projectsDir: "/nowhere" });

    expect(result).toEqual({ source: "store", prompts: ["/vw-spec-start demo", "later words"] });
    expect(queries).toHaveLength(1);
    expect(queries[0]).toContain("key >= 'bubbleId:c1:'");
    expect(queries[0]).toContain("key < 'bubbleId:c1;'");
    expect(queries[0]).toContain("'$.type') = 1");
  });

  it("falls back to the transcripts when the store has no row of the chat", () =>
    withProjects(async (projectsDir) => {
      transcript(projectsDir, "p1", "c2", [
        line("user", "<user_query>\n/vw-spec-iterate\n</user_query>"),
        line("assistant", "done"),
        line("user", "<user_query>\nmore\n</user_query>"),
      ]);

      const result = await readUserPrompts({ dbPath: "/db", sessionId: "c2", run: async () => "", projectsDir });

      expect(result).toEqual({ source: "transcripts", prompts: ["/vw-spec-iterate", "more"] });
    }));

  it("falls back to the transcripts when the store cannot be queried, also from a flat file", () =>
    withProjects(async (projectsDir) => {
      transcript(projectsDir, "p1", "c2", [line("user", "/vw-spec-start x")], false);

      const run = async (): Promise<string> => {
        throw new Error("no sqlite3");
      };
      const result = await readUserPrompts({ dbPath: "/db", sessionId: "c2", run, projectsDir });

      expect(result).toEqual({ source: "transcripts", prompts: ["/vw-spec-start x"] });
    }));

  it("skips unreadable transcript lines", () =>
    withProjects(async (projectsDir) => {
      transcript(projectsDir, "p1", "c2", ["{ nope", line("user", "ok")]);

      const result = await readUserPrompts({ dbPath: "/db", sessionId: "c2", run: async () => "", projectsDir });

      expect(result.prompts).toEqual(["ok"]);
    }));

  it("is empty when neither source knows the chat, and never throws", () =>
    withProjects(async (projectsDir) => {
      const run = async (): Promise<string> => {
        throw new Error("boom");
      };

      expect(await readUserPrompts({ dbPath: "/db", sessionId: "c3", run, projectsDir })).toEqual({
        source: "none",
        prompts: [],
      });
      expect(
        await readUserPrompts({ dbPath: "/db", sessionId: "c3", run, projectsDir: join(projectsDir, "missing") }),
      ).toEqual({ source: "none", prompts: [] });
    }));

  it("refuses a chat id that is not a plain id", async () => {
    const run = async (): Promise<string> => {
      throw new Error("must not run");
    };

    expect(await readUserPrompts({ dbPath: "/db", sessionId: "a'b", run, projectsDir: "/nowhere" })).toEqual({
      source: "none",
      prompts: [],
    });
  });
});
