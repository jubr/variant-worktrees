import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { runCommand } from "./test/cli.js";

/** Specification: openspec/specs/variant-api/init/spec.md (Init command, Existing configuration) */

let directory: string;

beforeEach(() => {
  directory = realpathSync(mkdtempSync(join("/tmp", "variant-cli-init-")));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const init = (...args: string[]) =>
  runCommand(["bun", "run", `${import.meta.dir}/../src/cli.ts`, "init", ...args], [], {}, directory);

describe("variant init", () => {
  it("writes the file and .gitignore and names each step in the text output", async () => {
    const result = await init("--mise=false");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`Initialized ${directory}`);
    expect(result.stdout).toMatch(/variants\.yaml:\s+written to /);
    expect(result.stdout).toMatch(/\.gitignore:\s+created \.gitignore with _v-\*/);
    expect(result.stdout).toMatch(/mise:\s+skipped/);
    expect(parseYaml(readFileSync(join(directory, "variants.yaml"), "utf8")).variant.prefix).toBe("_v-");
  });

  it("shows the detected default branch in the text output, JSON and the file", async () => {
    execFileSync("git", ["init", "-q", "-b", "master", directory]);

    const text = await init("--mise=false", "--force");
    expect(text.stdout).toMatch(/detected:.*branch master/);
    expect(parseYaml(readFileSync(join(directory, "variants.yaml"), "utf8")).variant.baseBranch).toBe("master");

    const json = JSON.parse((await init("--json", "--mise=false", "--force")).stdout);
    expect(json.detected.baseBranch).toBe("master");
  });

  it("leaves the branch out of the text output when none was detected", async () => {
    const result = await init("--mise=false");

    expect(result.stdout).not.toContain("branch ");
  });

  it("skips a step turned off with =false", async () => {
    const result = await init("--gitignore=false", "--mise=false");

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(directory, ".gitignore"))).toBe(false);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(true);
    expect(result.stdout).toMatch(/\.gitignore:\s+skipped/);
  });

  it("takes the prefix", async () => {
    await init("--prefix", "wt-", "--mise=false");

    expect(readFileSync(join(directory, ".gitignore"), "utf8")).toBe("wt-*\n");
  });

  it("renders the result as JSON and YAML", async () => {
    const json = JSON.parse((await init("--json", "--mise=false")).stdout);

    expect(json).toMatchObject({
      directory,
      prefix: "_v-",
      gitignore: { status: "created" },
      mise: { status: "skipped" },
    });
    rmSync(join(directory, "variants.yaml"));
    const yaml = parseYaml((await init("--yaml", "--mise=false", "--gitignore=false")).stdout);
    expect(yaml.file).toBe(join(directory, "variants.yaml"));
  });

  it("fails on an existing file, naming it, with exit code 1 and no change", async () => {
    writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");

    const result = await init("--mise=false");

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(join(directory, "variants.yaml"));
    expect(existsSync(join(directory, ".gitignore"))).toBe(false);
  });

  it("refuses an invalid prefix", async () => {
    const result = await init("--prefix", "a/b");

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("a/b");
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);
  });

  it("lists the layout flags in help, naming yes and no, with no short flag", async () => {
    const result = await init("--help");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("--bootstrap");
    expect(result.stdout).toContain("--symlinks");
    expect(result.stdout).toContain("--main-dir");
    expect(result.stdout).toContain("--mise-trust");
    expect(result.stdout).toMatch(/--bootstrap\b[\s\S]*?\byes\b[\s\S]*?\bno\b/);
    expect(result.stdout).toMatch(/--mise-trust\b[\s\S]*?\byes\b[\s\S]*?\bno\b/);
    expect(result.stdout).not.toMatch(/-[a-zA-Z], --bootstrap\b/);
    expect(result.stdout).not.toMatch(/-[a-zA-Z], --symlinks\b/);
    expect(result.stdout).not.toMatch(/-[a-zA-Z], --main-dir\b/);
    expect(result.stdout).not.toMatch(/-[a-zA-Z], --mise-trust\b/);
  });

  it("rejects --bootstrap=true and --mise-trust=true naming yes and no", async () => {
    const bootstrap = await init("--bootstrap=true");

    expect(bootstrap.exitCode).not.toBe(0);
    expect(bootstrap.stderr).toMatch(/--bootstrap.*yes.*no/);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);

    const trust = await init("--bootstrap=yes", "--mise-trust=true");

    expect(trust.exitCode).not.toBe(0);
    expect(trust.stderr).toMatch(/--mise-trust.*yes.*no/);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);
  });

  it("refuses --symlinks, --main-dir, or --mise-trust without --bootstrap=yes and writes nothing", async () => {
    for (const args of [["--symlinks", "AGENTS.md"], ["--main-dir", "api"], ["--mise-trust=yes"]]) {
      const fresh = realpathSync(mkdtempSync(join("/tmp", "variant-cli-init-")));
      try {
        const result = await runCommand(
          ["bun", "run", `${import.meta.dir}/../src/cli.ts`, "init", ...args],
          [],
          {},
          fresh,
        );
        expect(result.exitCode).not.toBe(0);
        expect(result.stderr).toContain("--bootstrap=yes");
        expect(existsSync(join(fresh, "variants.yaml"))).toBe(false);
      } finally {
        rmSync(fresh, { recursive: true, force: true });
      }
    }
  });

  it("moves nothing and omits layout when --bootstrap is omitted", async () => {
    writeFileSync(join(directory, "README.md"), "stay\n");
    writeFileSync(join(directory, ".gitignore"), "keep\n");

    const result = await init("--json", "--mise=false");
    const json = JSON.parse(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(json).not.toHaveProperty("layout");
    expect(existsSync(join(directory, "README.md"))).toBe(true);
    expect(readFileSync(join(directory, ".gitignore"), "utf8")).toContain("keep");
    expect(readFileSync(join(directory, ".gitignore"), "utf8")).toContain("_v-*");
  });
});
