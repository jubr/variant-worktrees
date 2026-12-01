/**
 * Database smoke test: runs only with `bun run test:db`, against a PostgreSQL server in a container.
 * Specification: openspec/specs/meta/local-checks/spec.md (Database smoke tests run on request)
 */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { selectEngine, smokeImage, withSmokeProject } from "../test/db-smoke.js";
import { PostgresAdapter } from "./postgres.js";

describe("PostgresAdapter against a server", () => {
  let server: StartedPostgreSqlContainer;
  let adapter: PostgresAdapter;

  beforeAll(async () => {
    selectEngine();
    server = await new PostgreSqlContainer(smokeImage("postgres")).start();
    adapter = new PostgresAdapter({
      type: "postgres",
      host: server.getHost(),
      port: server.getPort(),
      user: server.getUsername(),
      password: server.getPassword(),
      database: server.getDatabase(),
    });
  });

  afterAll(async () => {
    await adapter?.close();
    await server?.stop();
  });

  it("reaches the server", async () => {
    await adapter.assertReachable();
  });

  it("creates the schema of a variant, lists it and destroys it", async () => {
    expect(await adapter.create("demo-a")).toBe("v_demo_a");
    expect(await adapter.list()).toContain("v_demo_a");

    expect(await adapter.destroy("demo-a")).toBe(true);
    expect(await adapter.list()).not.toContain("v_demo_a");
  });

  it("creates a schema that already exists without failing", async () => {
    await adapter.create("demo-b");
    await adapter.create("demo-b");
    expect(await adapter.list()).toContain("v_demo_b");
    await adapter.destroy("demo-b");
  });

  it("drops a schema that does not exist without failing", async () => {
    expect(await adapter.destroy("never-created")).toBe(true);
  });

  it("creates, matches and drops named schemas", async () => {
    await adapter.createSchema("v_tenant-east");
    await adapter.createSchema("v_tenant-west");
    expect((await adapter.matchingSchemas("v_tenant-")).sort()).toEqual(["v_tenant-east", "v_tenant-west"]);

    await adapter.dropSchema("v_tenant-east");
    await adapter.dropSchema("v_tenant-west");
    expect(await adapter.matchingSchemas("v_tenant-")).toEqual([]);
  });

  it("reads an underscore in a prefix literally", async () => {
    await adapter.createSchema("vXprefix");
    try {
      expect(await adapter.matchingSchemas("v_")).not.toContain("vXprefix");
    } finally {
      await adapter.dropSchema("vXprefix");
    }
  });

  it("does not list a schema that only looks like a variant", async () => {
    await adapter.createSchema("vXdecoy");
    try {
      await adapter.create("demo-c");
      const listed = await adapter.list();
      expect(listed).toContain("v_demo_c");
      expect(listed).not.toContain("vXdecoy");
    } finally {
      await adapter.destroy("demo-c");
      await adapter.dropSchema("vXdecoy");
    }
  });

  describe("db.multi", () => {
    const projectYaml = (tenants: string): string =>
      [
        "db:",
        "  type: postgres",
        `  host: ${server.getHost()}`,
        `  port: ${server.getPort()}`,
        `  user: ${server.getUsername()}`,
        `  password: ${server.getPassword()}`,
        `  database: ${server.getDatabase()}`,
        "  multi:",
        `    tenants: ${tenants}`,
        "variant: {}",
        "",
      ].join("\n");

    it("provisions one schema per tenant and deprovision drops them with the leftovers of the prefix", () =>
      withSmokeProject(projectYaml("east,west"), async ({ client }) => {
        await adapter.createSchema("v_other-east");
        const variants = client();
        try {
          await variants.provision("demo");
          expect((await adapter.matchingSchemas("v_demo-")).sort()).toEqual(["v_demo-east", "v_demo-west"]);

          await variants.provision("demo");
          expect((await adapter.matchingSchemas("v_demo-")).sort()).toEqual(["v_demo-east", "v_demo-west"]);

          await adapter.createSchema("v_demo-old");
          await variants.deprovision("demo");
          expect(await adapter.matchingSchemas("v_demo-")).toEqual([]);
          expect(await adapter.matchingSchemas("v_other-")).toEqual(["v_other-east"]);
        } finally {
          await adapter.dropSchema("v_other-east");
        }
      }));
  });
});
