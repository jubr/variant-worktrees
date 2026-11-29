import { describe, expect, it } from "bun:test";

import {
  composerActiveIds,
  composerDataActivitySql,
  composerIdsFromHeaders,
  composerIsActive,
  composerRowsActive,
  RECENT_COMPOSER_SQL,
} from "./composer-activity";

const MINUTE = 60_000;
const NOW = 1_762_000_000_000;

describe("composerIsActive", () => {
  it("treats a generating composer as active", () => {
    expect(composerIsActive({ status: "generating", generatingBubbleIds: ["b1"] })).toBe(true);
  });

  it("treats tool work that still holds generating bubbles as active", () => {
    expect(composerIsActive({ status: "completed", generatingBubbleIds: ["tool-1"] })).toBe(true);
    expect(composerIsActive({ status: "none", isContinuationInProgress: true, generatingBubbleIds: [] })).toBe(true);
  });

  it("treats an idle or selected chat as inactive", () => {
    expect(composerIsActive({ status: "none", generatingBubbleIds: [] })).toBe(false);
    expect(composerIsActive({ status: "completed", generatingBubbleIds: [] })).toBe(false);
  });

  it("treats an aborted turn with leftover bubble ids as inactive", () => {
    expect(composerIsActive({ status: "aborted", generatingBubbleIds: ["b1"] })).toBe(false);
  });

  it("treats an aborted row that still has a generation uuid as idle", () => {
    expect(composerIsActive({ status: "aborted", generatingBubbleIds: [], hasChatGeneration: true })).toBe(false);
    expect(composerIsActive({ status: "aborted", generatingBubbleIds: [], hasChatGeneration: false })).toBe(false);
  });

  it("treats a leftover generation marker on a completed or none row as idle", () => {
    expect(composerIsActive({ status: "completed", generatingBubbleIds: [], hasChatGeneration: true })).toBe(false);
    expect(composerIsActive({ status: "none", generatingBubbleIds: [], hasChatGeneration: true })).toBe(false);
  });

  it("treats an aborted row with a recent unfinished run as active", () => {
    expect(
      composerIsActive(
        { status: "aborted", generatingBubbleIds: [], hasChatGeneration: true, unfinishedRunAt: NOW - 29 * MINUTE },
        NOW,
      ),
    ).toBe(true);
  });

  it("treats an aborted row with an unfinished run older than 30 minutes as idle", () => {
    expect(
      composerIsActive(
        { status: "aborted", generatingBubbleIds: [], hasChatGeneration: true, unfinishedRunAt: NOW - 31 * MINUTE },
        NOW,
      ),
    ).toBe(false);
  });

  it("keeps a generating row active however old its unfinished run is", () => {
    expect(composerIsActive({ status: "generating", unfinishedRunAt: NOW - 600 * MINUTE }, NOW)).toBe(true);
    expect(composerIsActive({ status: "none", isContinuationInProgress: true, unfinishedRunAt: 1 }, NOW)).toBe(true);
  });

  it("keeps tool work with generating bubbles active when its unfinished run is old", () => {
    expect(composerIsActive({ status: "completed", generatingBubbleIds: ["tool-1"], unfinishedRunAt: 1 }, NOW)).toBe(
      true,
    );
  });

  it("treats an unfinished run in the future as recent", () => {
    expect(composerIsActive({ status: "aborted", unfinishedRunAt: NOW + 5 * MINUTE }, NOW)).toBe(true);
  });
});

describe("composerRowsActive", () => {
  it("is active when any row is generating", () => {
    const json = JSON.stringify([
      { status: "completed", continuation: 0, bubbles: 0 },
      { status: "generating", continuation: 0, bubbles: 1 },
    ]);

    expect(composerRowsActive(json)).toBe(true);
  });

  it("is active when a saved aborted row has a recent unfinished run", () => {
    const live = JSON.stringify([
      { status: "aborted", continuation: 0, bubbles: 0, hasChatGen: 1, unfinished: NOW - MINUTE },
    ]);

    expect(composerRowsActive(live, NOW)).toBe(true);
  });

  it("is idle for rows that Cursor leaves behind after a turn", () => {
    const leftovers = JSON.stringify([
      { status: "completed", continuation: 0, bubbles: 0, hasChatGen: 1, unfinished: null },
      { status: "none", continuation: 0, bubbles: 0, hasChatGen: 1, unfinished: null },
      { status: "aborted", continuation: 0, bubbles: 0, hasChatGen: 1, unfinished: NOW - 24 * 60 * MINUTE },
    ]);

    expect(composerRowsActive(leftovers, NOW)).toBe(false);
  });

  it("is idle when a saved row is aborted but still has a generation uuid", () => {
    const stale = JSON.stringify([{ status: "aborted", continuation: 0, bubbles: 0, hasChatGen: 1 }]);
    const done = JSON.stringify([{ status: "completed", continuation: 0, bubbles: 0, hasChatGen: 0 }]);

    expect(composerRowsActive(stale)).toBe(false);
    expect(composerRowsActive(done)).toBe(false);
  });

  it("is idle for empty output", () => {
    expect(composerRowsActive("")).toBe(false);
    expect(composerRowsActive("[]")).toBe(false);
  });
});

describe("composerActiveIds", () => {
  it("names the rows that still describe a turn, in row order", () => {
    const json = JSON.stringify([
      { id: "done", status: "completed", continuation: 0, bubbles: 0, hasChatGen: 1, unfinished: null },
      { id: "live-1", status: "generating", continuation: 0, bubbles: 1 },
      { id: "stale", status: "aborted", continuation: 0, bubbles: 0, unfinished: NOW - 90 * MINUTE },
      { id: "tool", status: "aborted", continuation: 0, bubbles: 0, unfinished: NOW - MINUTE },
    ]);

    expect(composerActiveIds(json, NOW)).toEqual(["live-1", "tool"]);
  });

  it("is empty for empty, invalid, or id-less output", () => {
    expect(composerActiveIds("", NOW)).toEqual([]);
    expect(composerActiveIds("{", NOW)).toEqual([]);
    expect(composerActiveIds(JSON.stringify([{ status: "generating" }]), NOW)).toEqual([]);
  });
});

describe("recent composer lookup", () => {
  it("reads status from the newest composerData rows", () => {
    const ids = composerIdsFromHeaders(
      JSON.stringify([{ composerId: "abc-1" }, { composerId: "bad id" }, { composerId: "ok_2" }]),
    );

    expect(RECENT_COMPOSER_SQL).toContain("from composerHeaders");
    expect(RECENT_COMPOSER_SQL).not.toContain("cursorDiskKV");
    expect(ids).toEqual(["abc-1", "ok_2"]);
    expect(composerDataActivitySql(ids)).toBe(
      "select json_extract(value, '$.status') as status, json_extract(value, '$.isContinuationInProgress') as continuation, json_array_length(json_extract(value, '$.generatingBubbleIds')) as bubbles, json_extract(value, '$.chatGenerationUUID') is not null as hasChatGen, json_extract(value, '$.unfinishedRunAt') as unfinished, substr(key, 14) as id from cursorDiskKV where key in ('composerData:abc-1','composerData:ok_2')",
    );
    expect(composerDataActivitySql([])).toBeUndefined();
    expect(composerDataActivitySql(["quote'"])).toBeUndefined();
  });
});
