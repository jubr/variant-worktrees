import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readPanelTabs } from "./panel-tabs";

const fixture = readFileSync(
  join(import.meta.dir, "../../../chat-renamer-api/src/test/claude-code/workspace-memento.json"),
  "utf8",
).trim();

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "panel-tabs-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

let count = 0;
const database = (rows: Array<[string, string]>): string => {
  const file = join(dir, `state${count++}.vscdb`);
  const db = new Database(file);
  db.run("create table ItemTable (key text unique on conflict replace, value blob)");
  for (const [key, value] of rows) {
    db.run("insert into ItemTable (key, value) values (?, ?)", [key, value]);
  }
  db.close();
  return file;
};

describe("readPanelTabs", () => {
  it("reads the session ids and titles of the open tabs from the workspace database", async () => {
    const dbPath = database([["Anthropic.claude-code", fixture]]);

    expect(await readPanelTabs({ dbPath })).toEqual([
      { sessionId: "11111111-2222-4333-8444-555555555555", title: "abc" },
      { sessionId: "66666666-7777-4888-8999-aaaaaaaaaaaa", title: "A very long title that is c…" },
    ]);
  });

  it("gives no tabs when the key, the list or the database is missing or unreadable", async () => {
    expect(await readPanelTabs({ dbPath: database([["other", "{}"]]) })).toEqual([]);
    expect(await readPanelTabs({ dbPath: database([["Anthropic.claude-code", '{"panelTabSessions":5}']]) })).toEqual(
      [],
    );
    expect(await readPanelTabs({ dbPath: join(dir, "missing.vscdb") })).toEqual([]);
    expect(await readPanelTabs({ dbPath: "/x", run: () => Promise.reject(new Error("locked")) })).toEqual([]);
  });

  it("skips entries without a session id or a title", async () => {
    const value = JSON.stringify({
      panelTabSessions: [{ title: "x" }, { sessionId: "s1" }, { sessionId: "s2", title: " " }, null],
    });
    expect(await readPanelTabs({ dbPath: "/x", run: async () => JSON.stringify([{ v: value }]) })).toEqual([]);
  });
});
