import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { detectConnection } from "./autodetect.js";
import { loadConfig, migrateFile } from "./index.js";
import { renderInitConfig } from "./init-config.js";
import { VariantsConfigSchema } from "./schema.js";

/**
 * Specification: openspec/specs/variant-api/init/spec.md (Init writes autodetected values, Secrets stay in the
 * environment, Script watches, Alternatives in same-line comments)
 */

let directory: string;

beforeEach(() => {
  directory = realpathSync(mkdtempSync(join("/tmp", "variant-init-config-")));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const put = (path: string, content = ""): void => {
  mkdirSync(dirname(join(directory, path)), { recursive: true });
  writeFileSync(join(directory, path), content);
};

const render = (environment: NodeJS.ProcessEnv = {}, sources: Record<string, string> = {}, prefix = "_v-") =>
  renderInitConfig(directory, { prefix, environment: () => environment, sources });

const parsed = (text: string): Record<string, any> => parseYaml(text) as Record<string, any>;

const POSTGRES = {
  POSTGRES_HOST: "db.local",
  POSTGRES_PORT: "5433",
  POSTGRES_USER: "app",
  POSTGRES_PASSWORD: "hunter2",
  POSTGRES_DB: "appdb",
};

describe("renderInitConfig", () => {
  it("writes Postgres host, port, user, password and database as references", () => {
    const { text } = render(POSTGRES, {
      POSTGRES_DB: join(dirname(directory), "mise.local.toml"),
      POSTGRES_HOST: join(dirname(directory), "mise.local.toml"),
      POSTGRES_PORT: join(dirname(directory), "mise.local.toml"),
      POSTGRES_USER: join(dirname(directory), "mise.local.toml"),
      POSTGRES_PASSWORD: join(dirname(directory), "mise.local.toml"),
    });
    const db = parsed(text).db;

    expect(db).toMatchObject({
      type: "postgres",
      host: "${POSTGRES_HOST}",
      port: "${POSTGRES_PORT}",
      user: "${POSTGRES_USER}",
      password: "${POSTGRES_PASSWORD}",
      database: "${POSTGRES_DB}",
    });
    expect(text).toContain("host: ${POSTGRES_HOST} # from ../mise.local.toml");
    expect(text).toContain("port: ${POSTGRES_PORT} # from ../mise.local.toml");
    expect(text).toContain("user: ${POSTGRES_USER} # from ../mise.local.toml");
    expect(text).toContain("password: ${POSTGRES_PASSWORD} # from ../mise.local.toml");
    expect(text).toContain("database: ${POSTGRES_DB} # from ../mise.local.toml");
    expect(parsed(text).variant.main).toBeUndefined();
    expect(parsed(text).variant.root).toBeUndefined();
    expect(text).not.toContain("hunter2");
    expect(text).not.toContain("db.local");
  });

  it("writes MariaDB as type mysql", () => {
    const { text } = render({ MARIADB_HOST: "maria", MARIADB_DATABASE: "shop" });

    expect(parsed(text).db).toMatchObject({
      type: "mysql",
      host: "${MARIADB_HOST}",
      database: "${MARIADB_DATABASE}__${schema}",
    });
  });

  it("writes MySQL settings as references, the database name as the prefix of the database of each variant", () => {
    const { text } = render({ MYSQL_HOST: "h", MYSQL_PORT: "3307", MYSQL_USER: "app", MYSQL_DATABASE: "shop" });

    expect(parsed(text).db).toMatchObject({
      type: "mysql",
      host: "${MYSQL_HOST}",
      port: "${MYSQL_PORT}",
      user: "${MYSQL_USER}",
      database: "${MYSQL_DATABASE}__${schema}",
    });
    expect(text).toContain("database: ${MYSQL_DATABASE}__${schema} # from the environment");
  });

  it("writes no db key when nothing is detected", () => {
    const { text, detected } = render();

    expect(parsed(text)).not.toHaveProperty("db");
    expect(text).not.toContain("db:");
    expect(text).not.toContain("filename");
    expect(detected.databaseSource).toBe("default");
    expect(detected.type).toBe("sqlite");
  });

  it("writes a detected SQLite file as db.database and loads back to the same file", () => {
    const environment = { SQLITE_PATH: "/data/app-${slug}.sqlite" };
    const { text, detected } = render(environment);

    expect(parsed(text).db).toEqual({ type: "sqlite", database: "/data/app-${slug}.sqlite" });
    expect(text).not.toContain("filename");
    expect(detected.type).toBe("sqlite");
    expect(detected.databaseSource).toBe("env");
    put("variants.yaml", text);
    expect(loadConfig({ cwd: directory, environment: () => ({}) }).db.database).toBe("/data/app-${slug}.sqlite");
  });

  it("does not write a SQLite file that is only the default", () => {
    const { text } = render({ DATABASE_URL: "sqlite:" });

    expect(parsed(text).db).toEqual({ type: "sqlite", url: "sqlite:" });
    expect(text).not.toContain("database:");
  });

  it("writes an explicit abbreviation in place of the one of the directory", () => {
    const { text, detected } = renderInitConfig(directory, { environment: () => ({}), abbr: "shop" });

    expect(parsed(text).variant.abbr).toBe("shop");
    expect(detected.abbr).toBe("shop");
  });

  it("writes the prefix given and the abbreviation of the project directory", () => {
    const { text } = render({}, {}, "wt-");

    expect(parsed(text).variant.prefix).toBe("wt-");
    expect(parsed(text).variant.abbr).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("never writes the absolute main or root directory", () => {
    const { text } = render(POSTGRES);

    expect(text).not.toContain(directory);
    expect(parsed(text).variant.main).toBeUndefined();
    expect(parsed(text).variant.root).toBeUndefined();
  });

  describe("variant.baseBranch", () => {
    const git = (...args: string[]): void => {
      execFileSync("git", ["-C", directory, ...args], { stdio: "ignore" });
    };

    /** Makes `directory` a repository whose first branch is `branch`. */
    const repo = (branch: string, commit = true): void => {
      execFileSync("git", ["init", "-q", "-b", branch, directory]);
      git("config", "user.email", "variant@example.test");
      git("config", "user.name", "Variant Tests");
      // AIDEV-NOTE: names a branch that never exists, so the machine's own global init.defaultBranch cannot decide a case.
      git("config", "init.defaultBranch", "no-such-branch");
      if (commit) {
        git("commit", "-q", "--allow-empty", "-m", "initial");
      }
    };

    it("writes the branch origin/HEAD points at and says so", () => {
      repo("main");
      git("remote", "add", "origin", "https://unreachable.invalid/project.git");
      git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/develop");

      const { text, detected } = render();

      expect(parsed(text).variant.baseBranch).toBe("develop");
      expect(text).toContain("baseBranch: develop # from origin/HEAD");
      expect(detected.baseBranch).toBe("develop");
    });

    it("writes master with the comment local branch", () => {
      repo("master");

      const { text, detected } = render();

      expect(text).toContain("baseBranch: master # local branch");
      expect(detected.baseBranch).toBe("master");
    });

    it("writes main too when that is the default branch", () => {
      repo("main");

      expect(render().text).toContain("baseBranch: main # local branch");
    });

    it("writes the branch of init.defaultBranch and says so", () => {
      repo("main");
      git("branch", "trunk");
      git("config", "init.defaultBranch", "trunk");

      expect(render().text).toContain("baseBranch: trunk # from init.defaultBranch");
    });

    it("writes the unborn branch of a repository without commits", () => {
      repo("trunk", false);

      expect(render().text).toContain("baseBranch: trunk # checked out");
    });

    it("writes no baseBranch outside a git repository", () => {
      const { text, detected } = render();

      expect(parsed(text).variant).not.toHaveProperty("baseBranch");
      expect(detected.baseBranch).toBeNull();
    });

    it("loads the written file with the written branch", () => {
      repo("master");
      put("variants.yaml", render().text);

      expect(loadConfig({ cwd: directory, env: {} }).variant.baseBranch).toBe("master");
    });
  });

  describe("schema header", () => {
    it("begins with the modeline of the main schema, a blank line and then the init comment", () => {
      const lines = render().text.split("\n");

      expect(lines[0]).toBe(
        "# yaml-language-server: $schema=https://github.com/jubr/variant-worktrees/raw/refs/heads/main/packages/variant-config/variants.yaml.schema.json",
      );
      expect(lines[1]).toBe("");
      expect(lines[2]).toStartWith("# Written by `variant init`");
    });

    it("leaves nothing to migrate and writes no backup", () => {
      put("variants.yaml", render(POSTGRES).text);

      expect(migrateFile(join(directory, "variants.yaml"), {})).toBeUndefined();
      expect(existsSync(join(directory, "variants.yaml~"))).toBe(false);
    });
  });

  describe("watches", () => {
    it("writes Vite and NestJS watches with kind, watch and url and without dir", () => {
      put("fe/vite.config.ts");
      put("be/nest-cli.json", "{}");

      const { text, detected } = render();

      const watches = parsed(text).variant.watches;
      expect(Object.keys(watches)).toEqual(["be", "fe"]);
      expect(watches.fe).toMatchObject({ kind: "vite", watch: expect.stringContaining("vite") });
      expect(watches.fe.url).toBe("http://${slug}.${abbr}.localhost:${port}");
      expect(watches.be.kind).toBe("nestjs");
      expect(watches.be.url).toBeUndefined();
      expect(watches.fe.dir).toBeUndefined();
      expect(watches.be.dir).toBeUndefined();
      expect(detected.watches).toEqual(["be", "fe"]);
    });

    it("writes dir where it differs from the key", () => {
      put("a/web/vite.config.ts");
      put("b/web/vite.config.ts");

      const watches = parsed(render().text).variant.watches;

      expect(watches.web.dir).toBe("a/web");
      expect(watches["web-2"].dir).toBe("b/web");
    });

    it("writes a script watch without kind", () => {
      put("api/package.json", JSON.stringify({ scripts: { build: "tsc", watch: "tsc -w" } }));

      const watches = parsed(render().text).variant.watches;

      expect(watches.api).toEqual({ watch: "npm run watch" });
    });

    it("writes the project directory as app with dir .", () => {
      put("package.json", JSON.stringify({ scripts: { watch: "x" } }));

      const watches = parsed(render().text).variant.watches;

      expect(watches.app).toEqual({ dir: ".", watch: "npm run watch" });
    });

    it("writes no watches key when none is detected", () => {
      expect(parsed(render().text).variant.watches).toBeUndefined();
    });
  });

  describe("secrets", () => {
    it("names the mise file of a password relative to the variants.yaml", () => {
      const { text } = render(POSTGRES, { POSTGRES_PASSWORD: join(dirname(directory), "mise.local.toml") });

      expect(text).toContain("password: ${POSTGRES_PASSWORD} # from ../mise.local.toml");
    });

    it("names the environment when no file is listed for the variable", () => {
      expect(render(POSTGRES).text).toContain("password: ${POSTGRES_PASSWORD} # from the environment");
    });

    it("writes a URL with credentials as a reference and no part of the secret", () => {
      const { text } = render({ DATABASE_URL: "postgres://app:secret@localhost/app" });

      expect(text).toContain("url: ${DATABASE_URL} # from the environment");
      expect(text).not.toContain("secret");
    });

    it("writes a URL without credentials as it is", () => {
      const { text } = render({ DATABASE_URL: "postgres://localhost/app" });

      expect(parsed(text).db.url).toBe("postgres://localhost/app");
    });
  });

  describe("alternatives", () => {
    it("lists the other types, the other kinds and the other boolean after the value", () => {
      put("fe/vite.config.ts");
      put("be/nest-cli.json", "{}");

      const { text } = render({ ...POSTGRES, POSTGRES_SSL: "true" });

      expect(text).toMatch(/^ {2}type: postgres # sqlite \| mysql$/m);
      expect(text).toMatch(/^ {6}kind: vite # nestjs$/m);
      expect(text).toMatch(/^ {6}kind: nestjs # vite$/m);
      expect(text).toMatch(/^ {2}ssl: true # false$/m);
    });

    it("states the constraint of abbr and prefix", () => {
      const { text } = render();

      expect(text).toMatch(/^ {2}abbr: \S+ # .+$/m);
      expect(text).toMatch(/^ {2}prefix: _v- # .+$/m);
    });

    it("keeps comments inert: every commented value parses as the value before the #", () => {
      put("fe/vite.config.ts");

      const { text } = render({ ...POSTGRES, POSTGRES_SSL: "false" });

      expect(parsed(text).db.type).toBe("postgres");
      expect(parsed(text).db.ssl).toBe(false);
      expect(parsed(text).variant.watches.fe.kind).toBe("vite");
    });
  });

  describe("round trip", () => {
    it("passes validation and loads to the autodetected database, secrets resolved from the same environment", () => {
      put("fe/vite.config.ts");
      put("be/nest-cli.json", "{}");
      put("api/package.json", JSON.stringify({ scripts: { watch: "x" } }));
      const environment = { ...POSTGRES, POSTGRES_SCHEMA: "app", POSTGRES_SSL: "true" };
      const { text } = render(environment);
      put("variants.yaml", text);

      expect(VariantsConfigSchema.safeParse(parseYaml(text)).success).toBe(true);
      const config = loadConfig({ cwd: directory, environment: () => environment });
      expect(config.db).toEqual(detectConnection(directory, () => environment).config);
      expect(config.variant.main).toBe(directory);
      expect(config.variant.root).toBe(directory);
      expect(Object.keys(config.variant.watches)).toEqual(["api", "be", "fe"]);
    });

    it("loads a database-less file to a SQLite database", () => {
      put("variants.yaml", render().text);

      expect(loadConfig({ cwd: directory, environment: () => ({}) }).db.type).toBe("sqlite");
    });

    it("renders the example project to a loadable file", () => {
      const example = fileURLToPath(new URL("../../../example/", import.meta.url));
      cpSync(example, directory, {
        recursive: true,
        filter: (source) => !/(^|\/)(node_modules|dist|variants\.yaml)(\/|$)/.test(source.slice(example.length)),
      });

      const { text } = render();
      put("variants.yaml", text);

      expect(VariantsConfigSchema.safeParse(parseYaml(text)).success).toBe(true);
      const watches = loadConfig({ cwd: directory, environment: () => ({}) }).variant.watches;
      expect(watches.fe?.kind).toBe("vite");
      expect(watches.be?.kind).toBe("nestjs");
    });
  });
});
