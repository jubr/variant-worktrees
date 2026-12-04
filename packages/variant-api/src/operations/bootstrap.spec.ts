import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parse as parseToml } from "smol-toml";
import { loadConfig } from "variant-config";
import { parse as parseYaml } from "yaml";
import { createVariantClient } from "../index.js";
import { type LogEvent, setLogSink } from "../log.js";
import { fakeMise } from "../test/mise-mock.js";
import type { BootstrapProgress } from "../types.js";
import { checkoutName } from "./bootstrap.js";

/** Specification: openspec/specs/variant-api/bootstrap/spec.md */

describe("bootstrap names", () => {
  it.each([
    ["https://github.com/jubr/variant-worktrees.git", "variant-worktrees"],
    ["git@github.com:jubr/variant-worktrees.git", "variant-worktrees"],
    ["ssh://git@example.test:2222/acme/shop-api.git", "shop-api"],
    ["file:///srv/git/shop-api.git", "shop-api"],
    ["/srv/git/variant-worktrees/", "variant-worktrees"],
    ["https://example.test/acme/shop-api", "shop-api"],
    ["shop:api.git", "api"],
  ])("takes the checkout name of %s as %s", (url, expected) => {
    expect(checkoutName(url)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "/",
    ".git",
    "https://example.test/",
    "host:",
  ])("refuses the URL %p without a last segment", (url) => {
    expect(() => checkoutName(url)).toThrow(/URL/);
  });
});

let work: string;
let saved: NodeJS.ProcessEnv;

/** The variables detection reads; a test clears them so the machine's own database settings cannot decide a case. */
const DETECTED = /^(DATABASE_URL|(POSTGRES|MYSQL|MARIADB|SQLITE)_[A-Z]+)$/;

beforeEach(() => {
  work = realpathSync(mkdtempSync(join("/tmp", "variant-bootstrap-")));
  saved = { ...process.env };
  for (const name of Object.keys(process.env)) {
    if (DETECTED.test(name)) {
      delete process.env[name];
    }
  }
});

afterEach(() => {
  setLogSink(undefined);
  process.env = saved;
  rmSync(work, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();

/** A repository `<work>/remotes/<name>` with the given files, committed, to clone from. */
const remote = (name: string, files: Record<string, string> = { "README.md": "hello\n" }): string => {
  const path = join(work, "remotes", name);
  mkdirSync(path, { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main", path]);
  git(path, "config", "user.email", "variant@example.test");
  git(path, "config", "user.name", "Variant Tests");
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(path, file)), { recursive: true });
    writeFileSync(join(path, file), content);
  }
  git(path, "add", "-A");
  git(path, "commit", "-q", "-m", "initial");
  return path;
};

/** The directory bootstrap acts in: empty, with a fake Mise beside it. */
const setup = (mise: Parameters<typeof fakeMise>[1] = {}) => {
  const dir = join(work, "dir");
  mkdirSync(dir, { recursive: true });
  const fake = fakeMise(work, { configLs: "[]", ...mise });
  const client = createVariantClient({ cwd: dir, miseBinPath: fake.binary, worktree: false });
  return { dir, fake, client };
};

describe("bootstrap clone", () => {
  it("clones into a root named after the abbreviation of the checkout", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    const result = await client.bootstrap({ url });

    expect(result).toMatchObject({ abbr: "sa", root: join(dir, "sa"), main: join(dir, "sa", "shop-api"), url });
    expect(readFileSync(join(dir, "sa", "shop-api", "README.md"), "utf8")).toBe("hello\n");
  });
  it("uses an explicit abbreviation as the root", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    const result = await client.bootstrap({ url, abbr: "shop" });

    expect(result).toMatchObject({ abbr: "shop", root: join(dir, "shop") });
    expect(existsSync(join(dir, "shop", "shop-api", "README.md"))).toBe(true);
  });

  it("clones into an explicit root with missing parents", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    const result = await client.bootstrap({ url, root: "work/area" });

    expect(result.main).toBe(join(dir, "work", "area", "shop-api"));
    expect(result.abbr).toBe("sa");
    expect(existsSync(join(dir, "work", "area", "shop-api", "README.md"))).toBe(true);
  });

  it("keeps the files of an existing root", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();
    mkdirSync(join(dir, "sa"));
    writeFileSync(join(dir, "sa", "notes.txt"), "mine\n");

    await client.bootstrap({ url });

    expect(readFileSync(join(dir, "sa", "notes.txt"), "utf8")).toBe("mine\n");
    expect(existsSync(join(dir, "sa", "shop-api", "README.md"))).toBe(true);
  });

  it.each(["Shop", "a.b", "", "-a", "a--b"])("refuses the abbreviation %p before creating anything", async (abbr) => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    await expect(client.bootstrap({ url, abbr })).rejects.toThrow(/abbr/);

    expect(existsSync(join(dir, "sa"))).toBe(false);
    expect(existsSync(join(dir, abbr))).toBe(abbr === "");
  });

  it("refuses an existing checkout and changes nothing", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();
    mkdirSync(join(dir, "sa", "shop-api"), { recursive: true });
    writeFileSync(join(dir, "sa", "shop-api", "keep.txt"), "kept\n");

    await expect(client.bootstrap({ url })).rejects.toThrow(join(dir, "sa", "shop-api"));

    expect(readFileSync(join(dir, "sa", "shop-api", "keep.txt"), "utf8")).toBe("kept\n");
  });

  it("refuses a URL without a name before creating anything", async () => {
    const { dir, client } = setup();

    await expect(client.bootstrap({ url: "https://example.test/" })).rejects.toThrow(/URL/);
    await expect(client.bootstrap({ url: "  " })).rejects.toThrow(/url/);

    expect(existsSync(join(dir, "example.test"))).toBe(false);
  });

  it("removes a root it created when the clone fails, with the message of git", async () => {
    const { dir, client } = setup();

    await expect(client.bootstrap({ url: join(work, "remotes", "missing") })).rejects.toThrow(/missing|repository/i);

    expect(existsSync(join(dir, "missing"))).toBe(false);
  });

  it("leaves an existing root as it was when the clone fails", async () => {
    const { dir, client } = setup();
    mkdirSync(join(dir, "m"));
    writeFileSync(join(dir, "m", "notes.txt"), "mine\n");

    await expect(client.bootstrap({ url: join(work, "remotes", "missing") })).rejects.toThrow();

    expect(readFileSync(join(dir, "m", "notes.txt"), "utf8")).toBe("mine\n");
  });
});

