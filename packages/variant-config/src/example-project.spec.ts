import { describe, expect, it } from "bun:test";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { detectWatches } from "./autodetect.js";
import { dotenvFor, loadConfig, openUrlFor, writeRuntime } from "./index.js";
import { DEFAULT_URL, VariantsConfigSchema } from "./schema.js";

/** The example project of the repository: the fixture of these tests. */
const exampleDirectory = fileURLToPath(new URL("../../../example/", import.meta.url));

const withExampleCopy = async (run: (directory: string) => Promise<void>): Promise<void> => {
  const directory = mkdtempSync(join(tmpdir(), "variant-example-"));
  try {
    cpSync(exampleDirectory, directory, {
      recursive: true,
      filter: (source) => !/(^|\/)(node_modules|dist)(\/|$)/.test(source.slice(exampleDirectory.length)),
    });
    await run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

/** The repository root: its own variants.yaml runs the example project. */
const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));

const readScripts = (app: "fe" | "be"): Record<string, string> =>
  (JSON.parse(readFileSync(join(exampleDirectory, app, "package.json"), "utf8")) as { scripts: Record<string, string> })
    .scripts;

describe("the example project", () => {
  it("has a variants.yaml that validates against the schema", () => {
    const parsed: unknown = parseYaml(readFileSync(join(exampleDirectory, "variants.yaml"), "utf8"));

    expect(VariantsConfigSchema.safeParse(parsed).success).toBe(true);
  });

  it("lists fe (Vite, url) and be (NestJS, env.sourceFile) with a seed step on SQLite", () => {
    const config = loadConfig({ cwd: exampleDirectory });

    expect(config.db.type).toBe("sqlite");
    expect(config.variant.steps.seed?.cmd).toBe("bun scripts/seed.mjs");
    expect(config.variant.watches).toMatchObject({
      fe: { kind: "vite", dir: "fe", url: DEFAULT_URL },
      be: { kind: "nestjs", dir: "be", env: { sourceFile: ".env" } },
    });
    expect(Object.keys(config.variant.watches)).toEqual(["be", "fe"]);
  });

  it("uses the options for storage, steps, implode, readiness, environment and containers", () => {
    const { variant } = loadConfig({ cwd: exampleDirectory });

    expect(variant.storage).toEqual({ dir: ".storage", envVarName: "STORAGE_ROOT" });
    expect(variant.steps.storage).toMatchObject({
      cmd: 'echo "Preparing $VARIANT_SLUG with storage in $STORAGE_ROOT"',
      filterLinesRegex: "^Preparing",
      runBefore: "seed",
    });
    expect(variant.implode).toMatchObject({ preRm: ["dist", "node_modules", ".cache", "out"], discard: ["bun.lock"] });
    expect(variant.watches.be).toMatchObject({
      ready: "/api",
      env: { sourceFile: ".env", overrides: { PORT: "${port}", SQLITE_DATABASE: "${schema}" } },
      container: { dockerfile: "be/Dockerfile", internalPort: 3000 },
    });
    expect(variant.watches.fe).toMatchObject({
      ready: "/",
      env: { overrides: { PORT: "${port}", VARIANT_API_PORT: "${be.port}" } },
      container: { dockerfile: "fe/Dockerfile" },
    });
  });

  it("ships the Dockerfile of every container, and the fe one serves with nginx:alpine and proxies to be", () => {
    const { variant } = loadConfig({ cwd: exampleDirectory });

    for (const watch of Object.values(variant.watches)) {
      expect(existsSync(join(exampleDirectory, watch.container?.dockerfile ?? "missing"))).toBe(true);
    }
    const fe = readFileSync(join(exampleDirectory, "fe/Dockerfile"), "utf8");
    const template = readFileSync(join(exampleDirectory, "fe/nginx.conf.template"), "utf8");

    expect(fe).toMatch(/^FROM nginx:alpine$/m);
    expect(template).toMatch(/proxy_pass http:\/\/v-be-\$\{VARIANT_SLUG\}:3000\/api\/;/);
  });

  it("autodetects the same watches the config lists", () => {
    const explicit = Object.values(loadConfig({ cwd: exampleDirectory }).variant.watches).map(({ kind, dir }) => ({
      kind,
      dir,
    }));
    const detected = Object.values(detectWatches(exampleDirectory)).map(({ kind, dir }) => ({ kind, dir }));

    expect(detected).toEqual([...explicit].sort((left, right) => left.dir.localeCompare(right.dir)));
  });

  it("derives be's env file from .env.example with the variant's values", () => {
    const config = loadConfig({ cwd: exampleDirectory });
    const be = config.variant.watches.be;
    if (!be) {
      throw new Error("example has no be watch");
    }

    expect(dotenvFor(config, be, { PORT: "62061", SQLITE_DATABASE: "/tmp/demo.db" })).toBe(
      "# Copied to .env for a variant and amended with its PORT and SQLITE_DATABASE.\nPORT=62061\nSQLITE_DATABASE=/tmp/demo.db\n",
    );
  });

  it("opens fe on the port the runtime state assigns", () =>
    withExampleCopy(async (directory) => {
      writeRuntime(directory, { slug: "demo", watches: { fe: { port: 62060 }, be: { port: 62061 } } });
      const config = loadConfig({ cwd: directory });

      expect(await openUrlFor(config, "demo", "fe")).toBe("http://demo.vw.localhost:62060");
      expect(await openUrlFor(config, "demo", "be")).toBeUndefined();
    }));

  describe("mise.toml", () => {
    const readMise = (directory: string): { text: string; min_version?: string; tools: Record<string, string> } => {
      const text = readFileSync(join(directory, "mise.toml"), "utf8");
      return { text, ...(parseToml(text) as { min_version?: string; tools: Record<string, string> }) };
    };

    /** The first Mise release with the `packslip:` backend. */
    const PACKSLIP_BACKEND_MISE = [2026, 9, 2];

    /** Negative when dotted number `a` is older than `b`. */
    const compare = (a: number[], b: number[]): number => {
      for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
        const difference = (a[index] ?? 0) - (b[index] ?? 0);
        if (difference !== 0) {
          return difference;
        }
      }
      return 0;
    };

    it("declares bun and names the variant CLI as packslip:jubr/variant-worktrees, active or commented out", () => {
      const { text, tools } = readMise(exampleDirectory);

      expect(Object.keys(tools).filter((tool) => tool !== "packslip:jubr/variant-worktrees")).toEqual(["bun"]);
      expect(text).toMatch(/^\s*#?\s*"packslip:jubr\/variant-worktrees"\s*=/m);
      expect(text).not.toContain("github:jubr/variant-worktrees");
    });

    it("requires a Mise that has the packslip backend", () => {
      const { min_version } = readMise(exampleDirectory);

      expect(min_version).toBeString();
      expect(compare((min_version ?? "0").split(".").map(Number), PACKSLIP_BACKEND_MISE)).toBeGreaterThanOrEqual(0);
    });

    it("pins the exact bun version that the mise.toml of the repository root pins", () => {
      expect(readMise(exampleDirectory).tools.bun).toBe(readMise(repositoryRoot).tools.bun);
    });
  });

  it("installs dependencies in the directory of every watch with bun install", () => {
    const { watches } = loadConfig({ cwd: exampleDirectory }).variant;

    expect(Object.keys(watches).sort()).toEqual(["be", "fe"]);
    for (const watch of Object.values(watches)) {
      expect(watch.install).toMatch(/^bun install\b/);
    }
  });

  it("tells in the README that example/ is no git checkout of its own and how to try it standalone", () => {
    const readme = readFileSync(join(exampleDirectory, "README.md"), "utf8");

    expect(readme).toMatch(/not (a|its own) git checkout/i);
    expect(readme).toContain("git init .");
  });

  it("keeps the console across rebuilds in the dev servers of fe and be", () => {
    const vite = readFileSync(join(exampleDirectory, "fe/vite.config.ts"), "utf8");
    const be = readScripts("be");
    const tsconfig = JSON.parse(readFileSync(join(exampleDirectory, "be/tsconfig.json"), "utf8")) as {
      compilerOptions: Record<string, unknown>;
    };

    expect(vite).toMatch(/clearScreen:\s*false/);
    expect(be["server:watch"]).toContain("--no-clear-screen");
    expect(tsconfig.compilerOptions.preserveWatchOutput).toBe(true);
  });

  it("names the watch scripts app:watch (fe) and server:watch (be), and no longer dev or start:dev", () => {
    expect(readScripts("fe")).toHaveProperty("app:watch");
    expect(readScripts("fe")).not.toHaveProperty("dev");
    expect(readScripts("be")).toHaveProperty("server:watch");
    expect(readScripts("be")).not.toHaveProperty("start:dev");
  });

  it("ships be/.env.example with SQLite settings and a seed script", () => {
    expect(readFileSync(join(exampleDirectory, "be/.env.example"), "utf8")).toContain("SQLITE_DATABASE=");
    expect(existsSync(join(exampleDirectory, "scripts/seed.mjs"))).toBe(true);
  });

  describe("the variants.yaml of the repository root", () => {
    const rootConfigPath = join(repositoryRoot, "variants.yaml");

    it("validates against the schema", () => {
      const parsed: unknown = parseYaml(readFileSync(rootConfigPath, "utf8"));

      expect(VariantsConfigSchema.safeParse(parsed).success).toBe(true);
    });

    it("gives each watch its own port, keeps the be database in .cache/variant and points fe at the be of the same variant", () => {
      const { variant } = loadConfig({ cwd: repositoryRoot });

      expect(variant.watches["example-be"]?.env?.overrides).toEqual({
        PORT: "${port}",
        SQLITE_DATABASE: "${worktree}/.cache/variant/${schema}.sqlite",
      });
      expect(variant.watches["example-fe"]?.env?.overrides).toEqual({
        PORT: "${port}",
        VARIANT_API_PORT: "${example-be.port}",
      });
    });

    it("runs the app:watch and server:watch scripts, as example/variants.yaml does", () => {
      const root = loadConfig({ cwd: repositoryRoot }).variant.watches;
      const example = loadConfig({ cwd: exampleDirectory }).variant.watches;

      expect(root["example-fe"]?.watch).toBe("bun run app:watch");
      expect(root["example-be"]?.watch).toBe("bun run server:watch");
      expect(example.fe?.watch).toBe(root["example-fe"]?.watch);
      expect(example.be?.watch).toBe(root["example-be"]?.watch);
    });
  });
});
