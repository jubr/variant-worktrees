import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { schemaHeaderFor } from "variant-config";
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
    const result = await init("--mise-variant=no");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`Initialized ${directory}`);
    expect(result.stdout).toMatch(/variants\.yaml:\s+written to /);
    expect(result.stdout).toMatch(/\.gitignore:\s+created \.gitignore with _v-\*/);
    expect(result.stdout).toMatch(/mise:\s+skipped/);
    expect(parseYaml(readFileSync(join(directory, "variants.yaml"), "utf8")).variant.prefix).toBe("_v-");
  });

  it("shows the detected default branch in the text output, JSON and the file", async () => {
    execFileSync("git", ["init", "-q", "-b", "master", directory]);

    const text = await init("--mise-variant=no", "--force");
    expect(text.stdout).toMatch(/detected:.*branch master/);
    expect(parseYaml(readFileSync(join(directory, "variants.yaml"), "utf8")).variant.baseBranch).toBe("master");

    const json = JSON.parse((await init("--json", "--mise-variant=no", "--force")).stdout);
    expect(json.detected.baseBranch).toBe("master");
  });

  it("leaves the branch out of the text output when none was detected", async () => {
    const result = await init("--mise-variant=no");

    expect(result.stdout).not.toContain("branch ");
  });

  it("skips a step turned off with =false", async () => {
    const result = await init("--gitignore=false", "--mise-variant=no");

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(directory, ".gitignore"))).toBe(false);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(true);
    expect(result.stdout).toMatch(/\.gitignore:\s+skipped/);
    expect(result.stderr).not.toContain("deprecated");
  });

  it("warns that --mise is deprecated and skips the mise step", async () => {
    const result = await init("--mise=false");

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain("warning: --mise is deprecated; use --mise-variant");
    expect(result.stdout).toMatch(/mise:\s+skipped/);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(true);
  });

  it("takes the prefix", async () => {
    await init("--prefix", "wt-", "--mise-variant=no");

    expect(readFileSync(join(directory, ".gitignore"), "utf8")).toBe("wt-*\n");
  });

  it("renders the result as JSON and YAML", async () => {
    const json = JSON.parse((await init("--json", "--mise-variant=no")).stdout);

    expect(json).toMatchObject({
      directory,
      prefix: "_v-",
      gitignore: { status: "created" },
      mise: { status: "skipped" },
    });
    rmSync(join(directory, "variants.yaml"));
    const yaml = parseYaml((await init("--yaml", "--mise-variant=no", "--gitignore=false")).stdout);
    expect(yaml.file).toBe(join(directory, "variants.yaml"));
  });

  it("fails on an existing file, naming it, with exit code 1 and no change", async () => {
    writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");

    const result = await init("--mise-variant=no");

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(join(directory, "variants.yaml"));
    expect(existsSync(join(directory, ".gitignore"))).toBe(false);
  });

  it("warns that --file is deprecated and leaves an existing variants.yaml", async () => {
    const yaml = `${schemaHeaderFor("variants.yaml")}\n\ndb:\n  type: sqlite\n`;
    writeFileSync(join(directory, "variants.yaml"), yaml);

    const result = await init("--file=false", "--mise-variant=no");

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain("warning: --file is deprecated; use --variants-yaml");
    expect(readFileSync(join(directory, "variants.yaml"), "utf8")).toBe(yaml);
    expect(existsSync(join(directory, ".gitignore"))).toBe(true);
  });

  it("refuses when --file and --variants-yaml disagree", async () => {
    const result = await init("--file=no", "--variants-yaml=yes", "--mise-variant=no");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("disagree");
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);
  });

  it("lists the new step flags and not --file or --mise", async () => {
    const help = await init("--help");
    const flags = help.stdout.match(/--[a-z0-9-]+/g) ?? [];

    expect(help.exitCode).toBe(0);
    expect(flags).toContain("--variants-yaml");
    expect(flags).toContain("--mise-variant");
    expect(flags).toContain("--gitignore");
    expect(flags).not.toContain("--file");
    expect(flags).not.toContain("--mise");
    expect(help.stdout).not.toContain("true");
  });

  it("refuses an invalid prefix", async () => {
    const result = await init("--prefix", "a/b");

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("a/b");
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);
  });
});
