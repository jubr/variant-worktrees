import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { loadConfig, migrateFile } from "variant-config";
import { parse as parseYaml } from "yaml";
import { createVariantClient } from "../index.js";
import { type LogEvent, setLogSink } from "../log.js";
import { fakeMise } from "../test/mise-mock.js";
import { initProject } from "./init.js";

/** Specification: openspec/specs/variant-api/init/spec.md */

let root: string;
let saved: NodeJS.ProcessEnv;

/** The variables detection reads; init merges Mise's values over the process environment, so a test clears them. */
const DETECTED = /^(DATABASE_URL|(POSTGRES|MYSQL|MARIADB|SQLITE)_[A-Z]+)$/;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join("/tmp", "variant-init-")));
  saved = { ...process.env };
  for (const name of Object.keys(process.env)) {
    if (DETECTED.test(name)) {
      delete process.env[name];
    }
  }
});

afterEach(() => {
  process.env = saved;
  rmSync(root, { recursive: true, force: true });
});

const put = (path: string, content = ""): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
const read = (path: string): string => readFileSync(join(root, path), "utf8");
const files = (): string[] => readdirSync(root).filter((name) => name !== "fake-mise-state" && name !== "mise");

const setup = (mise: Parameters<typeof fakeMise>[1] = {}) => {
  const fake = fakeMise(root, { configLs: "[]", ...mise });
  const client = createVariantClient({ cwd: root, miseBinPath: fake.binary, worktree: false });
  return { fake, client };
};

