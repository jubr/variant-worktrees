import { afterEach, beforeEach, describe, expect, it } from "bun:test";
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
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, delimiter, join } from "node:path";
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

const cli = ["bun", "run", `${import.meta.dir}/../src/cli.ts`];

const init = (...args: string[]) => runCommand([...cli, "init", ...args], [], {}, directory);

const runAt = (cwd: string, args: string[]) => runCommand([...cli, ...args], [], {}, cwd);

const git = (cwd: string, args: string[]): void => {
  execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });
};

const initRepo = (cwd: string, origin?: string): void => {
  mkdirSync(cwd, { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main", cwd]);
  git(cwd, ["config", "user.email", "variant@example.test"]);
  git(cwd, ["config", "user.name", "Variant Tests"]);
  if (origin !== undefined) {
    git(cwd, ["remote", "add", "origin", origin]);
  }
};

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

  it("rejects --bootstrap=maybe and --mise-trust=maybe naming yes and no", async () => {
    const bootstrap = await init("--bootstrap=maybe");

    expect(bootstrap.exitCode).not.toBe(0);
    expect(bootstrap.stderr).toMatch(/--bootstrap.*yes.*no/);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);

    const trust = await init("--bootstrap=yes", "--mise-trust=maybe");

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

  it.each([
    "git@github.com:acme/shop-api.git",
    "https://github.com/acme/shop-api.git",
  ])("keeps the directory and moves the checkout into shop-api for %s", async (origin) => {
    initRepo(directory, origin);
    writeFileSync(join(directory, "README.md"), "hi\n");
    const before = statSync(directory);

    const result = await init("--bootstrap=yes", "--mise=false");

    const after = statSync(directory);
    expect(result.exitCode).toBe(0);
    expect(after.dev).toBe(before.dev);
    expect(after.ino).toBe(before.ino);
    expect(existsSync(join(directory, "shop-api", ".git"))).toBe(true);
    expect(existsSync(join(directory, "shop-api", "README.md"))).toBe(true);
    expect(existsSync(join(directory, ".git"))).toBe(false);
    expect(existsSync(join(directory, "README.md"))).toBe(false);
  });

  it("uses the directory basename when the checkout has no origin", async () => {
    initRepo(directory);
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--bootstrap=yes", "--mise=false");

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(directory, basename(directory), "README.md"))).toBe(true);
    expect(existsSync(join(directory, "README.md"))).toBe(false);
  });

  it("moves into --main-dir and writes the abbreviation of that name", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--bootstrap=yes", "--main-dir", "api", "--mise=false");

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(directory, "api", "README.md"))).toBe(true);
    expect(existsSync(join(directory, "shop-api"))).toBe(false);
    expect(parseYaml(readFileSync(join(directory, "api", "variants.yaml"), "utf8")).variant.abbr).toBe("a");
  });

  it.each(["a/b", "..", ""])("refuses --main-dir %p before moving", async (mainDir) => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--bootstrap=yes", "--main-dir", mainDir);

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toMatch(/mainDir/);
    expect(existsSync(join(directory, "README.md"))).toBe(true);
    expect(existsSync(join(directory, ".git"))).toBe(true);
    expect(existsSync(join(directory, "shop-api"))).toBe(false);
    expect(existsSync(join(directory, "a"))).toBe(false);
  });

  it("moves dotfiles with the rest of the checkout", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    writeFileSync(join(directory, ".gitignore"), "node_modules\n");
    mkdirSync(join(directory, ".github"));
    writeFileSync(join(directory, ".github", "workflows.yml"), "name: ci\n");
    mkdirSync(join(directory, "src"));
    writeFileSync(join(directory, "src", "index.ts"), "export {};\n");

    const result = await init("--bootstrap=yes", "--mise=false");

    expect(result.exitCode).toBe(0);
    for (const name of [".git", ".gitignore", ".github", "src"]) {
      expect(existsSync(join(directory, "shop-api", name))).toBe(true);
      expect(existsSync(join(directory, name))).toBe(false);
    }
  });

  it("leaves an existing mise.local.toml at the root and reports exists", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    writeFileSync(join(directory, "mise.local.toml"), "secret = true\n");
    writeFileSync(join(directory, "README.md"), "hi\n");
    // AIDEV-NOTE: a stand-in mise keeps this case off the machine's trust store; the real one refuses the file before init runs.
    const bin = join(directory, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "mise"), "#!/bin/sh\nexit 0\n");
    chmodSync(join(bin, "mise"), 0o755);

    const result = await runCommand(
      [...cli, "init", "--json", "--bootstrap=yes", "--file=false", "--gitignore=false", "--mise=false"],
      [],
      { PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` },
      directory,
    );

    expect(result.exitCode).toBe(0);
    expect(readFileSync(join(directory, "mise.local.toml"), "utf8")).toBe("secret = true\n");
    expect(existsSync(join(directory, "shop-api", "README.md"))).toBe(true);
    expect(existsSync(join(directory, "shop-api", "mise.local.toml"))).toBe(false);
    expect(JSON.parse(result.stdout).layout.miseLocal).toEqual({
      status: "exists",
      file: join(directory, "mise.local.toml"),
    });
  });

  it("moves the directory of -C and leaves the starting directory", async () => {
    const start = directory;
    writeFileSync(join(start, "start.txt"), "stay\n");
    const checkout = join(start, "var-work");
    initRepo(checkout, "git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, "README.md"), "hi\n");
    const before = statSync(checkout);
    const started = process.cwd();

    const result = await runAt(start, ["-C", checkout, "init", "--bootstrap=yes", "--mise=false"]);

    const after = statSync(checkout);
    expect(result.exitCode).toBe(0);
    expect(process.cwd()).toBe(started);
    expect(after.dev).toBe(before.dev);
    expect(after.ino).toBe(before.ino);
    expect(readFileSync(join(start, "start.txt"), "utf8")).toBe("stay\n");
    expect(existsSync(join(start, "shop-api"))).toBe(false);
    expect(existsSync(join(checkout, "shop-api", "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "README.md"))).toBe(false);
    expect(existsSync(join(checkout, ".git"))).toBe(false);
  });

  it("refuses a directory that is not a git checkout and moves nothing", async () => {
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--bootstrap=yes");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("Migrate to workspace layout needs a git checkout at this folder.");
    expect(existsSync(join(directory, "README.md"))).toBe(true);
    expect(existsSync(join(directory, "variants.yaml"))).toBe(false);
  });

  it("refuses a checkout whose .git is a file and moves nothing", async () => {
    const primary = join(directory, "primary");
    initRepo(primary, "git@github.com:acme/shop-api.git");
    git(primary, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const linked = join(directory, "linked");
    git(primary, ["worktree", "add", "-q", linked]);
    writeFileSync(join(linked, "README.md"), "hi\n");

    const result = await runAt(linked, ["init", "--bootstrap=yes"]);

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("Migrate to workspace layout needs a git checkout at this folder.");
    expect(existsSync(join(linked, "README.md"))).toBe(true);
    expect(existsSync(join(linked, "shop-api"))).toBe(false);
  });

  it("prints a moved worktree after the keeping line and before a symlink line", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    git(directory, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const outside = realpathSync(mkdtempSync(join("/tmp", "variant-cli-wt-")));
    const other = join(outside, "other");
    try {
      git(directory, ["worktree", "add", "-q", "-b", "feature", other]);

      const result = await init("--bootstrap=yes", "--mise=false");

      expect(result.exitCode).toBe(0);
      const lines = result.stdout.split("\n");
      const keeping = lines.indexOf(`Keeping ${directory} and moving the checkout into shop-api`);
      const moving = lines.indexOf(`Moving worktree ${other} to ${join(directory, "other")}`);
      const symlink = lines.findIndex((line) => line.startsWith("Skipping ") || line.startsWith("Linking "));
      expect(keeping).toBeGreaterThanOrEqual(0);
      expect(moving).toBeGreaterThan(keeping);
      expect(symlink).toBeGreaterThan(moving);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("prints a worktree that stays", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    git(directory, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const feature = join(directory, "_v-feature");
    git(directory, ["worktree", "add", "-q", "-b", "feature", feature]);

    const result = await init("--bootstrap=yes", "--mise=false");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`Keeping worktree ${feature}`);
    expect(result.stdout).not.toContain("Moving worktree");
  });

  it.each([
    ".agents",
    ".vscode",
    "AGENTS.md",
    "CONTRIBUTING.md",
    "CLAUDE.md",
  ])("refuses when the parent %s symlink points into the checkout", async (name) => {
    const checkout = join(directory, "var-work");
    initRepo(checkout, "git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, "inside.txt"), "x\n");
    symlinkSync(join(checkout, "inside.txt"), join(directory, name));
    writeFileSync(join(checkout, "README.md"), "hi\n");

    const result = await runAt(checkout, ["init", "--bootstrap=yes"]);

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("This folder is already the main checkout of a workspace.");
    expect(existsSync(join(checkout, "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api"))).toBe(false);
  });

  it("refuses when the checkout directory already exists and moves nothing", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    mkdirSync(join(directory, "shop-api"));
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--bootstrap=yes");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain(`Cannot migrate: ${join(directory, "shop-api")} already exists.`);
    expect(existsSync(join(directory, "README.md"))).toBe(true);
    expect(readdirSync(join(directory, "shop-api"))).toEqual([]);
  });

  it("prints the keeping line and the declined trust line", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--bootstrap=yes", "--mise=false");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`Keeping ${directory} and moving the checkout into shop-api`);
    expect(result.stdout).toContain("Not trusting the Mise configuration of shop-api (--mise-trust=no)");
    expect(result.stdout).not.toContain("Moving worktree");
    expect(result.stdout).not.toContain("Keeping worktree");
  });

  it("includes layout in json and sets directory to the checkout", async () => {
    initRepo(directory, "git@github.com:acme/shop-api.git");
    writeFileSync(join(directory, "README.md"), "hi\n");

    const result = await init("--json", "--bootstrap=yes", "--mise=false");

    expect(result.exitCode).toBe(0);
    const json = JSON.parse(result.stdout);
    expect(json.directory).toBe(join(directory, "shop-api"));
    expect(json.layout.root).toBe(directory);
    expect(json.layout.main).toBe(join(directory, "shop-api"));
    expect(json.layout).toHaveProperty("symlinks");
    expect(json.layout).toHaveProperty("miseLocal");
    expect(json.layout).toHaveProperty("miseTrust");
    expect(json.layout.worktrees).toEqual([]);
  });
});
