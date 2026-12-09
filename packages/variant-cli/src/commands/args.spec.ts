import { describe, expect, it } from "bun:test";
import { type CommandDefinition, commands } from "variant-api/commands";
import { collectArgs } from "./args.js";

const definition = (name: string): CommandDefinition => {
  const found = commands.find((command) => command.name === name);
  if (!found) {
    throw new Error(`no command ${name}`);
  }
  return found;
};

describe("command line arguments", () => {
  it("passes the global slug and --detach to watch", () => {
    expect(collectArgs(definition("watch"), { detach: true }, "demo")).toEqual({ slug: "demo", detach: true });
  });

  it("passes the global slug to implode", () => {
    expect(collectArgs(definition("implode"), { force: true }, "demo")).toEqual({ slug: "demo", force: true });
  });

  it("ignores the global slug for a command that takes none", () => {
    expect(collectArgs(definition("list"), {}, "demo")).toEqual({});
    expect(collectArgs(definition("init"), {}, "demo")).toEqual({});
  });

  it("reads no slug from the flags", () => {
    expect(collectArgs(definition("watch"), { slug: "other" })).toEqual({});
  });

  it("passes branchRm yes and no and rejects other tokens", async () => {
    expect(collectArgs(definition("implode"), { branchRm: "yes" }, "demo")).toEqual({
      slug: "demo",
      branchRm: "yes",
    });
    expect(collectArgs(definition("implode"), { branchRm: "no" }, "demo")).toEqual({ slug: "demo", branchRm: "no" });
    expect(collectArgs(definition("implode"), {}, "demo")).toEqual({ slug: "demo" });
    expect(collectArgs(definition("implode"), { branchRm: "true" }, "demo")).toEqual({ slug: "demo", branchRm: "yes" });
    expect(collectArgs(definition("implode"), { branchRm: "1" }, "demo")).toEqual({ slug: "demo", branchRm: "yes" });
    expect(collectArgs(definition("implode"), { branchRm: "false" }, "demo")).toEqual({
      slug: "demo",
      branchRm: "no",
    });
    expect(collectArgs(definition("implode"), { branchRm: "0" }, "demo")).toEqual({ slug: "demo", branchRm: "no" });
    expect(collectArgs(definition("bootstrap"), { url: "u", miseTrust: "true" })).toEqual({
      url: "u",
      miseTrust: "yes",
    });
    expect(collectArgs(definition("bootstrap"), { url: "u", miseTrust: "0" })).toEqual({ url: "u", miseTrust: "no" });
    expect(() => collectArgs(definition("implode"), { branchRm: "maybe" }, "demo")).toThrow(/--branch-rm/);
    expect(() => collectArgs(definition("implode"), { branchRm: "maybe" }, "demo")).toThrow(/yes, no/);

    const seen: unknown[] = [];
    await definition("implode").execute(
      {
        implode: async (...args: unknown[]) => {
          seen.push(args);
          return {};
        },
      } as never,
      { slug: "demo", branchRm: "no", force: true },
    );
    expect(seen).toEqual([["demo", { force: true, branchRm: "no" }]]);
  });

  it("passes --verbose to provision", () => {
    expect(collectArgs(definition("provision"), { verbose: true })).toEqual({ verbose: true });
  });

  it("passes --pull-ff to create, provision, up, and watch", () => {
    for (const name of ["create", "provision", "up", "watch"]) {
      expect(collectArgs(definition(name), { pullFf: true }, "demo")).toEqual({ slug: "demo", pullFf: true });
      expect(definition(name).args.find((arg) => arg.name === "pullFf")?.short).toBeUndefined();
    }
    for (const name of ["down", "implode"]) {
      expect(definition(name).args.find((arg) => arg.name === "pullFf")).toBeUndefined();
    }
  });

  it("passes --mise-install to create, provision, and watch", () => {
    for (const name of ["create", "provision", "watch"]) {
      expect(collectArgs(definition(name), { miseInstall: "sync" }, "demo")).toEqual({
        slug: "demo",
        miseInstall: "sync",
      });
      expect(definition(name).args.find((arg) => arg.name === "miseInstall")?.short).toBeUndefined();
    }
    for (const name of ["up", "down", "implode", "config"]) {
      expect(definition(name).args.find((arg) => arg.name === "miseInstall")).toBeUndefined();
    }
  });

  it("leaves pullFf off the arguments when the flag is omitted", async () => {
    const seen: unknown[] = [];
    const client = {
      create: async (...args: unknown[]) => {
        seen.push(args);
        return {};
      },
    };
    await definition("create").execute(client as never, { slug: "demo" });
    expect(seen).toEqual([["demo", { miseInstall: "bg" }]]);
  });

  it("passes --from to create, provision, up, and watch", () => {
    for (const name of ["create", "provision", "up", "watch"]) {
      expect(collectArgs(definition(name), { from: "feat/other" }, "demo")).toEqual({
        slug: "demo",
        from: "feat/other",
      });
      expect(definition(name).args.find((arg) => arg.name === "from")?.short).toBeUndefined();
    }
  });

  it("forwards from from execute to the client", async () => {
    const seen: unknown[] = [];
    const record =
      (name: string) =>
      async (...args: unknown[]) => {
        seen.push([name, ...args]);
        return {};
      };
    const client = {
      create: record("create"),
      provision: record("provision"),
      up: record("up"),
      watch: record("watch"),
    };
    const args = { slug: "demo", from: "abc123" };
    for (const name of ["create", "provision", "up", "watch"] as const) {
      await definition(name).execute(client as never, args);
    }

    expect(seen).toEqual([
      ["create", "demo", { from: "abc123", miseInstall: "bg" }],
      ["provision", "demo", { from: "abc123", miseInstall: "sync" }],
      ["up", "demo", { from: "abc123" }],
      ["watch", "demo", { from: "abc123", miseInstall: "sync" }],
    ]);
  });

  it("leaves out flags that were not given", () => {
    expect(collectArgs(definition("watch"), { detach: undefined })).toEqual({});
  });
  it("passes the mandatory url of bootstrap and the options that were given", () => {
    expect(
      collectArgs(definition("bootstrap"), { url: "https://example.test/a.git", miseTrust: "yes" }, "demo"),
    ).toEqual({
      url: "https://example.test/a.git",
      miseTrust: "yes",
    });
  });

  it("fails before bootstrap runs when --url is missing or empty", () => {
    expect(() => collectArgs(definition("bootstrap"), {})).toThrow("--url is required");
    expect(() => collectArgs(definition("bootstrap"), { url: "" })).toThrow("--url is required");
    expect(() => collectArgs(definition("bootstrap"), { url: "  " })).toThrow("--url is required");
  });

  it("rejects --mise-trust values other than yes and no", () => {
    expect(() => collectArgs(definition("bootstrap"), { url: "u", miseTrust: "maybe" })).toThrow(
      /--mise-trust.*yes, no/,
    );
  });

  it("does not require a flag of a command that declares none", () => {
    expect(collectArgs(definition("init"), {})).toEqual({});
  });
});