/** Collects the log events of one call. */
const logged = (): LogEvent[] => {
  const events: LogEvent[] = [];
  setLogSink((event) => events.push(event));
  return events;
};

/** The warning that Mise trust does not work in a temporary directory, which every test in `/tmp` also gets. */
const TEMPORARY_WARNING = /temporary directory/;

/** The warnings of a call, without the one about the temporary directory the tests work in. */
const warnings = (events: LogEvent[]): LogEvent[] =>
  events.filter((event) => event.level === "warn" && !TEMPORARY_WARNING.test(event.message));

const AGENT_FILES = { ".agents/skills/a.md": "skill\n", "AGENTS.md": "agents\n", "CONTRIBUTING.md": "contributing\n" };

/** Collects the progress events of one call. */
const progress = (): { events: BootstrapProgress[]; onProgress: (event: BootstrapProgress) => void } => {
  const events: BootstrapProgress[] = [];
  return { events, onProgress: (event) => events.push(event) };
};

describe("bootstrap progress", () => {
  it("reports each step before it runs, in order", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();
    const { events, onProgress } = progress();
    const clonedBefore: boolean[] = [];
    const watching = (event: BootstrapProgress) => {
      clonedBefore.push(existsSync(join(dir, "sa", "shop-api", "AGENTS.md")));
      onProgress(event);
    };

    await client.bootstrap({ url, miseTrust: "yes", onProgress: watching });

    const main = join(dir, "sa", "shop-api");
    expect(events.map((event) => event.step)).toEqual([
      "start",
      "clone",
      "symlink",
      "symlink",
      "symlink",
      "symlink",
      "symlink",
      "mise-local",
      "mise-trust-file",
      "mise-trust-clone",
      "init",
      "init-result",
    ]);
    expect(events[0]).toEqual({
      step: "start",
      directory: dir,
      root: join(dir, "sa"),
      abbr: "sa",
      url,
      main,
      branch: "main",
    });
    expect(events[1]).toEqual({ step: "clone", url, main, branch: "main" });
    expect(events.filter((event) => event.step === "symlink").map((event) => [event.name, event.status])).toEqual([
      [".agents", "created"],
      [".vscode", "missing"],
      ["AGENTS.md", "created"],
      ["CONTRIBUTING.md", "created"],
      ["CLAUDE.md", "missing"],
    ]);
    expect(events[7]).toEqual({ step: "mise-local", status: "created", file: join(dir, "sa", "mise.local.toml") });
    expect(events[9]).toEqual({ step: "mise-trust-clone", status: "trusted", main });
    expect(events[10]).toEqual({ step: "init", main });
    expect(events[11]).toMatchObject({ step: "init-result", result: { directory: main } });
    expect(events[4]).toEqual({
      step: "symlink",
      name: "AGENTS.md",
      status: "created",
      path: join(dir, "sa", "AGENTS.md"),
      target: join("shop-api", "AGENTS.md"),
    });
    // the clone does not exist when "start" is reported, and exists from the first link on
    expect(clonedBefore[0]).toBe(false);
    expect(clonedBefore[1]).toBe(false);
    expect(clonedBefore[2]).toBe(true);
  });

  it("reports a kept Mise file and a clone left untrusted", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();
    mkdirSync(join(dir, "sa"));
    writeFileSync(join(dir, "sa", "mise.local.toml"), "# mine\n");
    const { events, onProgress } = progress();

    await client.bootstrap({ url, symlinks: "", onProgress });

    expect(events.map((event) => event.step)).toEqual([
      "start",
      "clone",
      "mise-local",
      "mise-trust-clone",
      "init",
      "init-result",
    ]);
    expect(events[2]).toEqual({ step: "mise-local", status: "exists", file: join(dir, "sa", "mise.local.toml") });
    expect(events[3]).toEqual({ step: "mise-trust-clone", status: "skipped", main: join(dir, "sa", "shop-api") });
  });

  it("reports the branch of the option in start and clone", async () => {
    const url = remote("shop-api");
    git(url, "branch", "develop");
    const { client } = setup();
    const { events, onProgress } = progress();

    await client.bootstrap({ url, branch: "develop", onProgress });

    expect(events[0]).toMatchObject({ step: "start", branch: "develop" });
    expect(events[1]).toMatchObject({ step: "clone", branch: "develop" });
  });

  it("reports the default branch of the remote when none was asked for", async () => {
    const url = remote("shop-api");
    git(url, "checkout", "-q", "-b", "master");
    git(url, "branch", "-D", "main");
    const { client } = setup();
    const { events, onProgress } = progress();

    const result = await client.bootstrap({ url, onProgress });

    expect(events[0]).toMatchObject({ step: "start", branch: "master" });
    expect(git(result.main, "rev-parse", "--abbrev-ref", "HEAD")).toBe("master");
  });

  it("reports no branch when the remote cannot be asked for its default", async () => {
    const { client } = setup();
    const { events, onProgress } = progress();

    await expect(client.bootstrap({ url: join(work, "remotes", "missing"), onProgress })).rejects.toThrow();

    expect(events[0]).toMatchObject({ step: "start" });
    expect(events[0]).not.toHaveProperty("branch");
  });

  it("reports nothing when it refuses", async () => {
    const url = remote("shop-api");
    const { client } = setup();
    const { events, onProgress } = progress();

    await expect(client.bootstrap({ url, abbr: "Shop", onProgress })).rejects.toThrow(/abbr/);

    expect(events).toEqual([]);
  });
});