describe("init", () => {
  it("writes variants.yaml, .gitignore and mise.toml with the defaults", async () => {
    const { client } = setup({
      env: "POSTGRES_HOST=db\nPOSTGRES_DB=app\nPOSTGRES_PASSWORD=pw\n",
      set: "POSTGRES_PASSWORD pw ~/mise.toml\n",
    });

    const result = await client.init();

    expect(result.file).toBe(join(root, "variants.yaml"));
    const config = parseYaml(read("variants.yaml"));
    expect(config.variant.prefix).toBe("_v-");
    expect(config.db).toMatchObject({
      type: "postgres",
      host: "${POSTGRES_HOST}",
      database: "${POSTGRES_DB}",
      password: "${POSTGRES_PASSWORD}",
    });
    expect(read("variants.yaml")).not.toContain("pw\n");
    expect(read(".gitignore")).toBe("_v-*\n");
    expect(read("mise.toml")).toContain("packslip:jubr/variant-worktrees");
    expect(result.gitignore).toMatchObject({ status: "created", changed: true });
    expect(result.mise).toMatchObject({ status: "created", changed: true, file: join(root, "mise.toml") });
    expect(result.detected).toMatchObject({ type: "postgres", prefix: "_v-" });
  });

  it("writes a final file when no database is detected: no db key, nothing left to migrate", async () => {
    const { client } = setup();

    await client.init();

    expect(parseYaml(read("variants.yaml"))).not.toHaveProperty("db");
    expect(read("variants.yaml").split("\n")[0]).toStartWith("# yaml-language-server: $schema=");
    expect(migrateFile(join(root, "variants.yaml"), {})).toBeUndefined();
    expect(files()).not.toContain("variants.yaml~");
  });

  it("writes the default git branch and reports it", async () => {
    const git = (...args: string[]): void => {
      execFileSync("git", ["-C", root, ...args], { stdio: "ignore" });
    };
    execFileSync("git", ["init", "-q", "-b", "master", root]);
    git("config", "user.email", "variant@example.test");
    git("config", "user.name", "Variant Tests");
    // AIDEV-NOTE: names a branch that never exists, so the machine's own global init.defaultBranch cannot decide the case.
    git("config", "init.defaultBranch", "no-such-branch");
    git("commit", "-q", "--allow-empty", "-m", "initial");
    const { client } = setup();

    const result = await client.init();

    expect(parseYaml(read("variants.yaml")).variant.baseBranch).toBe("master");
    expect(read("variants.yaml")).toContain("baseBranch: master # local branch");
    expect(result.detected?.baseBranch).toBe("master");
  });

  it("lets a create after init start from master in a repository whose only branch is master", async () => {
    const git = (...args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
    execFileSync("git", ["init", "-q", "-b", "master", root]);
    git("config", "user.email", "variant@example.test");
    git("config", "user.name", "Variant Tests");
    // AIDEV-NOTE: names a branch that never exists, so the machine's own global init.defaultBranch cannot decide the case.
    git("config", "init.defaultBranch", "no-such-branch");
    put("README.md", "test\n");
    git("add", "README.md");
    git("commit", "-q", "-m", "initial");
    await setup().client.init({ gitignore: false, mise: false });

    const config = loadConfig({ cwd: root, env: {} });
    const created = await createVariantClient({
      config: { ...config, db: { type: "sqlite" } },
      cwd: root,
      stateDir: join(root, ".cache", "variants"),
    }).create("demo");

    expect(config.variant.baseBranch).toBe("master");
    expect(git("-C", created.worktree as string, "branch", "--show-current")).toBe("feat/demo");
  });

  it("writes a custom prefix to the file and .gitignore", async () => {
    const { client } = setup();

    await client.init({ prefix: "wt-" });

    expect(parseYaml(read("variants.yaml")).variant.prefix).toBe("wt-");
    expect(read(".gitignore")).toBe("wt-*\n");
  });

  it.each(["", "a/b", "a\\b"])("refuses the prefix %p and writes nothing", async (prefix) => {
    const { client } = setup();
    const before = files();

    await expect(client.init({ prefix })).rejects.toThrow(/prefix/i);

    expect(files()).toEqual(before);
  });

  it("skips the steps that are turned off", async () => {
    const { client, fake } = setup();

    const result = await client.init({ gitignore: false, mise: false });

    expect(files().sort()).toEqual(["variants.yaml"]);
    expect(result.gitignore).toMatchObject({ status: "skipped", changed: false });
    expect(result.mise).toMatchObject({ status: "skipped", changed: false, file: null });
    expect(fake.callsOf("config")).toEqual([]);
  });

  it("skips the file step and still handles the other steps", async () => {
    put("variants.yaml", "db:\n  type: sqlite\n");
    const { client } = setup();

    const result = await client.init({ file: false });

    expect(result.file).toBeNull();
    expect(result.detected).toBeNull();
    expect(read("variants.yaml")).toBe("db:\n  type: sqlite\n");
    expect(read(".gitignore")).toBe("_v-*\n");
    expect(read("mise.toml")).toContain("packslip:jubr");
  });

  it("refuses an existing variants.yaml naming it and changes nothing", async () => {
    put("variants.yaml", "db:\n  type: sqlite\n");
    const { client } = setup();
    const before = files();

    await expect(client.init()).rejects.toThrow(join(root, "variants.yaml"));

    expect(files()).toEqual(before);
    expect(read("variants.yaml")).toBe("db:\n  type: sqlite\n");
  });

  it("refuses an existing variants.yml too", async () => {
    put("variants.yml", "db:\n  type: sqlite\n");
    const { client } = setup();

    await expect(client.init()).rejects.toThrow(join(root, "variants.yml"));
  });

  it("replaces the file with force", async () => {
    put("variants.yaml", "variant:\n  prefix: old-\n");
    const { client } = setup();

    await client.init({ force: true });

    expect(parseYaml(read("variants.yaml")).variant.prefix).toBe("_v-");
  });

  it("writes a file that loads back to the detected database", async () => {
    const { client, fake } = setup({ env: "MARIADB_HOST=maria\nMARIADB_DATABASE=shop\n" });

    await client.init();

    const loaded = createVariantClient({ cwd: root, miseBinPath: fake.binary, worktree: false }).config();
    expect(loaded.db).toMatchObject({ type: "mysql", host: "maria", database: "shop__${schema}" });
  });

  describe(".gitignore", () => {
    it("appends on its own line after a file without a trailing newline", async () => {
      put(".gitignore", "node_modules");
      const { client } = setup();

      const result = await client.init({ file: false, mise: false });

      expect(read(".gitignore")).toBe("node_modules\n_v-*\n");
      expect(result.gitignore).toMatchObject({ status: "appended", changed: true });
    });

    it("keeps a trailing newline as it is", async () => {
      put(".gitignore", "node_modules\n");
      const { client } = setup();

      await client.init({ file: false, mise: false });

      expect(read(".gitignore")).toBe("node_modules\n_v-*\n");
    });

    it("does not change a file that holds the line and says so", async () => {
      put(".gitignore", "a\n_v-*\nb\n");
      const { client } = setup();

      const result = await client.init({ file: false, mise: false });

      expect(read(".gitignore")).toBe("a\n_v-*\nb\n");
      expect(result.gitignore).toMatchObject({ status: "unchanged", changed: false });
    });
  });

  describe("mise step", () => {
    it("names the changed file when mise.toml exists without the tool", async () => {
      put("mise.toml", '[tools]\nnode = "22"\n');
      const { client } = setup({ configLs: JSON.stringify([{ path: join(root, "mise.toml") }]) });

      const result = await client.init();

      expect(result.mise).toMatchObject({ status: "added", changed: true, file: join(root, "mise.toml") });
    });

    it("records a github tool line rewritten to packslip as a change", async () => {
      put("mise.toml", '[tools]\n"github:jubr/variant-worktrees" = "1.2.3"\n');
      const { client } = setup({ configLs: JSON.stringify([{ path: join(root, "mise.toml") }]) });

      const result = await client.init();

      expect(result.mise).toMatchObject({
        status: "migrated",
        changed: true,
        file: join(root, "mise.toml"),
      });
      expect(result.mise.message).toContain("github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees");
      expect(read("mise.toml")).toBe('[tools]\n"packslip:jubr/variant-worktrees" = "1.2.3"\n');
    });

    it("reports an invalid Mise file and still writes the other steps", async () => {
      put("mise.toml", "[tools\n");
      const { client } = setup({ configLs: JSON.stringify([{ path: join(root, "mise.toml") }]) });

      const result = await client.init();

      expect(result.mise.status).toBe("failed");
      expect(result.mise.message).toContain("not valid TOML");
      expect(result.mise.changed).toBe(false);
      expect(parseYaml(read("variants.yaml")).variant.prefix).toBe("_v-");
      expect(read(".gitignore")).toBe("_v-*\n");
    });
  });

  it("starts no state directory", async () => {
    const { client } = setup();

    await client.init({ mise: false });

    expect(readdirSync(root)).not.toContain(".cache");
  });
});

describe("init Bun check", () => {
  /** A directory holding an executable `bun` that prints `version`. */
  const stubBun = (name: string, version: string): string => {
    const directory = join(root, name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "bun"), `#!/bin/sh\necho ${version}\n`);
    chmodSync(join(directory, "bun"), 0o755);
    return directory;
  };
  const pinned = (version: string): string => JSON.stringify([{ version, active: true }]);

  it("reports a differing Bun with its hint and still does the other steps", async () => {
    process.env.PATH = `${stubBun("foreign", "1.3.0")}:${stubBun("mise-bun", "1.4.2")}:${saved.PATH}`;
    const { client } = setup({ lsCurrent: pinned("1.4.2"), which: join(root, "mise-bun", "bun") });

    const result = await client.init();

    expect(result.bun.status).toBe("differs");
    expect(result.bun.message).toContain("1.3.0");
    expect(result.bun.message).toContain("1.4.2");
    expect(result.bun.hint.length).toBeGreaterThan(0);
    expect(result.bun.hint.join("\n")).toContain("which -a bun");
    expect(read(".gitignore")).toBe("_v-*\n");
    expect(read("mise.toml")).toContain("packslip:jubr");
  });

  it("reports a matching Bun without a hint", async () => {
    process.env.PATH = `${stubBun("mise-bun", "1.4.2")}:${saved.PATH}`;
    const { client } = setup({ lsCurrent: pinned("1.4.2") });

    const result = await client.init();

    expect(result.bun).toMatchObject({ status: "matches", hint: [] });
  });

  it("reports unchecked when no Mise executable is found and still succeeds", async () => {
    process.env.PATH = "/nonexistent";
    const client = createVariantClient({ cwd: root, worktree: false, miseBinPath: undefined });

    const result = await client.init({ mise: false });

    expect(result.bun).toMatchObject({ status: "unchecked", hint: [] });
    expect(result.file).toBe(join(root, "variants.yaml"));
  });
});

