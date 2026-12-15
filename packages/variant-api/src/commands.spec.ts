import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { COMMAND_SECTIONS, type CommandDefinition, commands, LEVELS, LIFECYCLE_COMMANDS } from "./commands.js";
import type { VariantClient } from "./types.js";

const definition = (name: string): CommandDefinition => {
  const found = commands.find((command) => command.name === name);
  if (!found) {
    throw new Error(`no command ${name}`);
  }
  return found;
};

/** A client whose methods record how they were called. */
const recordingClient = (): { client: VariantClient; calls: [string, ...unknown[]][] } => {
  const calls: [string, ...unknown[]][] = [];
  const client = new Proxy({} as Record<string, unknown>, {
    get:
      (_target, name: string) =>
      (...args: unknown[]) => {
        calls.push([name, ...args]);
        return Promise.resolve({ slug: args[0] });
      },
  }) as unknown as VariantClient;
  return { client, calls };
};

describe("socket command names", () => {
  it("lists the lifecycle commands the socket refuses and the shared levels", () => {
    expect([...LIFECYCLE_COMMANDS]).toEqual([
      "config",
      "create",
      "list",
      "provision",
      "up",
      "down",
      "watch",
      "implode",
    ]);
    expect([...LEVELS]).toEqual(["trace", "debug", "info", "warn", "error"]);
  });
});

describe("command sections", () => {
  it("names the sections the documentation lists commands under", () => {
    expect([...COMMAND_SECTIONS]).toEqual(["basic", "lifecycle", "cli"]);
  });

  it("puts bootstrap, init, config, list and status in basic and the flow of steps in lifecycle", () => {
    const names = (section: string) => commands.filter((command) => command.section === section).map((c) => c.name);

    expect(names("basic")).toEqual(["bootstrap", "init", "config", "list", "status"]);
    expect(names("lifecycle")).toEqual(["create", "provision", "up", "watch", "down", "deprovision", "implode"]);
    expect(commands.every((command) => command.section === "basic" || command.section === "lifecycle")).toBe(true);
  });
});

describe("onWorktree hook", () => {
  const hook = (): void => undefined;

  it("passes through the args of create, provision, up and watch like onStarted", async () => {
    for (const name of ["create", "provision", "up", "watch"]) {
      const { client, calls } = recordingClient();

      await definition(name).execute(client, { slug: "demo", onWorktree: hook });

      expect(calls[0]?.[2]).toMatchObject({ onWorktree: hook });
    }
  });

  it("is no declared argument, so MCP tools and webview forms never offer it", () => {
    for (const command of commands) {
      expect(command.args.map((arg) => arg.name)).not.toContain("onWorktree");
    }
  });

  it("is left out of the options when the args do not carry a function", async () => {
    const { client, calls } = recordingClient();

    await definition("create").execute(client, { slug: "demo", onWorktree: "yes" });

    expect(calls[0]?.[2]).not.toHaveProperty("onWorktree");
  });
});