describe("bootstrap branch", () => {
  const withBranches = (): string => {
    const url = remote("shop-api");
    git(url, "checkout", "-q", "-b", "develop");
    writeFileSync(join(url, "dev.txt"), "dev\n");
    git(url, "add", "-A");
    git(url, "commit", "-q", "-m", "develop");
    git(url, "checkout", "-q", "main");
    return url;
  };

  it("checks out the branch of the option", async () => {
    const url = withBranches();
    const { client } = setup();

    const result = await client.bootstrap({ url, branch: "develop" });

    expect(git(result.main, "rev-parse", "--abbrev-ref", "HEAD")).toBe("develop");
    expect(existsSync(join(result.main, "dev.txt"))).toBe(true);
  });

  it("checks out the default branch of the remote without the option", async () => {
    const url = withBranches();
    const { client } = setup();

    const result = await client.bootstrap({ url });

    expect(git(result.main, "rev-parse", "--abbrev-ref", "HEAD")).toBe("main");
    expect(existsSync(join(result.main, "dev.txt"))).toBe(false);
  });

  it("fails with the message of git for a branch the remote lacks and removes the root it created", async () => {
    const url = withBranches();
    const { dir, client } = setup();

    await expect(client.bootstrap({ url, branch: "nope" })).rejects.toThrow(/nope/);

    expect(existsSync(join(dir, "sa"))).toBe(false);
  });

  it.each(["", "  ", "-x", "--upload-pack=x"])("refuses the branch %p before creating anything", async (branch) => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    await expect(client.bootstrap({ url, branch })).rejects.toThrow(/branch/);

    expect(existsSync(join(dir, "sa"))).toBe(false);
  });
});