describe("init migrates a root checkout", () => {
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

  const clientFor = (cwd: string) => {
    const fake = fakeMise(join(root, "mise-home"), { configLs: "[]" });
    return createVariantClient({ cwd, miseBinPath: fake.binary, worktree: false });
  };

  const layoutClient = (cwd: string, mise: Parameters<typeof fakeMise>[1] = {}) => {
    const fake = fakeMise(join(root, "mise-home"), { configLs: "[]", ...mise });
    const client = createVariantClient({ cwd, miseBinPath: fake.binary, worktree: false });
    return { fake, client };
  };

  const checkoutOf = (origin?: string): string => {
    const checkout = join(root, "var-work");
    initRepo(checkout, origin);
    return checkout;
  };

  const stayed = (checkout: string): void => {
    expect(existsSync(join(checkout, "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api"))).toBe(false);
  };

  it.each([
    "git@github.com:acme/shop-api.git",
    "https://github.com/acme/shop-api.git",
  ])("keeps the directory and moves the checkout into shop-api for %s", async (origin) => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "README.md"), "hi\n");
    const before = statSync(checkout);

    const result = await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    const after = statSync(checkout);
    expect(after.dev).toBe(before.dev);
    expect(after.ino).toBe(before.ino);
    expect(existsSync(join(checkout, "shop-api", ".git"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api", "README.md"))).toBe(true);
    expect(existsSync(join(checkout, ".git"))).toBe(false);
    expect(existsSync(join(checkout, "README.md"))).toBe(false);
    expect(result.directory).toBe(join(checkout, "shop-api"));
    expect(result.layout?.worktrees).toEqual([]);
  });

  it("uses the directory basename when the checkout has no origin", async () => {
    const checkout = checkoutOf();
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    expect(existsSync(join(checkout, "var-work", "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "README.md"))).toBe(false);
  });

  it("moves into mainDir and writes the abbreviation of that name", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await clientFor(checkout).init({ bootstrap: "yes", mainDir: "api", mise: false });

    expect(existsSync(join(checkout, "api", "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api"))).toBe(false);
    expect(parseYaml(readFileSync(join(checkout, "api", "variants.yaml"), "utf8")).variant.abbr).toBe("a");
  });

  it.each(["a/b", "..", ""])("refuses mainDir %p before moving", async (mainDir) => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mainDir, mise: false })).rejects.toThrow(/mainDir/);

    stayed(checkout);
    expect(existsSync(join(checkout, "a"))).toBe(false);
  });

  it("moves dotfiles with the rest of the checkout", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, ".gitignore"), "node_modules\n");
    mkdirSync(join(checkout, ".github"));
    writeFileSync(join(checkout, ".github", "workflows.yml"), "name: ci\n");
    mkdirSync(join(checkout, "src"));
    writeFileSync(join(checkout, "src", "index.ts"), "export {};\n");

    await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    for (const name of [".git", ".gitignore", ".github", "src"]) {
      expect(existsSync(join(checkout, "shop-api", name))).toBe(true);
      expect(existsSync(join(checkout, name))).toBe(false);
    }
  });

  it("leaves .specstory, _ref, _reference, and _v-* at the root", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    mkdirSync(join(checkout, ".specstory"));
    writeFileSync(join(checkout, ".specstory", "history.md"), "note\n");
    mkdirSync(join(checkout, "_ref"));
    writeFileSync(join(checkout, "_ref", "note.md"), "ref\n");
    mkdirSync(join(checkout, "_reference"));
    mkdirSync(join(checkout, "_v-feature"));
    writeFileSync(join(checkout, "_refresh"), "move\n");
    writeFileSync(join(checkout, "_v"), "move\n");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    for (const name of [".specstory", "_ref", "_reference", "_v-feature"]) {
      expect(existsSync(join(checkout, name)), name).toBe(true);
      expect(existsSync(join(checkout, "shop-api", name)), name).toBe(false);
    }
    expect(readFileSync(join(checkout, ".specstory", "history.md"), "utf8")).toBe("note\n");
    for (const name of ["README.md", "_refresh", "_v"]) {
      expect(existsSync(join(checkout, "shop-api", name)), name).toBe(true);
      expect(existsSync(join(checkout, name)), name).toBe(false);
    }
  });

  it("leaves an existing mise.local.toml at the root and reports exists", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, "mise.local.toml"), "secret = true\n");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    const result = await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    expect(readFileSync(join(checkout, "mise.local.toml"), "utf8")).toBe("secret = true\n");
    expect(existsSync(join(checkout, "shop-api", "mise.local.toml"))).toBe(false);
    expect(existsSync(join(checkout, "shop-api", "README.md"))).toBe(true);
    expect(result).toMatchObject({
      layout: { miseLocal: { status: "exists", file: join(checkout, "mise.local.toml") } },
    });
  });

  it("refuses a directory that is not a git checkout and moves nothing", async () => {
    const checkout = join(root, "var-work");
    mkdirSync(checkout);
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      "Migrate to workspace layout needs a git checkout at this folder.",
    );

    stayed(checkout);
  });

  it("refuses a checkout whose .git is a file and moves nothing", async () => {
    const primary = join(root, "primary");
    initRepo(primary, "git@github.com:acme/shop-api.git");
    git(primary, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const linked = join(root, "linked");
    git(primary, ["worktree", "add", "-q", linked]);
    writeFileSync(join(linked, "README.md"), "hi\n");

    await expect(clientFor(linked).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      "Migrate to workspace layout needs a git checkout at this folder.",
    );

    expect(existsSync(join(linked, "README.md"))).toBe(true);
    expect(existsSync(join(linked, "shop-api"))).toBe(false);
  });

  it("refuses a subdirectory of a checkout and moves nothing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    const nested = join(checkout, "nested");
    mkdirSync(nested);
    writeFileSync(join(nested, "README.md"), "hi\n");

    await expect(clientFor(nested).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      "Migrate to workspace layout needs a git checkout at this folder.",
    );

    expect(existsSync(join(nested, "README.md"))).toBe(true);
    expect(existsSync(join(nested, "shop-api"))).toBe(false);
  });

  it("moves a linked worktree beside the checkout and keeps its branch and uncommitted files", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const other = join(root, "other");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", other]);
    writeFileSync(join(other, "notes.txt"), "draft\n");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    const result = await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    const landed = join(checkout, "other");
    expect(existsSync(other)).toBe(false);
    expect(readFileSync(join(landed, "notes.txt"), "utf8")).toBe("draft\n");
    expect(execFileSync("git", ["-C", landed, "branch", "--show-current"], { encoding: "utf8" }).trim()).toBe(
      "feature",
    );
    execFileSync("git", ["-C", landed, "status"], { stdio: "ignore" });
    execFileSync("git", ["-C", join(checkout, "shop-api"), "status"], { stdio: "ignore" });
    const listed = execFileSync("git", ["-C", join(checkout, "shop-api"), "worktree", "list"], { encoding: "utf8" });
    expect(listed).toContain(join(checkout, "shop-api"));
    expect(listed).toContain(landed);
    expect(listed).not.toContain(`${other}\n`);
    expect(existsSync(join(checkout, "shop-api", "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api", ".git"))).toBe(true);
    expect(result.layout?.worktrees).toEqual([{ from: other, to: landed }]);
  });

  it("keeps a linked worktree that is already beside the checkout", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const feature = join(checkout, "_v-feature");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", feature]);
    writeFileSync(join(feature, "keep.txt"), "stay\n");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    const result = await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    expect(readFileSync(join(feature, "keep.txt"), "utf8")).toBe("stay\n");
    expect(existsSync(join(checkout, "shop-api", "_v-feature"))).toBe(false);
    execFileSync("git", ["-C", feature, "status"], { stdio: "ignore" });
    const listed = execFileSync("git", ["-C", join(checkout, "shop-api"), "worktree", "list"], { encoding: "utf8" });
    expect(listed).toContain(feature);
    expect(existsSync(join(checkout, "shop-api", "README.md"))).toBe(true);
    expect(result.layout?.worktrees).toEqual([{ from: feature, to: feature }]);
  });

  it("keeps a direct child worktree and moves a directory that is not a worktree", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const feature = join(checkout, "feature");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", feature]);
    mkdirSync(join(checkout, "notes"));
    writeFileSync(join(checkout, "notes", "plain.txt"), "note\n");
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    expect(existsSync(join(feature, ".git"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api", "feature"))).toBe(false);
    expect(readFileSync(join(checkout, "shop-api", "notes", "plain.txt"), "utf8")).toBe("note\n");
    expect(existsSync(join(checkout, "shop-api", "README.md"))).toBe(true);
    execFileSync("git", ["-C", feature, "status"], { stdio: "ignore" });
  });

  it("moves a nested linked worktree beside the checkout and leaves the parent directory in the checkout", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const nested = join(checkout, "trees", "feature");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", nested]);
    writeFileSync(join(checkout, "trees", "leftover.txt"), "left\n");

    await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    const landed = join(checkout, "feature");
    expect(existsSync(nested)).toBe(false);
    expect(existsSync(join(checkout, "trees"))).toBe(false);
    execFileSync("git", ["-C", landed, "status"], { stdio: "ignore" });
    expect(readFileSync(join(checkout, "shop-api", "trees", "leftover.txt"), "utf8")).toBe("left\n");
    const listed = execFileSync("git", ["-C", join(checkout, "shop-api"), "worktree", "list"], { encoding: "utf8" });
    expect(listed).toContain(landed);
    expect(listed).not.toContain(nested);
  });

  it("ignores a linked worktree whose directory is missing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const gone = join(root, "gone");
    git(checkout, ["worktree", "add", "-q", "-b", "gone", gone]);
    rmSync(gone, { recursive: true, force: true });

    const result = await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    expect(existsSync(gone)).toBe(false);
    expect(result.layout?.worktrees ?? []).not.toContainEqual(expect.objectContaining({ from: gone }));
    expect(result.layout?.worktrees ?? []).not.toContainEqual(expect.objectContaining({ to: gone }));
  });

  it("refuses a locked worktree that must move and moves nothing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const other = join(root, "other");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", other]);
    git(checkout, ["worktree", "lock", other]);
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      `Cannot migrate: worktree ${other} is locked.`,
    );

    expect(existsSync(other)).toBe(true);
    expect(existsSync(join(checkout, ".git"))).toBe(true);
    expect(existsSync(join(checkout, "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api"))).toBe(false);
    expect(existsSync(join(checkout, "other"))).toBe(false);
  });

  it("keeps a locked worktree that is already beside the checkout", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const feature = join(checkout, "feature");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", feature]);
    git(checkout, ["worktree", "lock", feature]);
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await clientFor(checkout).init({ bootstrap: "yes", mise: false });

    expect(existsSync(join(feature, ".git"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api", "feature"))).toBe(false);
    execFileSync("git", ["-C", feature, "status"], { stdio: "ignore" });
  });

  it("refuses a worktree that would land on the checkout directory and moves nothing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const other = join(root, "shop-api");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", other]);
    writeFileSync(join(checkout, "README.md"), "hi\n");
    const dest = join(checkout, "shop-api");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      `Cannot migrate: worktree ${other} would land on ${dest}.`,
    );

    expect(existsSync(other)).toBe(true);
    expect(existsSync(join(checkout, ".git"))).toBe(true);
    expect(existsSync(dest)).toBe(false);
  });

  it("refuses a later worktree that shares a directory name and moves nothing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const first = join(root, "a", "feature");
    const second = join(root, "b", "feature");
    mkdirSync(dirname(first), { recursive: true });
    mkdirSync(dirname(second), { recursive: true });
    git(checkout, ["worktree", "add", "-q", "-b", "feature-a", first]);
    git(checkout, ["worktree", "add", "-q", "-b", "feature-b", second]);
    const dest = join(checkout, "feature");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      `Cannot migrate: worktree ${second} would land on ${dest}.`,
    );

    expect(existsSync(first)).toBe(true);
    expect(existsSync(second)).toBe(true);
    expect(existsSync(dest)).toBe(false);
    expect(existsSync(join(checkout, ".git"))).toBe(true);
  });

  it("refuses a worktree whose destination already exists and moves nothing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const elsewhere = join(root, "elsewhere", "other");
    mkdirSync(dirname(elsewhere), { recursive: true });
    git(checkout, ["worktree", "add", "-q", "-b", "feature", elsewhere]);
    mkdirSync(join(checkout, "other"));
    writeFileSync(join(checkout, "other", "taken.txt"), "taken\n");
    const dest = join(checkout, "other");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      `Cannot migrate: worktree ${elsewhere} would land on ${dest}.`,
    );

    expect(existsSync(elsewhere)).toBe(true);
    expect(readFileSync(join(dest, "taken.txt"), "utf8")).toBe("taken\n");
    expect(existsSync(join(checkout, ".git"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api"))).toBe(false);
  });

  it.each([
    ".agents",
    ".vscode",
    "AGENTS.md",
    "CONTRIBUTING.md",
    "CLAUDE.md",
  ])("refuses when the parent %s symlink points into the checkout", async (name) => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    writeFileSync(join(checkout, "inside.txt"), "x\n");
    symlinkSync(join(checkout, "inside.txt"), join(root, name));
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      "This folder is already the main checkout of a workspace.",
    );

    stayed(checkout);
  });

  it("refuses when the checkout directory already exists and moves nothing", async () => {
    const checkout = checkoutOf("git@github.com:acme/shop-api.git");
    mkdirSync(join(checkout, "shop-api"));
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await expect(clientFor(checkout).init({ bootstrap: "yes", mise: false })).rejects.toThrow(
      `Cannot migrate: ${join(checkout, "shop-api")} already exists.`,
    );

    expect(existsSync(join(checkout, "README.md"))).toBe(true);
    expect(readdirSync(join(checkout, "shop-api"))).toEqual([]);
  });

  const origin = "git@github.com:acme/shop-api.git";

  it("links the default names that exist and reports the missing ones", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "AGENTS.md"), "agents\n");
    writeFileSync(join(checkout, "CONTRIBUTING.md"), "contributing\n");

    const result = await layoutClient(checkout).client.init({ bootstrap: "yes", mise: false });

    expect(readlinkSync(join(checkout, "AGENTS.md"))).toBe(join("shop-api", "AGENTS.md"));
    expect(readlinkSync(join(checkout, "CONTRIBUTING.md"))).toBe(join("shop-api", "CONTRIBUTING.md"));
    expect(readFileSync(join(checkout, "shop-api", "AGENTS.md"), "utf8")).toBe("agents\n");
    expect(readFileSync(join(checkout, "shop-api", "CONTRIBUTING.md"), "utf8")).toBe("contributing\n");
    expect(result.layout?.symlinks?.filter((link) => link.status === "missing").map((link) => link.name)).toEqual([
      ".agents",
      ".vscode",
      "CLAUDE.md",
    ]);
  });

  it("links only the names in symlinks", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "AGENTS.md"), "agents\n");
    writeFileSync(join(checkout, "CONTRIBUTING.md"), "contributing\n");

    const result = await layoutClient(checkout).client.init({
      bootstrap: "yes",
      symlinks: "AGENTS.md",
      mise: false,
    });

    expect(readlinkSync(join(checkout, "AGENTS.md"))).toBe(join("shop-api", "AGENTS.md"));
    expect(existsSync(join(checkout, "CONTRIBUTING.md"))).toBe(false);
    expect(result.layout?.symlinks?.map((link) => link.name)).toEqual(["AGENTS.md"]);
  });

  it("moves the checkout and creates no link when symlinks is empty", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "AGENTS.md"), "agents\n");

    const result = await layoutClient(checkout).client.init({ bootstrap: "yes", symlinks: "", mise: false });

    expect(existsSync(join(checkout, "shop-api", "AGENTS.md"))).toBe(true);
    expect(existsSync(join(checkout, "AGENTS.md"))).toBe(false);
    expect(result.layout?.symlinks).toEqual([]);
  });

  it("refuses an unsafe symlink name before moving", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "README.md"), "hi\n");

    await expect(
      layoutClient(checkout).client.init({ bootstrap: "yes", symlinks: "../x", mise: false }),
    ).rejects.toThrow(/Invalid symlinks entry/);

    stayed(checkout);
  });

  it("writes mise.local.toml placeholders and points variants.yaml at them", async () => {
    const checkout = checkoutOf(origin);
    const file = join(checkout, "mise.local.toml");
    const env = [
      "POSTGRES_HOST=127.0.0.1",
      "POSTGRES_PORT=5432",
      "POSTGRES_DB=sa",
      "POSTGRES_USER=<your-user>",
      "POSTGRES_PASSWORD=<your-password>",
    ].join("\n");
    const { client } = layoutClient(checkout, {
      env,
      set: env
        .split("\n")
        .map((line) => `${line.replace("=", " ")} ${file}`)
        .join("\n"),
    });

    await client.init({ bootstrap: "yes", mise: false });

    const text = readFileSync(file, "utf8");
    expect(text).toContain('POSTGRES_DB = "sa"');
    expect(text).toContain('POSTGRES_PASSWORD = "<your-password>"');
    expect(readFileSync(join(checkout, "shop-api", "variants.yaml"), "utf8")).toContain(
      "password: ${POSTGRES_PASSWORD} # from ../mise.local.toml",
    );
  });

  it("trusts the checkout when miseTrust is yes and installs nothing", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "mise.toml"), "[tools]\n");
    const { fake, client } = layoutClient(checkout);
    const main = join(checkout, "shop-api");

    const result = await client.init({ bootstrap: "yes", miseTrust: "yes" });

    expect(result.layout?.miseTrust).toMatchObject({ status: "trusted" });
    const calls = fake.calls();
    const trust = calls.indexOf(`-C ${main} trust --all`);
    expect(trust).toBeGreaterThanOrEqual(0);
    expect(trust).toBeLessThan(calls.findIndex((call) => call.startsWith(`-C ${main} env`)));
    expect(fake.callsOf("install")).toEqual([]);
  });

  it("reports the checkout as not trusted by default", async () => {
    const checkout = checkoutOf(origin);

    const result = await layoutClient(checkout).client.init({ bootstrap: "yes", mise: false });

    expect(result.layout?.miseTrust).toMatchObject({
      status: "skipped",
      message: expect.stringContaining("not trusted"),
    });
  });

  it("names how to trust an untrusted checkout and keeps the move", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "mise.toml"), "[tools]\n");
    writeFileSync(join(checkout, "AGENTS.md"), "agents\n");
    const main = join(checkout, "shop-api");
    const { client } = layoutClient(checkout);
    writeFileSync(
      join(root, "mise-home", "fake-mise-state", "env-failure"),
      `mise ERROR Config files in ${main}/mise.toml are not trusted.\n`,
    );

    const failure = await client.init({ bootstrap: "yes" }).catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    const message = (failure as Error).message;
    expect(message).toContain(main);
    expect(message).toContain("--mise-trust=yes");
    expect(message).toContain("mise trust");
    expect(message).toContain(`variant -C ${main} init`);
    expect(existsSync(join(main, "mise.toml"))).toBe(true);
    expect(lstatSync(join(checkout, "AGENTS.md")).isSymbolicLink()).toBe(true);
    expect(existsSync(join(checkout, "mise.local.toml"))).toBe(true);
  });

  it("warns once when the directory is under /tmp", async () => {
    const checkout = checkoutOf(origin);
    const events: LogEvent[] = [];
    setLogSink((event) => events.push(event));
    try {
      await layoutClient(checkout).client.init({ bootstrap: "yes", mise: false });
    } finally {
      setLogSink(undefined);
    }

    const found = events.filter((event) => event.level === "warn" && /temporary directory/.test(event.message));
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain(checkout);
    expect(found[0]?.message).toContain("mise trust");
  });

  it("writes the prefix only inside the checkout", async () => {
    const checkout = checkoutOf(origin);

    await layoutClient(checkout).client.init({ bootstrap: "yes", prefix: "wt-", mise: false });

    expect(parseYaml(readFileSync(join(checkout, "shop-api", "variants.yaml"), "utf8")).variant.prefix).toBe("wt-");
    expect(readFileSync(join(checkout, "shop-api", ".gitignore"), "utf8")).toContain("wt-*");
    expect(existsSync(join(checkout, "variants.yaml"))).toBe(false);
  });

  it("skips an existing variants.yaml and still runs the other steps", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "variants.yaml"), "variant:\n  prefix: x-\n");

    const kept = await layoutClient(checkout).client.init({ bootstrap: "yes", mise: false });

    expect(readFileSync(join(checkout, "shop-api", "variants.yaml"), "utf8")).toBe("variant:\n  prefix: x-\n");
    expect(kept.file).toBeNull();
    expect(existsSync(join(checkout, "mise.local.toml"))).toBe(true);
    expect(readFileSync(join(checkout, "shop-api", ".gitignore"), "utf8")).toContain("_v-*");
  });

  it("replaces an existing variants.yaml when force is set", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "variants.yaml"), "variant:\n  prefix: x-\n");

    const replaced = await layoutClient(checkout).client.init({ bootstrap: "yes", force: true, mise: false });

    expect(replaced.file).toBe(join(checkout, "shop-api", "variants.yaml"));
    expect(parseYaml(readFileSync(join(checkout, "shop-api", "variants.yaml"), "utf8")).variant.prefix).toBe("_v-");
  });

  it("returns layout with the checkout directory", async () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "AGENTS.md"), "agents\n");

    const result = await layoutClient(checkout).client.init({ bootstrap: "yes", mise: false });

    expect(result.directory).toBe(join(checkout, "shop-api"));
    expect(result.layout).toMatchObject({
      root: checkout,
      main: join(checkout, "shop-api"),
      miseLocal: { status: "created", file: join(checkout, "mise.local.toml") },
      miseTrust: { status: "skipped" },
    });
    expect(result.layout?.symlinks?.some((link) => link.name === "AGENTS.md" && link.status === "created")).toBe(true);
  });

  it("stops a failed second rename, names that entry, and keeps the root", () => {
    const checkout = checkoutOf(origin);
    writeFileSync(join(checkout, "aaa.txt"), "a\n");
    writeFileSync(join(checkout, "zzz.txt"), "z\n");
    const main = join(checkout, "shop-api");
    let moved: string | undefined;
    let failing: string | undefined;
    let calls = 0;

    let message = "";
    try {
      initProject(
        {
          cwd: checkout,
          rename: (from, to) => {
            calls += 1;
            const entry = basename(from);
            if (calls === 2) {
              failing = entry;
              throw new Error("EPERM");
            }
            moved = entry;
            renameSync(from, to);
          },
        },
        { bootstrap: "yes", mise: false },
      );
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain(`Cannot migrate: failed to move ${failing}`);
    expect(moved).toBeDefined();
    expect(existsSync(join(main, moved ?? ""))).toBe(true);
    expect(existsSync(join(checkout, failing ?? ""))).toBe(true);
    expect(existsSync(checkout)).toBe(true);
  });

  it("keeps a relocated worktree when a checkout entry cannot be moved", () => {
    const checkout = checkoutOf(origin);
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const other = join(root, "other");
    git(checkout, ["worktree", "add", "-q", "-b", "feature", other]);
    writeFileSync(join(checkout, "README.md"), "hi\n");

    let message = "";
    try {
      initProject(
        {
          cwd: checkout,
          rename: () => {
            throw new Error("EPERM");
          },
        },
        { bootstrap: "yes", mise: false },
      );
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("Cannot migrate: failed to move");
    expect(existsSync(join(checkout, "other"))).toBe(true);
    expect(existsSync(other)).toBe(false);
    expect(existsSync(join(checkout, "README.md"))).toBe(true);
    expect(existsSync(checkout)).toBe(true);
  });

  it("keeps the earlier worktree when a later worktree move fails", () => {
    const checkout = checkoutOf(origin);
    git(checkout, ["commit", "-q", "--allow-empty", "-m", "initial"]);
    const first = join(root, "first");
    const second = join(root, "second");
    git(checkout, ["worktree", "add", "-q", "-b", "feature-a", first]);
    git(checkout, ["worktree", "add", "-q", "-b", "feature-b", second]);
    writeFileSync(join(checkout, "README.md"), "hi\n");

    let message = "";
    try {
      initProject(
        {
          cwd: checkout,
          moveWorktree: (from, to) => {
            if (from === second) {
              throw new Error("disk full");
            }
            execFileSync("git", ["-C", checkout, "worktree", "move", from, to], { stdio: "ignore" });
          },
        },
        { bootstrap: "yes", mise: false },
      );
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain(`Cannot migrate: failed to move worktree ${second}.`);
    expect(message).toContain("disk full");
    expect(existsSync(join(checkout, "first"))).toBe(true);
    expect(existsSync(first)).toBe(false);
    expect(existsSync(second)).toBe(true);
    expect(existsSync(join(checkout, ".git"))).toBe(true);
    expect(existsSync(join(checkout, "README.md"))).toBe(true);
    expect(existsSync(join(checkout, "shop-api"))).toBe(false);
  });
});
