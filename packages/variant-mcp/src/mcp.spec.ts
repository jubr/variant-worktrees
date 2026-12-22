import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readRuntime } from "variant-config";
import { createListener, type IpcRequest, socketPaths } from "variant-ipc";
import { LogLevel } from "variant-log";
import { loggingData } from "./logging-data.ts";

interface McpResult {
  lines: string[];
  exitCode: number;
}

const tempDirectory = (): string => mkdtempSync(join("/tmp", "variant-mcp-"));

/** Outside the known temporary directories, so a log stays at the level the call site asked for. */
const loudParent = (): string => {
  const parent = join(homedir(), ".cache", "variant-loud");
  mkdirSync(parent, { recursive: true });
  return parent;
};

const configFile = (directory: string, seed = false): string => {
  const path = join(directory, "variants.yaml");
  writeFileSync(path, `db:\n  type: sqlite\n${seed ? 'variant:\n  steps:\n    seed: { cmd: "printf seeded" }\n' : ""}`);
  return path;
};

interface McpOptions {
  /** The working directory of the server; the package directory by default. */
  cwd?: string;
  env?: Record<string, string>;
}

function mcp(messages: object[], configPath: string, options: McpOptions = {}): Promise<McpResult> {
  const input = `${messages.map((message) => JSON.stringify(message)).join("\n")}\n`;
  return new Promise((resolve) => {
    const proc = Bun.spawn(["bun", "run", `${import.meta.dir}/../src/mcp.ts`, "--config", configPath], {
      cwd: options.cwd ?? `${import.meta.dir}/..`,
      env: { ...process.env, VARIANT_WORKTREE: "0", ...options.env },
      stdin: new Blob([input]),
      stdout: "pipe",
      stderr: "pipe",
    });
    proc.exited.then(async (exitCode) => {
      const stdout = await new Response(proc.stdout).text();
      resolve({ lines: stdout.trim().split("\n").filter(Boolean), exitCode });
    });
  });
}

function initMessages(): object[] {
  return [
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      },
    },
    { jsonrpc: "2.0", method: "notifications/initialized" },
  ];
}