describe("bootstrap checkout directory", () => {
  it("clones into the directory of mainDir, with the abbreviation and the links of that name", async () => {
    const url = remote("oven-sh-bun", AGENT_FILES);
    const { dir, client } = setup();

    const result = await client.bootstrap({ url, abbr: "bs", mainDir: "bun-slim" });

    expect(result).toMatchObject({ abbr: "bs", root: join(dir, "bs"), main: join(dir, "bs", "bun-slim") });
    expect(readFileSync(join(dir, "bs", "bun-slim", "AGENTS.md"), "utf8")).toBe("agents\n");
    expect(existsSync(join(dir, "bs", "oven-sh-bun"))).toBe(false);
    expect(readlinkSync(join(dir, "bs", "AGENTS.md"))).toBe(join("bun-slim", "AGENTS.md"));
    expect(existsSync(join(dir, "bs", "bun-slim", "variants.yaml"))).toBe(true);
  });

  it("derives the abbreviation and the root from mainDir", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    const result = await client.bootstrap({ url, mainDir: "bun-slim" });

    expect(result).toMatchObject({ abbr: "bs", root: join(dir, "bs"), main: join(dir, "bs", "bun-slim") });
    expect(parseYaml(readFileSync(join(result.main, "variants.yaml"), "utf8")).variant.abbr).toBe("bs");
  });

  it.each(["a/b", "..", ".", "", "  ", "a\\b"])("refuses mainDir %p before creating anything", async (mainDir) => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    await expect(client.bootstrap({ url, mainDir })).rejects.toThrow(/mainDir/);

    expect(existsSync(join(dir, "sa"))).toBe(false);
    expect(existsSync(join(dir, "b"))).toBe(false);
  });

  it("refuses an existing directory of that name and changes nothing", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();
    mkdirSync(join(dir, "bs", "bun-slim"), { recursive: true });

    await expect(client.bootstrap({ url, abbr: "bs", mainDir: "bun-slim" })).rejects.toThrow(
      join(dir, "bs", "bun-slim"),
    );
  });
});