describe("command registry", () => {
  it("contains the lifecycle, runtime and config commands and no destroy or switch", () => {
    expect(commands.map((command) => command.name)).toEqual([
      "bootstrap",
      "init",
      "config",
      "create",
      "list",
      "status",
      "provision",
      "up",
      "watch",
      "down",
      "deprovision",
      "implode",
    ]);
    expect(commands.some((command) => String(command.name) === "destroy")).toBe(false);
    expect(commands.some((command) => String(command.name) === "switch")).toBe(false);
  });

  it("declares an optional short slug flag for slug commands", () => {
    for (const command of commands.filter(
      (entry) =>
        entry.name !== "bootstrap" && entry.name !== "init" && entry.name !== "config" && entry.name !== "list",
    )) {
      expect(command.args[0]).toMatchObject({
        name: "slug",
        required: false,
        short: "s",
      });
    }
  });

  it("gives every command but bootstrap and init an optional boolean verbose argument", () => {
    for (const command of commands.filter((entry) => entry.name !== "bootstrap" && entry.name !== "init")) {
      expect(command.args).toContainEqual(
        expect.objectContaining({ name: "verbose", type: "boolean", required: false }),
      );
    }
  });

  it("gives watch a detach argument and implode a force argument", () => {
    expect(definition("watch").args).toContainEqual(expect.objectContaining({ name: "detach", type: "boolean" }));
    expect(definition("watch").args).toContainEqual(expect.objectContaining({ name: "reprovision", type: "boolean" }));
    expect(definition("deprovision").args[0]).toMatchObject({ name: "slug", required: false });
    expect(definition("implode").args).toContainEqual(expect.objectContaining({ name: "force", type: "boolean" }));
  });

  it("declares bootstrap with a required url, the layout options, the trust choice and the options of init", () => {
    const args = definition("bootstrap").args;

    expect(args.map((arg) => arg.name)).toEqual([
      "url",
      "branch",
      "root",
      "mainDir",
      "abbr",
      "symlinks",
      "miseTrust",
      "prefix",
      "variantsYaml",
      "gitignore",
      "miseVariant",
      "force",
    ]);
    expect(args[0]).toMatchObject({ name: "url", type: "string", required: true });
    expect(args.slice(1).every((arg) => !arg.required)).toBe(true);
    expect(args.find((arg) => arg.name === "miseTrust")).toMatchObject({ type: "choice", values: ["yes", "no"] });
    for (const name of ["variantsYaml", "gitignore", "miseVariant"]) {
      expect(args.find((arg) => arg.name === name)).toMatchObject({ type: "choice", values: ["yes", "no"] });
    }
    expect(
      definition("init")
        .args.map((arg) => arg.name)
        .slice(-5),
    ).toEqual(["prefix", "variantsYaml", "gitignore", "miseVariant", "force"]);
    expect(args.some((arg) => arg.short !== undefined)).toBe(false);
    expect(args.map((arg) => arg.name)).not.toContain("slug");
  });

  it("hands the given arguments of bootstrap to the client and leaves out the rest", async () => {
    const { client, calls } = recordingClient();

    await definition("bootstrap").execute(client, { url: "https://example.test/a.git" });
    await definition("bootstrap").execute(client, {
      url: "https://example.test/a.git",
      branch: "dev",
      root: "r",
      mainDir: "m",
      abbr: "ab",
      symlinks: "AGENTS.md",
      miseTrust: "yes",
      prefix: "wt-",
      variantsYaml: "no",
      gitignore: "yes",
      miseVariant: "no",
      force: true,
    });

    expect(calls).toEqual([
      ["bootstrap", { url: "https://example.test/a.git" }],
      [
        "bootstrap",
        {
          url: "https://example.test/a.git",
          branch: "dev",
          root: "r",
          mainDir: "m",
          abbr: "ab",
          symlinks: "AGENTS.md",
          miseTrust: "yes",
          prefix: "wt-",
          file: false,
          gitignore: true,
          mise: false,
          force: true,
        },
      ],
    ]);
  });

  it("hands the progress callback of bootstrap to the client", async () => {
    const { client, calls } = recordingClient();
    const onProgress = () => {};

    await definition("bootstrap").execute(client, { url: "https://example.test/a.git", onProgress });

    expect(calls).toEqual([["bootstrap", { url: "https://example.test/a.git", onProgress }]]);
  });

  it("declares init with bootstrap, symlinks, mainDir and miseTrust and no short flags", () => {
    const args = definition("init").args;

    expect(args.map((arg) => arg.name)).toEqual([
      "bootstrap",
      "symlinks",
      "mainDir",
      "miseTrust",
      "prefix",
      "variantsYaml",
      "gitignore",
      "miseVariant",
      "force",
    ]);
    expect(args.every((arg) => !arg.required && arg.short === undefined)).toBe(true);
    expect(args.find((arg) => arg.name === "bootstrap")).toMatchObject({ type: "choice", values: ["yes", "no"] });
    expect(args.find((arg) => arg.name === "miseTrust")).toMatchObject({ type: "choice", values: ["yes", "no"] });
    expect(args.find((arg) => arg.name === "symlinks")).toMatchObject({ type: "string" });
    expect(args.find((arg) => arg.name === "mainDir")).toMatchObject({ type: "string" });
    for (const name of ["variantsYaml", "gitignore", "miseVariant"]) {
      expect(args.find((arg) => arg.name === name)).toMatchObject({ type: "choice", values: ["yes", "no"] });
    }
  });

  it("hands bootstrap layout arguments to init and refuses them without bootstrap yes", async () => {
    const { client, calls } = recordingClient();

    await definition("init").execute(client, {});
    await definition("init").execute(client, { bootstrap: "yes" });
    await definition("init").execute(client, {
      bootstrap: "yes",
      symlinks: "AGENTS.md",
      mainDir: "api",
      miseTrust: "no",
      prefix: "wt-",
    });

    expect(calls).toEqual([
      ["init", {}],
      ["init", { bootstrap: "yes" }],
      ["init", { bootstrap: "yes", symlinks: "AGENTS.md", mainDir: "api", miseTrust: "no", prefix: "wt-" }],
    ]);

    const refused = recordingClient();
    for (const args of [
      { symlinks: "AGENTS.md" },
      { mainDir: "api" },
      { miseTrust: "yes" },
      { bootstrap: "no", symlinks: "" },
    ]) {
      await expect(definition("init").execute(refused.client, args)).rejects.toThrow(/--bootstrap=yes/);
    }
    expect(refused.calls).toEqual([]);
  });

  it("routes list through the client with the verbose option", async () => {
    const { client, calls } = recordingClient();

    await definition("list").execute(client, {});
    await definition("list").execute(client, { verbose: true });

    expect(calls).toEqual([
      ["list", {}],
      ["list", { verbose: true }],
    ]);
  });

  it("routes status through the client with the slug", async () => {
    const { client, calls } = recordingClient();

    await definition("status").execute(client, { slug: "demo" });

    expect(calls).toEqual([["status", "demo"]]);
  });

  it("routes create through the client", async () => {
    const client = {
      create: (slug?: string) => Promise.resolve({ slug }),
    } as unknown as VariantClient;
    const result = await commands
      .find((command) => command.name === "create")
      ?.execute(client, { slug: "test-feature" });
    expect(result).toEqual({ slug: "test-feature" });
  });

  it("hands the options of each command to the client method of the same name", async () => {
    const { client, calls } = recordingClient();

    await definition("watch").execute(client, { slug: "demo", detach: true });
    await definition("implode").execute(client, { slug: "demo", force: true });
    await definition("provision").execute(client, { slug: "demo", verbose: true });
    await definition("up").execute(client, { slug: "demo", verbose: true });
    await definition("down").execute(client, { slug: "demo" });

    expect(calls).toEqual([
      ["watch", "demo", { detach: true, miseInstall: "sync" }],
      ["implode", "demo", { force: true }],
      ["provision", "demo", { miseInstall: "sync", verbose: true }],
      ["up", "demo", { verbose: true }],
      ["down", "demo"],
    ]);
  });

  it("always detaches watch for MCP", () => {
    expect(definition("watch").mcpFixed).toEqual({ detach: true });
  });

  it("keeps lifecycle commands off the editor socket", () => {
    const libraryAndCli = [
      new URL("./commands.ts", import.meta.url),
      new URL("./index.ts", import.meta.url),
      new URL(import.meta.resolve("variant-cli/bundle")),
    ]
      .map((url) => readFileSync(url, "utf8"))
      .join("\n");

    expect(libraryAndCli).not.toContain("variant-ipc");

    const mcp = readFileSync(new URL(import.meta.resolve("variant-mcp/bundle")), "utf8");
    const chatEmojiImport = 'import { requestChatEmoji } from "variant-ipc";';
    expect(mcp).toContain(chatEmojiImport);
    expect(mcp.replace(chatEmojiImport, "")).not.toContain("variant-ipc");
  });
});
