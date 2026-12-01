/**
 * Database smoke test: runs only with `bun run test:db`. SQLite is a file, so no container starts.
 * Specification: openspec/specs/meta/local-checks/spec.md (Database smoke tests run on request)
 */

import { Database } from "bun:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withSmokeProject } from "../test/db-smoke.js";
import { SqliteAdapter, type SqliteLayout } from "./sqlite.js";

describe("SqliteAdapter against files", () => {
  let root: string;

  /** The worktree layout: `<root>/_v-<slug>` per variant. */
  const layout = (slugs: string[] = []): SqliteLayout => ({
    directoryOf: (slug) => join(root, `_v-${slug}`),
    slugs: () => slugs,
  });

  beforeAll(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "variant-sqlite-smoke-")));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("creates a file the driver opens, lists the variant and destroys the file", async () => {
    const adapter = new SqliteAdapter({ type: "sqlite" }, layout(["demo-a"]));

    const file = await adapter.create("demo-a");
    expect(file).toBe(join(root, "_v-demo-a", ".cache", "variants", "demo-a.sqlite"));
    expect(existsSync(file)).toBe(true);
    const database = new Database(file);
    try {
      expect(database.query("SELECT 1 AS one").get()).toEqual({ one: 1 });
    } finally {
      database.close();
    }
    expect(await adapter.list()).toEqual(["demo-a"]);

    expect(await adapter.destroy("demo-a")).toBe(true);
    expect(existsSync(file)).toBe(false);
    expect(await adapter.list()).toEqual([]);
    expect(await adapter.destroy("demo-a")).toBe(false);
  });

  it("gives every slug its own file below an absolute directory", async () => {
    const database = join(root, "shared", "app.sqlite");
    const adapter = new SqliteAdapter({ type: "sqlite", database }, layout());

    expect(await adapter.create("demo-b")).toBe(join(root, "shared", "demo-b.sqlite"));
    expect(await adapter.create("main")).toBe(database);
    expect(await adapter.list()).toEqual(["demo-b"]);

    await adapter.destroy("demo-b");
    await adapter.destroy("main");
  });

  it("refuses a slug that would use the file of main", async () => {
    const adapter = new SqliteAdapter({ type: "sqlite", database: join(root, "clash", "demo.sqlite") }, layout());

    await expect(adapter.create("demo")).rejects.toThrow(/demo.*db\.database/);
    expect(existsSync(join(root, "clash", "demo.sqlite"))).toBe(false);
    expect(await adapter.create("demo-d")).toBe(join(root, "clash", "demo-d.sqlite"));
    await adapter.destroy("demo-d");
  });

  it("refuses db.multi, which needs PostgreSQL", () =>
    withSmokeProject("db:\n  type: sqlite\n  multi:\n    tenants: east,west\n", async ({ client }) => {
      expect(() => client()).toThrow(/db\.multi needs PostgreSQL, not sqlite/);
    }));
});