describe("bootstrap symlinks", () => {
  it("links the default names that the clone has, relative into the checkout", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();

    const result = await client.bootstrap({ url });

    for (const name of [".agents", "AGENTS.md", "CONTRIBUTING.md"]) {
      expect(lstatSync(join(dir, "sa", name)).isSymbolicLink()).toBe(true);
      expect(readlinkSync(join(dir, "sa", name))).toBe(join("shop-api", name));
    }
    expect(readFileSync(join(dir, "sa", "AGENTS.md"), "utf8")).toBe("agents\n");
    expect(result.symlinks).toEqual([
      { name: ".agents", status: "created", path: join(dir, "sa", ".agents") },
      { name: ".vscode", status: "missing", path: join(dir, "sa", ".vscode") },
      { name: "AGENTS.md", status: "created", path: join(dir, "sa", "AGENTS.md") },
      { name: "CONTRIBUTING.md", status: "created", path: join(dir, "sa", "CONTRIBUTING.md") },
      { name: "CLAUDE.md", status: "missing", path: join(dir, "sa", "CLAUDE.md") },
    ]);
    expect(existsSync(join(dir, "sa", ".vscode"))).toBe(false);
  });

  it("logs a name of the default list that the clone lacks at debug and never at warn", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { client } = setup();
    const events = logged();

    await client.bootstrap({ url });

    const missing = events.filter((event) => /\.vscode|CLAUDE\.md/.test(event.message));
    expect(missing.map((event) => event.level)).toEqual(["debug", "debug"]);
    expect(warnings(events)).toEqual([]);
  });
  it("links only the names of an explicit list and warns about one the clone lacks", async () => {
    const url = remote("shop-api", { ...AGENT_FILES, "docs/a.md": "doc\n" });
    const { dir, client } = setup();
    const events = logged();

    const result = await client.bootstrap({ url, symlinks: " AGENTS.md, nothing-here ,docs," });

    expect(result.symlinks.map(({ name, status }) => [name, status])).toEqual([
      ["AGENTS.md", "created"],
      ["nothing-here", "missing"],
      ["docs", "created"],
    ]);
    expect(existsSync(join(dir, "sa", ".agents"))).toBe(false);
    const found = warnings(events);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("nothing-here");
    expect(found[0]?.message).toContain(join(dir, "sa", "shop-api"));
  });

  it("warns for a missing name of an explicit list that equals the default", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { client } = setup();
    const events = logged();

    await client.bootstrap({ url, symlinks: ".agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md" });

    expect(warnings(events).map((event) => event.message)).toEqual([
      expect.stringContaining(".vscode"),
      expect.stringContaining("CLAUDE.md"),
    ]);
  });

  it("creates no link for an empty list", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();

    const result = await client.bootstrap({ url, symlinks: "" });

    expect(result.symlinks).toEqual([]);
    expect(existsSync(join(dir, "sa", "AGENTS.md"))).toBe(false);
  });

  it("leaves an existing destination as it is, also a dangling link", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();
    mkdirSync(join(dir, "sa"));
    writeFileSync(join(dir, "sa", "AGENTS.md"), "mine\n");
    symlinkSync("nowhere", join(dir, "sa", "CONTRIBUTING.md"));

    const result = await client.bootstrap({ url });

    expect(result.symlinks.filter((link) => link.status === "exists").map((link) => link.name)).toEqual([
      "AGENTS.md",
      "CONTRIBUTING.md",
    ]);
    expect(readFileSync(join(dir, "sa", "AGENTS.md"), "utf8")).toBe("mine\n");
    expect(readlinkSync(join(dir, "sa", "CONTRIBUTING.md"))).toBe("nowhere");
  });

  it.each(["../x", "a/b", "..", ".", "a\\b"])("refuses the entry %p before creating anything", async (entry) => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();

    await expect(client.bootstrap({ url, symlinks: `AGENTS.md,${entry}` })).rejects.toThrow(/Invalid symlinks entry/);

    expect(existsSync(join(dir, "sa"))).toBe(false);
  });

  it("lets the checkout find the root through the AGENTS.md link", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();

    const result = await client.bootstrap({ url });

    expect(loadConfig({ cwd: result.main, env: {} }).variant.root).toBe(join(dir, "sa"));
  });
});

describe("bootstrap Mise file of the root", () => {
  it("writes the PostgreSQL placeholders with the abbreviation as database and no real secret", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    const result = await client.bootstrap({ url });

    const file = join(dir, "sa", "mise.local.toml");
    expect(result.miseLocal).toEqual({ status: "created", file });
    const text = readFileSync(file, "utf8");
    expect(parseToml(text)).toEqual({
      env: {
        POSTGRES_HOST: "127.0.0.1",
        POSTGRES_PORT: "5432",
        POSTGRES_DB: "sa",
        POSTGRES_USER: expect.stringMatching(/^<.+>$/),
        POSTGRES_PASSWORD: expect.stringMatching(/^<.+>$/),
      },
    });
    expect(text).toMatch(/^#.*replace/im);
  });

  it("uses an explicit abbreviation as the database", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    await client.bootstrap({ url, abbr: "shop" });

    expect(
      (parseToml(readFileSync(join(dir, "shop", "mise.local.toml"), "utf8")) as { env: Record<string, string> }).env
        .POSTGRES_DB,
    ).toBe("shop");
  });

  it("marks the file it wrote as trusted for Mise, and only that", async () => {
    const url = remote("shop-api");
    const { dir, fake, client } = setup();

    await client.bootstrap({ url });

    expect(fake.callsOf("trust")).toEqual([`-C ${join(dir, "sa")} trust ${join(dir, "sa", "mise.local.toml")}`]);
  });

  it("keeps an existing file and does not trust it", async () => {
    const url = remote("shop-api");
    const { dir, fake, client } = setup();
    mkdirSync(join(dir, "sa"));
    writeFileSync(join(dir, "sa", "mise.local.toml"), '[env]\nPOSTGRES_HOST = "mine"\n');

    const result = await client.bootstrap({ url });

    expect(result.miseLocal).toEqual({ status: "exists", file: join(dir, "sa", "mise.local.toml") });
    expect(readFileSync(join(dir, "sa", "mise.local.toml"), "utf8")).toBe('[env]\nPOSTGRES_HOST = "mine"\n');
    expect(fake.callsOf("trust")).toEqual([]);
  });
});