describe("MCP server", () => {
  it("variant_init writes into the working directory and offers its steps as inputs", async () => {
    const directory = tempDirectory();
    try {
      const { lines } = await mcp(
        [
          ...initMessages(),
          { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: "variant_init", arguments: { prefix: "wt-", miseVariant: "no" } },
          },
        ],
        join(directory, "none.yaml"),
        { cwd: directory },
      );
      const tools = JSON.parse(lines[1] ?? "{}").result.tools as {
        name: string;
        inputSchema: { properties: object };
      }[];
      const init = tools.find((tool) => tool.name === "variant_init") as {
        inputSchema: { properties: object; required?: string[] };
      };
      expect(Object.keys(init?.inputSchema.properties ?? {})).toEqual([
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
      expect(init?.inputSchema.required ?? []).toEqual([]);
      expect(init?.inputSchema.properties).toMatchObject({
        bootstrap: { enum: ["yes", "no"] },
        miseTrust: { enum: ["yes", "no"] },
        variantsYaml: { enum: ["yes", "no"] },
        gitignore: { enum: ["yes", "no"] },
        miseVariant: { enum: ["yes", "no"] },
      });
      const result = JSON.parse(JSON.parse(lines[2] ?? "{}").result.content[0].text);
      expect(result).toMatchObject({ directory: realpathSync(directory), prefix: "wt-", mise: { status: "skipped" } });
      expect(readFileSync(join(directory, "variants.yaml"), "utf8")).toContain("prefix: wt-");
      expect(readFileSync(join(directory, ".gitignore"), "utf8")).toBe("wt-*\n");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("variant_bootstrap requires the url and offers the other options as inputs", async () => {
    const directory = tempDirectory();
    try {
      const { lines } = await mcp(
        [
          ...initMessages(),
          { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: "variant_bootstrap", arguments: { abbr: "sa" } },
          },
        ],
        join(directory, "none.yaml"),
        { cwd: directory },
      );
      const tools = JSON.parse(lines[1] ?? "{}").result.tools as {
        name: string;
        inputSchema: { properties: object; required?: string[] };
      }[];
      const bootstrap = tools.find((tool) => tool.name === "variant_bootstrap");
      expect(Object.keys(bootstrap?.inputSchema.properties ?? {})).toEqual([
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
      expect(bootstrap?.inputSchema.required).toEqual(["url"]);
      expect(JSON.stringify(bootstrap?.inputSchema.properties)).toContain('"yes"');
      const failure = JSON.parse(lines[2] ?? "{}").result;
      expect(failure.isError).toBe(true);
      expect(JSON.stringify(failure.content)).toContain("url");
      expect(readdirSync(directory)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("lists lifecycle tools without variant_free", async () => {
    const directory = tempDirectory();
    try {
      const { lines } = await mcp(
        [...initMessages(), { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }],
        configFile(directory),
      );
      const response = JSON.parse(lines.at(-1) ?? "{}");
      const names = response.result.tools.map((tool: { name: string }) => tool.name);
      expect(names).toEqual([
        "variant_bootstrap",
        "variant_init",
        "variant_config",
        "variant_create",
        "variant_list",
        "variant_status",
        "variant_provision",
        "variant_up",
        "variant_watch",
        "variant_down",
        "variant_deprovision",
        "variant_implode",
        "variant_chat_phase",
      ]);
      expect(names).not.toContain("variant_free");
      expect(names).not.toContain("variant_destroy");
      expect(names).not.toContain("variant_switch");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("creates, lists, and implodes a variant through MCP", async () => {
    const directory = realpathSync(tempDirectory());
    const configPath = configFile(directory);
    execFileSync("git", ["init", "-q", "-b", "main", directory]);
    execFileSync("git", ["-C", directory, "config", "user.email", "variant@example.test"]);
    execFileSync("git", ["-C", directory, "config", "user.name", "Variant Tests"]);
    execFileSync("git", ["-C", directory, "add", "variants.yaml"]);
    execFileSync("git", ["-C", directory, "commit", "-q", "-m", "initial"]);
    const options = { cwd: directory, env: { VARIANT_WORKTREE: "1" } };
    try {
      const create = await mcp(
        [
          ...initMessages(),
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: "variant_create", arguments: { slug: "test-feature" } },
          },
        ],
        configPath,
        options,
      );
      expect(JSON.parse(create.lines.at(-1) ?? "{}").result.isError).not.toBe(true);

      const list = await mcp(
        [
          ...initMessages(),
          { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "variant_list", arguments: {} } },
        ],
        configPath,
        options,
      );
      expect(JSON.parse(list.lines.at(-1) ?? "{}").result.content[0].text).toContain("test-feature");

      const implode = await mcp(
        [
          ...initMessages(),
          {
            jsonrpc: "2.0",
            id: 5,
            method: "tools/call",
            params: { name: "variant_implode", arguments: { slug: "test-feature" } },
          },
        ],
        configPath,
        options,
      );
      expect(JSON.parse(implode.lines.at(-1) ?? "{}").result.isError).not.toBe(true);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("runs configured provision commands", async () => {
    const directory = tempDirectory();
    const configPath = configFile(directory, true);
    try {
      const result = await mcp(
        [
          ...initMessages(),
          {
            jsonrpc: "2.0",
            id: 6,
            method: "tools/call",
            params: { name: "variant_provision", arguments: { slug: "test-feature" } },
          },
        ],
        configPath,
      );
      const response = JSON.parse(result.lines.at(-1) ?? "{}");
      expect(response.result.content[0].text).toContain("seeded");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("takes detach away from variant_watch and offers force on variant_implode", async () => {
    const directory = tempDirectory();
    try {
      const { lines } = await mcp(
        [...initMessages(), { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }],
        configFile(directory),
      );
      const tools = JSON.parse(lines.at(-1) ?? "{}").result.tools as {
        name: string;
        inputSchema: { properties: Record<string, unknown> };
      }[];
      const properties = (name: string) =>
        Object.keys(tools.find((tool) => tool.name === name)?.inputSchema.properties ?? {});

      expect(properties("variant_create")).toEqual(["slug", "from", "pullFf", "miseInstall", "verbose"]);
      expect(properties("variant_provision")).toEqual(["slug", "from", "pullFf", "miseInstall", "verbose"]);
      expect(properties("variant_up")).toEqual(["slug", "from", "pullFf", "verbose"]);
      expect(properties("variant_watch")).toEqual(["slug", "from", "pullFf", "miseInstall", "reprovision", "verbose"]);
      expect(properties("variant_down")).not.toContain("from");
      expect(properties("variant_down")).not.toContain("pullFf");
      expect(properties("variant_down")).not.toContain("miseInstall");
      expect(properties("variant_up")).not.toContain("miseInstall");
      expect(properties("variant_implode")).not.toContain("from");
      expect(properties("variant_implode")).not.toContain("pullFf");
      expect(properties("variant_implode")).not.toContain("miseInstall");
      expect(properties("variant_implode")).toContain("force");
      expect(properties("variant_implode")).toContain("branchRm");
      const implode = tools.find((tool) => tool.name === "variant_implode");
      expect(implode?.inputSchema.properties.branchRm).toMatchObject({ enum: ["yes", "no"] });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("starts the new branch at from", async () => {
    const parent = realpathSync(mkdtempSync(join("/tmp", "variant-mcp-from-")));
    const repo = join(parent, "repo");
    const git = (...args: string[]): string => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      git("config", "user.email", "variant@example.test");
      git("config", "user.name", "Variant Tests");
      writeFileSync(join(repo, "README.md"), "test\n");
      git("add", "README.md");
      git("commit", "-q", "-m", "initial");
      git("switch", "-q", "-c", "side");
      writeFileSync(join(repo, "side.txt"), "side\n");
      git("add", "side.txt");
      git("commit", "-q", "-m", "side work");
      const side = git("rev-parse", "HEAD");
      git("switch", "-q", "main");

      const result = await mcp(
        [
          ...initMessages(),
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: "variant_create", arguments: { slug: "add-auth", from: side } },
          },
        ],
        configFile(repo),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      const response = JSON.parse(result.lines.at(-1) ?? "{}");

      expect(response.result.isError).not.toBe(true);
      expect(
        execFileSync("git", ["-C", join(repo, "_v-add-auth"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      ).toBe(side);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("fast-forwards the start branch when pullFf is set", async () => {
    const parent = realpathSync(mkdtempSync(join("/tmp", "variant-mcp-pull-ff-")));
    const origin = join(parent, "origin.git");
    const repo = join(parent, "repo");
    const git = (...args: string[]): string => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      git("config", "user.email", "variant@example.test");
      git("config", "user.name", "Variant Tests");
      writeFileSync(join(repo, "README.md"), "test\n");
      git("add", "README.md");
      git("commit", "-q", "-m", "initial");
      execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin]);
      git("remote", "add", "origin", origin);
      git("push", "-q", "-u", "origin", "main");
      const ahead = join(parent, "ahead");
      execFileSync("git", ["clone", "-q", origin, ahead]);
      execFileSync("git", ["-C", ahead, "config", "user.email", "variant@example.test"]);
      execFileSync("git", ["-C", ahead, "config", "user.name", "Variant Tests"]);
      writeFileSync(join(ahead, "ahead.txt"), "remote\n");
      execFileSync("git", ["-C", ahead, "add", "ahead.txt"]);
      execFileSync("git", ["-C", ahead, "commit", "-q", "-m", "ahead"]);
      execFileSync("git", ["-C", ahead, "push", "-q", "origin", "main"]);

      const result = await mcp(
        [
          ...initMessages(),
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: "variant_create", arguments: { slug: "add-auth", pullFf: true } },
          },
        ],
        configFile(repo),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      const response = JSON.parse(result.lines.at(-1) ?? "{}");

      expect(response.result.isError).not.toBe(true);
      expect(git("rev-parse", "HEAD")).toBe(
        execFileSync("git", ["-C", origin, "rev-parse", "main"], { encoding: "utf8" }).trim(),
      );
      expect(
        execFileSync("git", ["-C", join(repo, "_v-add-auth"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      ).toBe(git("rev-parse", "HEAD"));
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("rejects pullFf on down and implode", async () => {
    const directory = tempDirectory();
    try {
      for (const name of ["variant_down", "variant_implode"]) {
        const result = await mcp(
          [
            ...initMessages(),
            { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: { pullFf: true } } },
          ],
          configFile(directory),
        );
        const response = JSON.parse(result.lines.at(-1) ?? "{}");
        const rejected = response.error !== undefined || response.result?.isError === true;
        expect(rejected).toBe(true);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("returns from variant_create while a background install is still running", async () => {
    const parent = realpathSync(mkdtempSync(join("/tmp", "variant-mcp-mise-")));
    const repo = join(parent, "repo");
    const marker = join(parent, "finished");
    const log = join(parent, "calls");
    const binary = join(parent, "mise");
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      execFileSync("git", ["-C", repo, "config", "user.email", "variant@example.test"]);
      execFileSync("git", ["-C", repo, "config", "user.name", "Variant Tests"]);
      writeFileSync(join(repo, "README.md"), "test\n");
      writeFileSync(join(repo, "mise.toml"), "[tools]\n");
      execFileSync("git", ["-C", repo, "add", "README.md", "mise.toml"]);
      execFileSync("git", ["-C", repo, "commit", "-q", "-m", "initial"]);
      writeFileSync(log, "");
      writeFileSync(
        binary,
        `#!/bin/sh\necho "$*" >> "${log}"\ncase "$3" in install) sleep 0.3; echo done > "${marker}";; esac\nexit 0\n`,
      );
      chmodSync(binary, 0o755);
      writeFileSync(join(repo, "variants.yaml"), `db:\n  type: sqlite\nvariant:\n  mise:\n    binPath: ${binary}\n`);

      const result = await mcp(
        [...initMessages(), call(3, "variant_create", { slug: "add-auth" })],
        join(repo, "variants.yaml"),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      const response = JSON.parse(result.lines.at(-1) ?? "{}");

      expect(response.result?.isError).not.toBe(true);
      expect(existsSync(marker)).toBe(false);
      const deadline = Date.now() + 3000;
      while (!existsSync(marker) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(existsSync(marker)).toBe(true);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("skips Mise when miseInstall is no and fails later before a worktree", async () => {
    const parent = realpathSync(mkdtempSync(join("/tmp", "variant-mcp-mise-")));
    const repo = join(parent, "repo");
    const log = join(parent, "calls");
    const binary = join(parent, "mise");
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      execFileSync("git", ["-C", repo, "config", "user.email", "variant@example.test"]);
      execFileSync("git", ["-C", repo, "config", "user.name", "Variant Tests"]);
      writeFileSync(join(repo, "mise.toml"), "[tools]\n");
      execFileSync("git", ["-C", repo, "add", "mise.toml"]);
      execFileSync("git", ["-C", repo, "commit", "-q", "--allow-empty", "-m", "initial"]);
      writeFileSync(binary, '#!/bin/sh\necho "$3" >> "$LOG"\nexit 0\n'.replace("$LOG", log));
      chmodSync(binary, 0o755);
      writeFileSync(log, "");
      writeFileSync(join(repo, "variants.yaml"), `db:\n  type: sqlite\nvariant:\n  mise:\n    binPath: ${binary}\n`);
      const skipped = await mcp(
        [...initMessages(), call(3, "variant_create", { slug: "quiet", miseInstall: "no" })],
        join(repo, "variants.yaml"),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      expect(JSON.parse(skipped.lines.at(-1) ?? "{}").result?.isError).not.toBe(true);
      expect(readFileSync(log, "utf8")).toBe("");

      const invalid = await mcp(
        [...initMessages(), call(3, "variant_create", { slug: "demo", miseInstall: "later" })],
        join(repo, "variants.yaml"),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      const response = JSON.parse(invalid.lines.at(-1) ?? "{}");
      const rejected = response.error !== undefined || response.result?.isError === true;
      expect(rejected).toBe(true);
      expect(existsSync(join(repo, "_v-demo"))).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("waits for a sync provision and accepts no on watch", async () => {
    const parent = realpathSync(mkdtempSync(join("/tmp", "variant-mcp-mise-")));
    const repo = join(parent, "repo");
    const log = join(parent, "calls");
    const binary = join(parent, "mise");
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      execFileSync("git", ["-C", repo, "config", "user.email", "variant@example.test"]);
      execFileSync("git", ["-C", repo, "config", "user.name", "Variant Tests"]);
      writeFileSync(join(repo, "mise.toml"), "[tools]\n");
      execFileSync("git", ["-C", repo, "add", "mise.toml"]);
      execFileSync("git", ["-C", repo, "commit", "-q", "--allow-empty", "-m", "initial"]);
      writeFileSync(binary, `#!/bin/sh\necho "$3" >> "${log}"\nexit 0\n`);
      chmodSync(binary, 0o755);
      writeFileSync(log, "");
      writeFileSync(
        join(repo, "variants.yaml"),
        `db:\n  type: sqlite\nvariant:\n  mise:\n    binPath: ${binary}\n  watches:\n    be:\n      kind: nestjs\n      dir: .\n      watch: exit 0\n`,
      );
      const provisioned = await mcp(
        [...initMessages(), call(3, "variant_provision", { slug: "add-auth", miseInstall: "sync" })],
        join(repo, "variants.yaml"),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      expect(JSON.parse(provisioned.lines.at(-1) ?? "{}").result?.isError).not.toBe(true);
      const calls = readFileSync(log, "utf8");
      expect(calls.indexOf("trust")).toBeGreaterThanOrEqual(0);
      expect(calls.indexOf("trust")).toBeLessThan(calls.indexOf("install"));

      writeFileSync(log, "");
      const watched = await mcp(
        [...initMessages(), call(3, "variant_watch", { slug: "watched", miseInstall: "no" })],
        join(repo, "variants.yaml"),
        { cwd: repo, env: { VARIANT_WORKTREE: "1" } },
      );
      expect(JSON.parse(watched.lines.at(-1) ?? "{}").result?.isError).not.toBe(true);
      expect(readFileSync(log, "utf8")).toBe("");
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("rejects miseInstall on up, down, and implode", async () => {
    const directory = tempDirectory();
    try {
      for (const name of ["variant_up", "variant_down", "variant_implode"]) {
        const result = await mcp([...initMessages(), call(3, name, { miseInstall: "no" })], configFile(directory));
        const response = JSON.parse(result.lines.at(-1) ?? "{}");
        const rejected = response.error !== undefined || response.result?.isError === true;
        expect(rejected).toBe(true);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

const call = (id: number, name: string, args: object = {}): object => ({
  jsonrpc: "2.0",
  id,
  method: "tools/call",
  params: { name, arguments: args },
});

const answer = (result: McpResult, id: number): { isError?: boolean; text: string } => {
  const response = result.lines.map((line) => JSON.parse(line)).find((message) => message.id === id);
  return { isError: response.result.isError, text: response.result.content[0].text };
};

describe("MCP runtime tools", () => {
  it("variant_up starts the containers and reports mode, target, ports, URLs and container names", async () => {
    const directory = realpathSync(tempDirectory());
    try {
      mkdirSync(join(directory, "be"));
      mkdirSync(join(directory, "bin"));
      writeFileSync(
        join(directory, "bin", "docker"),
        '#!/bin/sh\nif [ "$1" = inspect ]; then exit 1; fi\nif [ "$1" = network ] && [ "$2" = inspect ]; then exit 1; fi\nexit 0\n',
      );
      chmodSync(join(directory, "bin", "docker"), 0o755);
      const configPath = join(directory, "variants.yaml");
      writeFileSync(
        configPath,
        [
          "db:",
          "  type: sqlite",
          "variant:",
          "  open: false",
          "  supervise: { startDelaySeconds: 0 }",
          "  watches:",
          "    be:",
          "      kind: nestjs",
          "      dir: be",
          "      url: http://${slug}.vw.localhost:${port}",
          "      container: { dockerfile: be/Dockerfile, internalPort: 3000 }",
          "",
        ].join("\n"),
      );

      const result = await mcp([...initMessages(), call(3, "variant_up", { slug: "test-feature" })], configPath, {
        cwd: directory,
        env: { PATH: `${join(directory, "bin")}:${process.env.PATH}` },
      });

      const { isError, text } = answer(result, 3);
      expect(isError).not.toBe(true);
      const up = JSON.parse(text);
      expect(up).toMatchObject({ slug: "test-feature", mode: "up", worktree: directory });
      expect(up.target).toContain("test-feature");
      expect(up.watches.be).toEqual({
        port: expect.any(Number),
        url: `http://test-feature.vw.localhost:${up.watches.be.port}`,
        container: "v-be-test-feature",
      });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("variant_watch returns with the processes running and variant_down stops them", async () => {
    const directory = realpathSync(tempDirectory());
    try {
      mkdirSync(join(directory, "be"));
      const configPath = join(directory, "variants.yaml");
      writeFileSync(
        configPath,
        "db:\n  type: sqlite\nvariant:\n  open: false\n  watches:\n    be: { kind: nestjs, dir: be, watch: 'sleep 300' }\n",
      );

      const watched = answer(
        await mcp([...initMessages(), call(3, "variant_watch", { slug: "test-feature" })], configPath, {
          cwd: directory,
        }),
        3,
      );
      const watch = JSON.parse(watched.text);
      const pid = watch.watches.be.pid as number;
      try {
        expect(watched.isError).not.toBe(true);
        expect(watch).toMatchObject({ slug: "test-feature", mode: "watch", worktree: directory, exitCode: 0 });
        expect(() => process.kill(pid, 0)).not.toThrow();

        const down = answer(
          await mcp([...initMessages(), call(4, "variant_down", { slug: "test-feature" })], configPath, {
            cwd: directory,
          }),
          4,
        );

        expect(JSON.parse(down.text).processes).toEqual([{ key: "be", pid }]);
        await new Promise((done) => setTimeout(done, 200));
        expect(() => process.kill(pid, 0)).toThrow();
      } finally {
        try {
          process.kill(-pid, "SIGKILL");
        } catch {
          // already stopped
        }
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("variant_implode refuses unmerged work naming force and removes the worktree when forced", async () => {
    const parent = realpathSync(tempDirectory());
    const repo = join(parent, "repo");
    const git = (cwd: string, ...args: string[]): string =>
      execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      git(repo, "config", "user.email", "variant@example.test");
      git(repo, "config", "user.name", "Variant Tests");
      writeFileSync(join(repo, "variants.yaml"), "db:\n  type: sqlite\n");
      writeFileSync(join(repo, ".gitignore"), ".cache\n_v-*\n");
      git(repo, "add", ".");
      git(repo, "commit", "-q", "-m", "initial");
      const configPath = join(repo, "variants.yaml");
      const options = { cwd: repo, env: { VARIANT_WORKTREE: "1" } };

      const created = JSON.parse(
        answer(await mcp([...initMessages(), call(3, "variant_create", { slug: "demo" })], configPath, options), 3)
          .text,
      );
      writeFileSync(join(created.worktree, "work.txt"), "unmerged\n");
      git(created.worktree, "add", "work.txt");
      git(created.worktree, "commit", "-q", "-m", "work");

      const refused = answer(
        await mcp([...initMessages(), call(4, "variant_implode", { slug: "demo" })], configPath, options),
        4,
      );
      expect(refused.isError).toBe(true);
      expect(refused.text).toContain("force");

      const rejected = answer(
        await mcp(
          [...initMessages(), call(6, "variant_implode", { slug: "demo", branchRm: true })],
          configPath,
          options,
        ),
        6,
      );
      expect(rejected.isError).toBe(true);
      expect(existsSync(created.worktree)).toBe(true);

      const forced = answer(
        await mcp([...initMessages(), call(5, "variant_implode", { slug: "demo", force: true })], configPath, options),
        5,
      );
      expect(forced.isError).not.toBe(true);
      expect(JSON.parse(forced.text)).toMatchObject({
        slug: "demo",
        worktreeRemoved: true,
        worktree: created.worktree,
        branch: "feat/demo",
        branchRemoved: true,
      });
      expect(git(repo, "branch", "--list", "feat/demo")).toBe("");
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("variant_implode removes a merged branch by default and keeps it when branchRm is no", async () => {
    const parent = realpathSync(tempDirectory());
    const repo = join(parent, "repo");
    const git = (cwd: string, ...args: string[]): string =>
      execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
    try {
      execFileSync("git", ["init", "-q", "-b", "main", repo]);
      git(repo, "config", "user.email", "variant@example.test");
      git(repo, "config", "user.name", "Variant Tests");
      writeFileSync(join(repo, "variants.yaml"), "db:\n  type: sqlite\n");
      writeFileSync(join(repo, ".gitignore"), ".cache\n_v-*\n");
      git(repo, "add", ".");
      git(repo, "commit", "-q", "-m", "initial");
      const configPath = join(repo, "variants.yaml");
      const options = { cwd: repo, env: { VARIANT_WORKTREE: "1" } };

      await mcp([...initMessages(), call(3, "variant_create", { slug: "demo" })], configPath, options);
      const kept = answer(
        await mcp(
          [...initMessages(), call(4, "variant_implode", { slug: "demo", branchRm: "no" })],
          configPath,
          options,
        ),
        4,
      );
      expect(kept.isError).not.toBe(true);
      expect(git(repo, "branch", "--list", "feat/demo")).toContain("feat/demo");

      const removed = answer(
        await mcp([...initMessages(), call(5, "variant_implode", { slug: "demo" })], configPath, options),
        5,
      );
      expect(removed.isError).not.toBe(true);
      expect(JSON.parse(removed.text).branchRemoved).toBe(true);
      expect(git(repo, "branch", "--list", "feat/demo")).toBe("");
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("MCP status and verbose list", () => {
  const withRuntime = async (run: (directory: string, configPath: string) => Promise<void>): Promise<void> => {
    const directory = realpathSync(tempDirectory());
    try {
      mkdirSync(join(directory, "_v-demo"));
      writeFileSync(
        join(directory, "_v-demo", "variants.local.yaml"),
        "runtime:\n  slug: demo\n  mode: watch\n  log: /work/_v-demo/variants.watch.log\n  db: { type: postgres, host: h, password: secret }\n  watches:\n    fe: { port: 62060, url: 'http://demo.vw.localhost:62060/' }\n",
      );
      await run(directory, configFile(directory));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  };

  it("variant_status returns the record of one variant with its runtime meta information, password redacted", () =>
    withRuntime(async (directory, configPath) => {
      const result = await mcp([...initMessages(), call(2, "variant_status", { slug: "demo" })], configPath, {
        cwd: directory,
      });
      const { isError, text } = answer(result, 2);
      const status = JSON.parse(text);

      expect(isError).not.toBe(true);
      expect(status).toMatchObject({
        slug: "demo",
        mode: "watch",
        url: "http://demo.vw.localhost:62060/",
        log: "/work/_v-demo/variants.watch.log",
        runtime: { file: join(directory, "_v-demo", "variants.local.yaml"), watches: { fe: { port: 62060 } } },
      });
      expect(status.runtime.db.password).toBe("***");
      expect(text).not.toContain("secret");
    }));

  it("variant_config carries the warning of an extra property", async () => {
    const directory = tempDirectory();
    try {
      const configPath = join(directory, "variants.yaml");
      writeFileSync(configPath, "db:\n  type: sqlite\n  colour: red\n");
      const result = await mcp([...initMessages(), call(2, "variant_config")], configPath, { cwd: directory });
      const config = JSON.parse(answer(result, 2).text);

      expect(config.warnings).toEqual([`${configPath}: unknown key db.colour`]);
      expect(config.db).not.toHaveProperty("colour");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("reads a configuration with old names under the current ones and does not rewrite it", async () => {
    const directory = tempDirectory();
    try {
      const configPath = join(directory, "variants.yaml");
      const old = "db:\n  type: sqlite\nvariant:\n  instances:\n    be: { kind: nestjs, dir: . }\n";
      writeFileSync(configPath, old);
      const result = await mcp([...initMessages(), call(2, "variant_config")], configPath, {
        cwd: directory,
        env: { CI: "", VARIANT_MIGRATE: "" },
      });
      const config = JSON.parse(answer(result, 2).text);

      expect(Object.keys(config.variant.watches)).toEqual(["be"]);
      expect(config.migrations).toHaveLength(1);
      expect(readFileSync(configPath, "utf8")).toBe(old);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("variant_status reports an unknown slug as an error that names it", () =>
    withRuntime(async (directory, configPath) => {
      const result = await mcp([...initMessages(), call(2, "variant_status", { slug: "ghost" })], configPath, {
        cwd: directory,
      });

      expect(answer(result, 2)).toEqual({ isError: true, text: "Unknown variant: ghost" });
    }));

  it("variant_list with verbose gives each item what variant_status gives", () =>
    withRuntime(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), call(2, "variant_list", { verbose: true }), call(3, "variant_status", { slug: "demo" })],
        configPath,
        { cwd: directory },
      );

      expect(JSON.parse(answer(result, 2).text)).toEqual([JSON.parse(answer(result, 3).text)]);
    }));

  it("variant_list without verbose leaves the runtime object out", () =>
    withRuntime(async (directory, configPath) => {
      const result = await mcp([...initMessages(), call(2, "variant_list")], configPath, { cwd: directory });
      const [item] = JSON.parse(answer(result, 2).text);

      expect(item).toMatchObject({ slug: "demo", mode: "watch", log: "/work/_v-demo/variants.watch.log" });
      expect(item.runtime).toBeUndefined();
    }));
});

const logging = (result: McpResult): { level: string; data: unknown }[] =>
  result.lines
    .map((line) => JSON.parse(line) as { method?: string; params?: { level: string; data: unknown } })
    .filter((message) => message.method === "notifications/message")
    .map((message) => message.params as { level: string; data: unknown });

const setLevel = (id: number, level: string): object => ({
  jsonrpc: "2.0",
  id,
  method: "logging/setLevel",
  params: { level },
});

/** PostgreSQL on a closed port, with variant `demo` known from its state file. */
const withUnreachableMcp = async (
  run: (directory: string, configPath: string) => Promise<void>,
  parent = "/tmp",
): Promise<void> => {
  const directory = realpathSync(mkdtempSync(join(parent, "variant-mcp-")));
  try {
    const configPath = join(directory, "variants.yaml");
    mkdirSync(join(directory, "_v-demo", ".cache", "variant"), { recursive: true });
    writeFileSync(
      configPath,
      "db:\n  type: postgres\n  host: 127.0.0.1\n  port: 1\n  database: app\n  password: s3cret-db\n",
    );
    writeFileSync(join(directory, "_v-demo", ".cache", "variant", "state.yaml"), "slug: demo\n");
    await run(directory, configPath);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

describe("MCP logging", () => {
  it("sends a log event to the editor socket marked mcp and leaves the notification unmarked", () =>
    withUnreachableMcp(async (directory, configPath) => {
      const seen: IpcRequest[] = [];
      const listener = createListener(socketPaths(directory)[0] as string, (request) => {
        seen.push(request);
        return {};
      });
      await listener.start();
      try {
        const result = await mcp([...initMessages(), call(2, "variant_list")], configPath, { cwd: directory });
        expect(result.exitCode).toBe(0);
        const logged = seen.filter((request) => request.name === "log");
        expect(
          logged.some(
            (request) =>
              request.args.origin === "mcp" &&
              request.args.level === "trace" &&
              String(request.args.message).includes("postgres"),
          ),
        ).toBe(true);
        expect(logged.some((request) => request.args.message === "listed variants")).toBe(false);
        expect(logging(result).some((note) => JSON.stringify(note.data).includes("[mcp]"))).toBe(false);
      } finally {
        await listener.stop();
      }
    }));

  it("puts step and slug on the notification data and leaves the command quoted", () => {
    const data = loggingData({
      level: LogLevel.info,
      message: '+"mise install"',
      step: "create",
      slug: "add-auth",
    });
    expect(data).toEqual({
      message: '+"mise install"',
      step: "create",
      slug: "add-auth",
    });
    const encoded = JSON.stringify(data);
    expect(encoded).not.toContain("cmd=");
    expect(encoded).not.toContain("[mcp]");
    expect(encoded).not.toContain("@mcp");
    expect(loggingData({ level: LogLevel.info, message: "ready" })).toEqual({ message: "ready" });
  });

  it("imports the sink from variant-log", () => {
    const source = readFileSync(new URL("../src/server.ts", import.meta.url), "utf8");
    expect(source).toContain('from "variant-log"');
  });

  it("sends warning and not info until the client sets a level", () =>
    withUnreachableMcp(async (directory, configPath) => {
      const result = await mcp([...initMessages(), call(2, "variant_list")], configPath, { cwd: directory });
      const notes = logging(result);
      expect(notes.some((note) => note.level === "warning")).toBe(true);
      expect(notes.some((note) => note.level === "info")).toBe(false);
      const warning = notes.find((note) => note.level === "warning");
      expect(warning?.data).toEqual({ message: (warning?.data as { message?: string } | undefined)?.message });
      expect(typeof (warning?.data as { message?: unknown } | undefined)?.message).toBe("string");
      const listed = answer(result, 2);
      expect(listed.isError).not.toBe(true);
      expect(listed.text).not.toContain("SELECT");
    }, loudParent()));

  it("sends the contact warning and not the statement when the client asks for info", () =>
    withUnreachableMcp(async (directory, configPath) => {
      const result = await mcp([...initMessages(), setLevel(2, "info"), call(3, "variant_list")], configPath, {
        cwd: directory,
      });
      const notes = logging(result);
      expect(notes.some((note) => note.level === "warning")).toBe(true);
      expect(notes.some((note) => note.level === "info")).toBe(false);
      expect(notes.some((note) => note.level === "debug")).toBe(false);
    }, loudParent()));

  it("sends a schema create at debug when the client asks for debug", async () => {
    const directory = realpathSync(mkdtempSync(join(loudParent(), "variant-mcp-info-")));
    try {
      const result = await mcp(
        [...initMessages(), setLevel(2, "debug"), call(3, "variant_provision", { slug: "test-feature" })],
        configFile(directory, true),
        { cwd: directory },
      );
      const messages = (level: string): string[] =>
        logging(result)
          .filter((note) => note.level === level)
          .map((note) => (note.data as { message?: string }).message ?? "");
      expect(messages("debug").some((message) => message.includes("create schema"))).toBe(true);
      expect(messages("info").some((message) => message.includes("create schema"))).toBe(false);
      expect(messages("info")).toContain('+"printf seeded"');
      expect([...messages("debug"), ...messages("info")].join("\n")).not.toContain("cmd=");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("sends trace as a debug notification whose data names trace", () =>
    withUnreachableMcp(async (directory, configPath) => {
      const result = await mcp([...initMessages(), setLevel(2, "debug"), call(3, "variant_list")], configPath, {
        cwd: directory,
      });
      const trace = logging(result).find(
        (note) => note.level === "debug" && JSON.stringify(note.data).includes("trace"),
      );
      expect(trace).toBeDefined();
    }));

  it("drops the warning when the client asks for error", () =>
    withUnreachableMcp(async (directory, configPath) => {
      const result = await mcp([...initMessages(), setLevel(2, "error"), call(3, "variant_list")], configPath, {
        cwd: directory,
      });
      expect(logging(result).some((note) => note.level === "warning")).toBe(false);
    }, loudParent()));

  it("returns variant_create as an error whose text is the contact warning", () =>
    withUnreachableMcp(async (directory, configPath) => {
      const result = await mcp([...initMessages(), call(2, "variant_create", { slug: "demo" })], configPath, {
        cwd: directory,
      });
      const created = answer(result, 2);
      expect(created.isError).toBe(true);
      expect(created.text).toContain("postgres");
      expect(created.text).toContain("app");
      expect(created.text).toContain("127.0.0.1");
      expect(created.text).not.toContain("SELECT");
      expect(created.text).not.toContain("s3cret");
    }));
});

const CHAT_PHASE_DESCRIPTION =
  "Record the spec phase of the Cursor chat or Claude Code session calling this tool and put that phase emoji on its title. The tool call does not include the chat id. In Cursor pass chatId as the output of `printenv CURSOR_CONVERSATION_ID` from this chat's shell, unchanged. In Claude Code pass the output of `printenv CLAUDE_CODE_SESSION_ID`, unchanged.";

const CHAT_PHASE_ARGS = {
  slug: "Variant slug; defaults to the current git worktree",
  phase:
    "Spec phase just reached: start, start-done, iterate, iterate-done, pipeline, pipeline-done, wrapup, or wrapup-done.",
  chatId:
    "Id of the Cursor chat or Claude Code session calling this tool. Required. The tool call does not include it, and this server does not read it from the environment. In a Cursor chat's shell run `printenv CURSOR_CONVERSATION_ID` and pass that output unchanged; in Claude Code run `printenv CLAUDE_CODE_SESSION_ID`. Do not invent an id and do not reuse an id from another chat.",
  title: "Title of this chat to record. Omit when unknown.",
} as const;

const PHASES = ["start", "start-done", "iterate", "iterate-done", "pipeline", "pipeline-done", "wrapup", "wrapup-done"];

interface ChatPhaseTool {
  name: string;
  description?: string;
  inputSchema: {
    properties: Record<string, { description?: string; enum?: string[] }>;
    required?: string[];
  };
}

const byId = (
  result: McpResult,
  id: number,
): {
  error?: { message?: string };
  result?: { isError?: boolean; tools?: ChatPhaseTool[]; content?: { text: string }[] };
} => result.lines.map((line) => JSON.parse(line)).find((message) => message.id === id);

const failedCall = (result: McpResult, id: number): boolean => {
  const response = byId(result, id);
  return response?.error !== undefined || response?.result?.isError === true;
};

/** A SQLite project whose runtime state is whatever `variant_chat_phase` writes. */
const withChatProject = async (run: (directory: string, configPath: string) => Promise<void>): Promise<void> => {
  const directory = realpathSync(tempDirectory());
  try {
    await run(directory, configFile(directory));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const chatPhaseCall = (id: number, args: object, meta?: object): object => ({
  jsonrpc: "2.0",
  id,
  method: "tools/call",
  params: { name: "variant_chat_phase", arguments: args, ...(meta === undefined ? {} : { _meta: meta }) },
});

describe("variant_chat_phase", () => {
  it("lists the tool with the chat id source and the four parameters", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }],
        configPath,
        {
          cwd: directory,
        },
      );
      const tool = byId(result, 2)?.result?.tools?.find((entry) => entry.name === "variant_chat_phase");

      expect(tool?.description).toBe(CHAT_PHASE_DESCRIPTION);
      expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual(["slug", "phase", "chatId", "title"]);
      expect(tool?.inputSchema.properties.slug?.description).toBe(CHAT_PHASE_ARGS.slug);
      expect(tool?.inputSchema.properties.phase?.description).toBe(CHAT_PHASE_ARGS.phase);
      expect(tool?.inputSchema.properties.phase?.enum).toEqual(PHASES);
      expect(tool?.inputSchema.properties.chatId?.description).toBe(CHAT_PHASE_ARGS.chatId);
      expect(tool?.inputSchema.properties.title?.description).toBe(CHAT_PHASE_ARGS.title);
      expect(tool?.inputSchema.properties.editor).toBeUndefined();
      expect(tool?.inputSchema.required).toEqual(["phase", "chatId"]);
    }));

  it.each([
    ["an unknown argument", { phase: "start", chatId: "c1", backfill: true }],
    ["a missing chat id", { phase: "start" }],
    ["an empty chat id", { phase: "start", chatId: "" }],
    ["a whitespace chat id", { phase: "start", chatId: "   " }],
    ["an unknown phase", { phase: "finished", chatId: "c1" }],
    ["an editor argument", { phase: "start", chatId: "c1", editor: "claudeCode" }],
  ])("%s fails and records nothing", (_label, args) =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp([...initMessages(), chatPhaseCall(2, args)], configPath, {
        cwd: directory,
        env: { CURSOR_CONVERSATION_ID: "c1" },
      });

      expect(failedCall(result, 2)).toBe(true);
      expect(readRuntime(directory, {})).toBeUndefined();
    }));

  it("records the chat id argument when the server environment names another chat", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "start", chatId: "c9" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "c1" } },
      );

      expect(failedCall(result, 2)).toBe(false);
      expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c9", phase: "start" }]);
    }));

  it("records the chat of a Claude Code session in its own list", () =>
    withChatProject(async (directory, configPath) => {
      const home = join(directory, ".claude-home");
      mkdirSync(join(home, "projects", "-work"), { recursive: true });
      writeFileSync(join(home, "projects", "-work", "s1.jsonl"), "{}\n");
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "start", chatId: "s1" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "", CLAUDE_CONFIG_DIR: home } },
      );

      expect(failedCall(result, 2)).toBe(false);
      expect(readRuntime(directory, {})?.chats?.claudeCode).toEqual([{ id: "s1", phase: "start" }]);
      expect(readRuntime(directory, {})?.chats?.cursor).toBeUndefined();
    }));

  it("does not take a missing chat id from the Claude Code session variable", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp([...initMessages(), chatPhaseCall(2, { phase: "start" })], configPath, {
        cwd: directory,
        env: { CLAUDE_CODE_SESSION_ID: "s1" },
      });

      expect(failedCall(result, 2)).toBe(true);
      expect(readRuntime(directory, {})).toBeUndefined();
    }));

  it("does not take a missing chat id from the server environment", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp([...initMessages(), chatPhaseCall(2, { phase: "start" })], configPath, {
        cwd: directory,
        env: { CURSOR_CONVERSATION_ID: "c1" },
      });

      expect(failedCall(result, 2)).toBe(true);
      expect(readRuntime(directory, {})).toBeUndefined();
    }));

  it("records the chat id argument when request metadata names another chat", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "start", chatId: "c9" }, { chatId: "c1" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "" } },
      );

      expect(failedCall(result, 2)).toBe(false);
      expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c9", phase: "start" }]);
    }));

  it("does not take a missing chat id from request metadata", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { phase: "start" }, { chatId: "c1" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "" } },
      );

      expect(failedCall(result, 2)).toBe(true);
      expect(readRuntime(directory, {})).toBeUndefined();
    }));

  it("does not fall back to the variant's last chat", () =>
    withChatProject(async (directory, configPath) => {
      mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
      const state = "slug: demo\nphase: start\nchats:\n  cursor:\n    - id: c2\n      phase: start\n";
      writeFileSync(join(directory, ".cache", "variant", "state.yaml"), state);
      const result = await mcp([...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "iterate" })], configPath, {
        cwd: directory,
        env: { CURSOR_CONVERSATION_ID: "" },
      });

      expect(failedCall(result, 2)).toBe(true);
      expect(readFileSync(join(directory, ".cache", "variant", "state.yaml"), "utf8")).toBe(state);
    }));

  it("records the phase and asks the editor for the emoji", () =>
    withChatProject(async (directory, configPath) => {
      const requests: IpcRequest[] = [];
      const listener = createListener(socketPaths(directory)[0] as string, (request) => {
        if (request.name === "setChatEmoji") {
          requests.push(request);
        }
        return { title: "🔨 demo" };
      });
      await listener.start();
      try {
        const result = await mcp(
          [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "iterate", chatId: "c1" })],
          configPath,
          { cwd: directory, env: { CURSOR_CONVERSATION_ID: "c9" } },
        );
        const body = JSON.parse(byId(result, 2)?.result?.content?.[0]?.text ?? "");

        expect(failedCall(result, 2)).toBe(false);
        expect(body).toMatchObject({ slug: "demo", phase: "iterate", chat: { id: "c1" } });
        expect(readRuntime(directory, {})).toMatchObject({
          slug: "demo",
          phase: "iterate",
          chats: { cursor: [{ id: "c1", phase: "iterate" }] },
        });
        expect(requests).toEqual([{ name: "setChatEmoji", args: { chatId: "c1", emoji: "🔨" } }]);
      } finally {
        await listener.stop();
      }
    }));

  it("returns JSON when no editor is listening", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "start", chatId: "c1" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "" } },
      );
      const text = byId(result, 2)?.result?.content?.[0]?.text ?? "";

      expect(failedCall(result, 2)).toBe(false);
      expect(JSON.parse(text)).toMatchObject({ phase: "start", chat: { id: "c1" } });
      expect(readRuntime(directory, {})).toMatchObject({
        phase: "start",
        chats: { cursor: [{ id: "c1", phase: "start" }] },
      });
    }));

  it("stores the title it is given", () =>
    withChatProject(async (directory, configPath) => {
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "start", chatId: "c1", title: "My chat" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "" } },
      );

      expect(failedCall(result, 2)).toBe(false);
      expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c1", title: "My chat", phase: "start" }]);
    }));

  it("records an omitted slug for the worktree variant", () =>
    withChatProject(async (_directory, _configPath) => {
      const parent = realpathSync(mkdtempSync(join("/tmp", "variant-mcp-chat-")));
      const main = join(parent, "main");
      const demo = join(parent, "demo");
      try {
        execFileSync("git", ["init", "-q", "-b", "main", main]);
        execFileSync("git", ["-C", main, "config", "user.email", "variant@example.test"]);
        execFileSync("git", ["-C", main, "config", "user.name", "Variant Tests"]);
        writeFileSync(join(main, "README.md"), "test\n");
        execFileSync("git", ["-C", main, "add", "README.md"]);
        execFileSync("git", ["-C", main, "commit", "-q", "-m", "initial"]);
        execFileSync("git", ["-C", main, "worktree", "add", "-b", "feat/demo", demo]);
        const configPath = configFile(demo);
        const result = await mcp([...initMessages(), chatPhaseCall(2, { phase: "start", chatId: "c1" })], configPath, {
          cwd: demo,
          env: { CURSOR_CONVERSATION_ID: "c9" },
        });

        expect(failedCall(result, 2)).toBe(false);
        expect(readRuntime(demo, {})).toMatchObject({
          slug: "demo",
          phase: "start",
          chats: { cursor: [{ id: "c1", phase: "start" }] },
        });
      } finally {
        rmSync(parent, { recursive: true, force: true });
      }
    }));

  it("quiets the earlier chat when wrapup-done is recorded", () =>
    withChatProject(async (directory, configPath) => {
      mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
      writeFileSync(
        join(directory, ".cache", "variant", "state.yaml"),
        "slug: demo\nphase: wrapup\nchats:\n  cursor:\n    - id: c2\n      phase: wrapup\n    - id: c1\n      phase: iterate\n",
      );
      const requests: IpcRequest[] = [];
      const listener = createListener(socketPaths(directory)[0] as string, (request) => {
        if (request.name === "setChatEmoji") {
          requests.push(request);
        }
        return { title: "ok" };
      });
      await listener.start();
      try {
        const result = await mcp(
          [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "wrapup-done", chatId: "c2" })],
          configPath,
          { cwd: directory, env: { CURSOR_CONVERSATION_ID: "" } },
        );
        const text = byId(result, 2)?.result?.content?.[0]?.text ?? "";

        expect(failedCall(result, 2)).toBe(false);
        expect(JSON.parse(text)).toMatchObject({ phase: "wrapup-done", chat: { id: "c2" } });
        expect(requests).toEqual([
          { name: "setChatEmoji", args: { chatId: "c2", emoji: "🎁" } },
          { name: "setChatEmoji", args: { chatId: "c1", emoji: "✔️" } },
        ]);
      } finally {
        await listener.stop();
      }
    }));

  it("returns JSON when wrapup-done is recorded and no editor is listening", () =>
    withChatProject(async (directory, configPath) => {
      mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
      writeFileSync(
        join(directory, ".cache", "variant", "state.yaml"),
        "slug: demo\nphase: wrapup\nchats:\n  cursor:\n    - id: c2\n      phase: wrapup\n    - id: c1\n      phase: iterate\n",
      );
      const result = await mcp(
        [...initMessages(), chatPhaseCall(2, { slug: "demo", phase: "wrapup-done", chatId: "c2" })],
        configPath,
        { cwd: directory, env: { CURSOR_CONVERSATION_ID: "" } },
      );
      const text = byId(result, 2)?.result?.content?.[0]?.text ?? "";

      expect(failedCall(result, 2)).toBe(false);
      expect(JSON.parse(text)).toMatchObject({ phase: "wrapup-done" });
      expect(readRuntime(directory, {})).toMatchObject({
        phase: "wrapup-done",
        chats: {
          cursor: [
            { id: "c2", phase: "wrapup-done" },
            { id: "c1", phase: "iterate" },
          ],
        },
      });
    }));
});
