/**
 * Database smoke test: runs only with `bun run test:db`, against a MariaDB server in a container (the `mysql` adapter type covers MariaDB).
 * Specification: openspec/specs/meta/local-checks/spec.md (Database smoke tests run on request)
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { MariaDbContainer, type StartedMariaDbContainer } from "@testcontainers/mariadb";
import { createPool, type Pool } from "mysql2/promise";
import { selectEngine, smokeImage, withSmokeProject } from "../test/db-smoke.js";
import { MysqlAdapter } from "./mysql.js";

describe("MysqlAdapter against a MariaDB server", () => {
  let server: StartedMariaDbContainer;
  let adapter: MysqlAdapter;
  let admin: Pool;

  const databases = async (): Promise<string[]> => {
    const [rows] = await admin.query("SHOW DATABASES");
    return (rows as Array<{ Database: string }>).map((row) => row.Database);
  };

  beforeAll(async () => {
    selectEngine();
    server = await new MariaDbContainer(smokeImage("mariadb")).start();
    const connection = {
      host: server.getHost(),
      port: server.getPort(),
      user: "root",
      password: server.getRootPassword(),
    };
    admin = createPool(connection);
    adapter = new MysqlAdapter({ type: "mysql", ...connection, database: "proj__${schema}" });
  });

  afterAll(async () => {
    await adapter?.close();
    await admin?.end();
    await server?.stop();
  });

  it("reaches the server", async () => {
    await adapter.assertReachable();
  });

  it("creates the database of a variant, lists its schema and destroys it", async () => {
    expect(await adapter.create("demo-a")).toBe("proj__v_demo_a");
    expect(await databases()).toContain("proj__v_demo_a");
    expect(await adapter.list()).toContain("v_demo_a");

    expect(await adapter.destroy("demo-a")).toBe(true);
    expect(await databases()).not.toContain("proj__v_demo_a");
    expect(await adapter.list()).not.toContain("v_demo_a");
  });

  it("creates a database that already exists without failing", async () => {
    await adapter.create("demo-b");
    await adapter.create("demo-b");
    expect(await adapter.list()).toContain("v_demo_b");
    await adapter.destroy("demo-b");
  });

  it("drops a database that does not exist without failing", async () => {
    expect(await adapter.destroy("never-created")).toBe(true);
  });

  it("does not list a database that only looks like a variant's", async () => {
    // matches `proj__v_%` only when `_` is a wildcard
    await admin.query("CREATE DATABASE `projXXv_decoy`");
    try {
      await adapter.create("demo-c");
      const listed = await adapter.list();
      expect(listed).toContain("v_demo_c");
      expect(listed).not.toContain("v_decoy");
    } finally {
      await adapter.destroy("demo-c");
      await admin.query("DROP DATABASE `projXXv_decoy`");
    }
  });

  it("refuses db.multi, which needs PostgreSQL, although the server answers", () =>
    withSmokeProject(
      [
        "db:",
        "  type: mysql",
        `  host: ${server.getHost()}`,
        `  port: ${server.getPort()}`,
        "  user: root",
        `  password: ${server.getRootPassword()}`,
        "  multi:",
        "    tenants: east,west",
        "variant: {}",
        "",
      ].join("\n"),
      async ({ client }) => {
        await adapter.assertReachable();
        expect(() => client()).toThrow(/db\.multi needs PostgreSQL, not mysql/);
      },
    ));
});