const POSTGRES_ENV = [
  "POSTGRES_HOST=127.0.0.1",
  "POSTGRES_PORT=5432",
  "POSTGRES_DB=sa",
  "POSTGRES_USER=<your-user>",
  "POSTGRES_PASSWORD=<your-password>",
  "",
].join("\n");

/** The fake Mise that reports the variables of the root `mise.local.toml` the way Mise would. */
const withRootVariables = () => {
  const file = join(work, "dir", "sa", "mise.local.toml");
  return setup({
    env: POSTGRES_ENV,
    set: POSTGRES_ENV.split("\n")
      .filter((line) => line !== "")
      .map((line) => `${line.replace("=", " ")} ${file}`)
      .join("\n"),
  });
};

describe("bootstrap init steps", () => {
  it("writes variants.yaml with references to the root variables, .gitignore and mise.toml in the clone", async () => {
    const url = remote("shop-api");
    const { client } = withRootVariables();

    const result = await client.bootstrap({ url });

    expect(result.init.directory).toBe(result.main);
    expect(result.init.file).toBe(join(result.main, "variants.yaml"));
    const text = readFileSync(join(result.main, "variants.yaml"), "utf8");
    const config = parseYaml(text);
    expect(config.variant).toMatchObject({ abbr: "sa", prefix: "_v-" });
    expect(config.db).toMatchObject({
      type: "postgres",
      host: "${POSTGRES_HOST}",
      user: "${POSTGRES_USER}",
      password: "${POSTGRES_PASSWORD}",
    });
    expect(text).toContain("password: ${POSTGRES_PASSWORD} # from ../mise.local.toml");
    expect(text).not.toContain("<your-password>");
    expect(readFileSync(join(result.main, ".gitignore"), "utf8")).toBe("_v-*\n");
    expect(readFileSync(join(result.main, "mise.toml"), "utf8")).toContain("packslip:jubr/variant-worktrees");
  });

  it("writes an explicit abbreviation to variants.yaml", async () => {
    const url = remote("shop-api");
    const { client } = setup();

    const result = await client.bootstrap({ url, abbr: "shop" });

    expect(parseYaml(readFileSync(join(result.main, "variants.yaml"), "utf8")).variant.abbr).toBe("shop");
    expect(result.init.detected?.abbr).toBe("shop");
  });

  it("passes the options of init: prefix and a skipped Mise step", async () => {
    const url = remote("shop-api");
    const { client } = setup();

    const result = await client.bootstrap({ url, prefix: "wt-", mise: false });

    expect(parseYaml(readFileSync(join(result.main, "variants.yaml"), "utf8")).variant.prefix).toBe("wt-");
    expect(readFileSync(join(result.main, ".gitignore"), "utf8")).toBe("wt-*\n");
    expect(existsSync(join(result.main, "mise.toml"))).toBe(false);
    expect(result.init.mise.status).toBe("skipped");
  });

  it("skips the file step for a clone that has a variants.yaml, and keeps that file", async () => {
    const url = remote("shop-api", { "variants.yaml": "variant:\n  prefix: x-\n" });
    const { client } = setup();

    const result = await client.bootstrap({ url });

    expect(readFileSync(join(result.main, "variants.yaml"), "utf8")).toBe("variant:\n  prefix: x-\n");
    expect(result.init.file).toBeNull();
    expect(readFileSync(join(result.main, ".gitignore"), "utf8")).toBe("_v-*\n");
  });

  it("replaces the variants.yaml of the clone with force", async () => {
    const url = remote("shop-api", { "variants.yaml": "variant:\n  prefix: x-\n" });
    const { client } = setup();

    const result = await client.bootstrap({ url, force: true });

    expect(result.init.file).toBe(join(result.main, "variants.yaml"));
    expect(parseYaml(readFileSync(join(result.main, "variants.yaml"), "utf8")).variant.prefix).toBe("_v-");
  });
});

