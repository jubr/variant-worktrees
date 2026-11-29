import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readComposerActivity } from "./composer-activity";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

type Row = { id: string; status: string; extra?: Record<string, unknown> };

const composerValue = (row: Row): string =>
  JSON.stringify({ status: row.status, generatingBubbleIds: [], ...row.extra });

const NOW = 1_762_000_000_000;
const MINUTE = 60_000;

/** Real sqlite file. `headers: false` omits `composerHeaders`, the older store shape. */
const stateDb = (rows: Row[], headers = true): string => {
  const dir = mkdtempSync(join(tmpdir(), "awake-composer-"));
  dirs.push(dir);
  const path = join(dir, "state.vscdb");
  const db = new Database(path);
  db.run("create table cursorDiskKV (key text primary key, value text)");
  if (headers) {
    db.run("create table composerHeaders (composerId text, lastUpdatedAt integer)");
  }
  rows.forEach((row, index) => {
    db.run("insert into cursorDiskKV (key, value) values (?, ?)", [`composerData:${row.id}`, composerValue(row)]);
    if (headers) {
      db.run("insert into composerHeaders (composerId, lastUpdatedAt) values (?, ?)", [row.id, 1_000 - index]);
    }
  });
  db.close();
  return path;
};

describe("readComposerActivity", () => {
  it("treats a generating composer that is only in the newest headers as idle", async () => {
    const dbPath = stateDb([
      { id: "foreign-chat", status: "generating" },
      { id: "open-chat", status: "aborted" },
    ]);

    expect(await readComposerActivity(dbPath, ["open-chat"])).toBe(false);
  });

  it("treats a generating composer in the open ids as active", async () => {
    const dbPath = stateDb([
      { id: "foreign-chat", status: "aborted" },
      { id: "open-chat", status: "generating" },
    ]);

    expect(await readComposerActivity(dbPath, ["open-chat"])).toBe(true);
  });

  it("ignores a generating row when composerHeaders is missing and the id is not open", async () => {
    const dbPath = stateDb([{ id: "foreign-chat", status: "generating" }], false);

    expect(await readComposerActivity(dbPath, ["open-chat"])).toBe(false);
  });

  it("reads an open generating composer when composerHeaders is missing", async () => {
    const dbPath = stateDb([{ id: "open-chat", status: "generating" }], false);

    expect(await readComposerActivity(dbPath, ["open-chat"])).toBe(true);
  });

  it("treats a leftover generation marker on a completed row as idle", async () => {
    const dbPath = stateDb([{ id: "open-chat", status: "completed", extra: { chatGenerationUUID: "old-run" } }]);

    expect(await readComposerActivity(dbPath, ["open-chat"], NOW)).toBe(false);
  });

  it("treats an aborted row with an old unfinished run as idle and a fresh one as active", async () => {
    const stale = stateDb([{ id: "open-chat", status: "aborted", extra: { unfinishedRunAt: NOW - 31 * MINUTE } }]);
    const fresh = stateDb([{ id: "open-chat", status: "aborted", extra: { unfinishedRunAt: NOW - MINUTE } }]);

    expect(await readComposerActivity(stale, ["open-chat"], NOW)).toBe(false);
    expect(await readComposerActivity(fresh, ["open-chat"], NOW)).toBe(true);
  });

  it("treats a missing database as idle", async () => {
    expect(await readComposerActivity(join(tmpdir(), "awake-composer-missing", "state.vscdb"), ["open-chat"])).toBe(
      false,
    );
  });
});