describe("bootstrap Mise trust of the clone", () => {
  const fakeState = (name: string) => join(work, "fake-mise-state", name);

  it("trusts nothing of the clone by default and says so", async () => {
    const url = remote("shop-api", { "mise.toml": "[tools]\n" });
    const { fake, client } = setup();

    const result = await client.bootstrap({ url });

    expect(result.miseTrust).toMatchObject({ status: "skipped", message: expect.stringContaining("not trusted") });
    expect(fake.callsOf("trust").filter((call) => call.endsWith("--all"))).toEqual([]);
  });

  it("runs mise trust --all in the clone before the init steps and installs nothing", async () => {
    const url = remote("shop-api", { "mise.toml": "[tools]\n" });
    const { dir, fake, client } = setup();

    const result = await client.bootstrap({ url, miseTrust: "yes" });

    const main = join(dir, "sa", "shop-api");
    expect(result.miseTrust).toMatchObject({ status: "trusted" });
    const calls = fake.calls();
    const trust = calls.indexOf(`-C ${main} trust --all`);
    expect(trust).toBeGreaterThanOrEqual(0);
    expect(trust).toBeLessThan(calls.findIndex((call) => call.startsWith(`-C ${main} env`)));
    expect(fake.callsOf("install")).toEqual([]);
  });

  it("fails with the way forward when Mise refuses the clone, and keeps what was created", async () => {
    const url = remote("shop-api", { "mise.toml": "[tools]\n", "AGENTS.md": "a\n" });
    const { dir, client } = setup();
    const main = join(dir, "sa", "shop-api");
    writeFileSync(fakeState("env-failure"), `mise ERROR Config files in ${main}/mise.toml are not trusted.\n`);

    const failure = await client.bootstrap({ url }).catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    const message = (failure as Error).message;
    expect(message).toContain(main);
    expect(message).toContain("--mise-trust=yes");
    expect(message).toContain("mise trust");
    expect(message).toContain(`variant -C ${main} init`);
    expect(existsSync(join(main, "mise.toml"))).toBe(true);
    expect(lstatSync(join(dir, "sa", "AGENTS.md")).isSymbolicLink()).toBe(true);
    expect(existsSync(join(dir, "sa", "mise.local.toml"))).toBe(true);
  });

  it("fails with the message of Mise when the trust command fails, and keeps the clone", async () => {
    const url = remote("shop-api", { "mise.toml": "[tools]\n" });
    const { dir, client } = setup({ trustFailure: "mise ERROR cannot trust" });

    await expect(client.bootstrap({ url, miseTrust: "yes" })).rejects.toThrow(/cannot trust/);

    expect(existsSync(join(dir, "sa", "shop-api", "mise.toml"))).toBe(true);
  });

  it("rejects a trust token other than yes and no", async () => {
    const url = remote("shop-api");
    const { dir, client } = setup();

    await expect(client.bootstrap({ url, miseTrust: "true" as never })).rejects.toThrow(/miseTrust.*yes.*no/);

    expect(existsSync(join(dir, "sa"))).toBe(false);
  });
});

describe("bootstrap in a temporary directory", () => {
  it.each([
    "no",
    "yes",
  ] as const)("warns once that Mise trust does not work there, with --mise-trust %s", async (miseTrust) => {
    const url = remote("shop-api", { "mise.toml": "[tools]\n" });
    const { dir, client } = setup();
    const events = logged();

    await client.bootstrap({ url, miseTrust });

    const found = events.filter((event) => TEMPORARY_WARNING.test(event.message));
    expect(found.map((event) => event.level)).toEqual(["warn"]);
    expect(found[0]?.message).toContain("mise trust");
    expect(found[0]?.message).toContain(join(dir, "sa"));
  });

  it("refuses nothing: the clone, the links and the Mise file are made as before", async () => {
    const url = remote("shop-api", AGENT_FILES);
    const { dir, client } = setup();

    await client.bootstrap({ url });

    expect(existsSync(join(dir, "sa", "mise.local.toml"))).toBe(true);
    expect(lstatSync(join(dir, "sa", "AGENTS.md")).isSymbolicLink()).toBe(true);
  });

  it("does not warn about a directory that is no temporary one", async () => {
    const url = remote("shop-api");
    const parent = join(homedir(), ".cache", "variant-bootstrap-test");
    mkdirSync(parent, { recursive: true });
    const dir = realpathSync(mkdtempSync(join(parent, "run-")));
    try {
      const fake = fakeMise(work, { configLs: "[]" });
      const client = createVariantClient({ cwd: dir, miseBinPath: fake.binary, worktree: false });
      const events = logged();

      await client.bootstrap({ url });

      expect(events.filter((event) => TEMPORARY_WARNING.test(event.message))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
