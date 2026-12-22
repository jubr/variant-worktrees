import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "./index.js";
import { parseConfig } from "./parse.js";
import { VariantsConfigSchema } from "./schema.js";

const FILE = "variants.yaml";

/** Whether `variant` loads: an extra key only warns, every other violation fails. */
const variant = (value: unknown): boolean => {
  try {
    parseConfig(VariantsConfigSchema, { variant: value }, FILE);
    return true;
  } catch {
    return false;
  }
};
/** The warnings `variant` loads with, as key paths below `variant`. */
const warned = (value: unknown): string[] =>
  parseConfig(VariantsConfigSchema, { variant: value }, FILE).warnings.map((warning) =>
    warning.replace(`${FILE}: unknown key variant.`, ""),
  );
const issues = (value: unknown): string =>
  JSON.stringify(VariantsConfigSchema.safeParse({ variant: value }).error?.issues ?? []);

const withProject = (yaml: string, run: (directory: string) => void, files: string[] = []): void => {
  const directory = mkdtempSync(join("/tmp", "variant-options-"));
  try {
    writeFileSync(join(directory, "variants.yaml"), yaml);
    for (const file of files) {
      mkdirSync(join(directory, file), { recursive: true });
      writeFileSync(join(directory, file, "vite.config.ts"), "export default {};\n");
    }
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const loaded = (yaml: string, env: NodeJS.ProcessEnv = {}) => {
  let result: ReturnType<typeof loadConfig> | undefined;
  withProject(yaml, (directory) => {
    result = loadConfig({ cwd: directory, env });
  });
  return result as ReturnType<typeof loadConfig>;
};

/** Loads `yaml` in a repository whose first branch is `branch`, after `prepare` changed it. */
const loadedInRepo = (
  branch: string,
  yaml: string,
  prepare: (git: (...args: string[]) => void) => void = () => {},
): ReturnType<typeof loadConfig> => {
  const directory = realpathSync(mkdtempSync(join("/tmp", "variant-base-branch-")));
  try {
    const git = (...args: string[]): void => {
      execFileSync("git", ["-C", directory, ...args], { stdio: "ignore" });
    };
    execFileSync("git", ["init", "-q", "-b", branch, directory]);
    git("config", "user.email", "variant@example.test");
    git("config", "user.name", "Variant Tests");
    // AIDEV-NOTE: names a branch that never exists, so the machine's own global init.defaultBranch cannot decide a case.
    git("config", "init.defaultBranch", "no-such-branch");
    git("commit", "-q", "--allow-empty", "-m", "initial");
    prepare(git);
    writeFileSync(join(directory, "variants.yaml"), yaml);
    return loadConfig({ cwd: directory, env: {} });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

describe("branch naming settings", () => {
  it("defaults to main and the feat/ and fix/ prefixes", () => {
    const { variant } = loaded("db:\n  type: sqlite\n");

    expect(variant.baseBranch).toBe("main");
    expect(variant.branchPrefixes).toEqual(["feat/", "fix/"]);
  });

  it("detects the default branch of a master-only repository when baseBranch is not set", () => {
    const { variant } = loadedInRepo("master", "db:\n  type: sqlite\n");

    expect(variant.baseBranch).toBe("master");
  });

  it("detects the branch origin/HEAD points at, not a local main", () => {
    const { variant } = loadedInRepo("main", "db:\n  type: sqlite\n", (git) => {
      git("remote", "add", "origin", "https://unreachable.invalid/project.git");
      git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/develop");
    });

    expect(variant.baseBranch).toBe("develop");
  });

  it("keeps a configured baseBranch over the detected one", () => {
    const { variant } = loadedInRepo("master", "variant:\n  baseBranch: release\n", (git) => {
      git("remote", "add", "origin", "https://unreachable.invalid/project.git");
      git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/develop");
    });

    expect(variant.baseBranch).toBe("release");
  });

  it("carries configured values", () => {
    const { variant } = loaded('variant:\n  baseBranch: develop\n  branchPrefixes: ["task/"]\n');

    expect(variant.baseBranch).toBe("develop");
    expect(variant.branchPrefixes).toEqual(["task/"]);
  });

  it("rejects prefixes that are empty or do not end in a slash, and an empty list", () => {
    expect(variant({ branchPrefixes: [""] })).toBe(false);
    expect(variant({ branchPrefixes: ["task"] })).toBe(false);
    expect(variant({ branchPrefixes: [] })).toBe(false);
    expect(variant({ baseBranch: "" })).toBe(false);
  });
});

describe("phase emoji setting", () => {
  it("resolves the default table when variant.phase.emoji is not set", () => {
    const { emoji } = loaded("db:\n  type: sqlite\n").variant.phase;

    expect(emoji.iterate).toBe("🔨");
    expect(emoji["wrapup-done"]).toBe("🎁");
    expect(Object.keys(emoji)).toHaveLength(9);
  });

  it("resolves the default quiet mark when variant.phase.emoji.final is not set", () => {
    const { emoji } = loaded("db:\n  type: sqlite\n").variant.phase;

    expect(emoji.final).toBe("✔️");
  });

  it("overrides the quiet mark and keeps the default of the phases", () => {
    const { emoji } = loaded('variant:\n  phase:\n    emoji:\n      final: "☑️"\n').variant.phase;

    expect(emoji.final).toBe("☑️");
    expect(emoji.iterate).toBe("🔨");
    expect(emoji["wrapup-done"]).toBe("🎁");
  });

  it("overrides the phases it names and keeps the default of the others", () => {
    const { emoji } = loaded('variant:\n  phase:\n    emoji:\n      iterate: "🛠️"\n      pipeline-done: "✅"\n').variant
      .phase;

    expect(emoji.iterate).toBe("🛠️");
    expect(emoji["pipeline-done"]).toBe("✅");
    expect(emoji.pipeline).toBe("🚦");
    expect(Object.keys(emoji)).toHaveLength(9);
  });

  it("accepts a flag, a skin tone and a zero-width-joined sequence", () => {
    expect(variant({ phase: { emoji: { start: "🇳🇱" } } })).toBe(true);
    expect(variant({ phase: { emoji: { start: "👍🏽" } } })).toBe(true);
    expect(variant({ phase: { emoji: { start: "👩‍💻" } } })).toBe(true);
  });

  it("warns about an unknown phase and ignores it", () => {
    expect(warned({ phase: { emoji: { finished: "🏁" } } })).toEqual(["phase.emoji.finished"]);
    const { emoji } = loaded('variant:\n  phase:\n    emoji:\n      finished: "🏁"\n').variant.phase;
    expect(Object.keys(emoji)).toHaveLength(9);
    expect(emoji).not.toHaveProperty("finished");
  });

  it("warns about an unknown key of variant.phase, which leaves room for other settings", () => {
    expect(warned({ phase: { other: true } })).toEqual(["phase.other"]);
    expect(variant({ phase: {} })).toBe(true);
  });

  it("shows the emoji in the tree, updates chat titles, and quiets earlier chats by default", () => {
    const { phase } = loaded("db:\n  type: sqlite\n").variant;

    expect(phase.treeEmoji).toBe("show");
    expect(phase.titleEmoji).toBe("update");
    expect(phase.finalEmoji).toBe("update");
  });

  it("carries treeEmoji hide and titleEmoji ignore, beside the emoji table", () => {
    const { phase } = loaded(
      'variant:\n  phase:\n    treeEmoji: hide\n    titleEmoji: ignore\n    emoji:\n      iterate: "🛠️"\n',
    ).variant;

    expect(phase.treeEmoji).toBe("hide");
    expect(phase.titleEmoji).toBe("ignore");
    expect(phase.emoji.iterate).toBe("🛠️");
  });

  it("carries finalEmoji ignore", () => {
    const { phase } = loaded("variant:\n  phase:\n    finalEmoji: ignore\n").variant;

    expect(phase.finalEmoji).toBe("ignore");
    expect(phase.titleEmoji).toBe("update");
  });

  it("rejects other values of treeEmoji and titleEmoji", () => {
    expect(variant({ phase: { treeEmoji: "off" } })).toBe(false);
    expect(variant({ phase: { treeEmoji: true } })).toBe(false);
    expect(variant({ phase: { titleEmoji: "no" } })).toBe(false);
    expect(variant({ phase: { titleEmoji: false } })).toBe(false);
    expect(variant({ phase: { treeEmoji: "show", titleEmoji: "update" } })).toBe(true);
  });

  it("rejects other values of finalEmoji", () => {
    expect(variant({ phase: { finalEmoji: "off" } })).toBe(false);
    expect(variant({ phase: { finalEmoji: true } })).toBe(false);
    expect(variant({ phase: { finalEmoji: "update" } })).toBe(true);
    expect(variant({ phase: { finalEmoji: "ignore" } })).toBe(true);
  });

  it("rejects a quiet mark that is not exactly one emoji", () => {
    expect(variant({ phase: { emoji: { final: "ok" } } })).toBe(false);
    expect(variant({ phase: { emoji: { final: "✔️" } } })).toBe(true);
  });

  it("rejects a value that is not exactly one emoji", () => {
    for (const value of ["", "ok", "7", "🔨🧪", "🔨 ", " 🔨", 7]) {
      expect(variant({ phase: { emoji: { iterate: value } } })).toBe(false);
    }
  });
});

describe("container engine and opening", () => {
  it("accepts docker and podman only", () => {
    expect(variant({ containerEngine: "podman" })).toBe(true);
    expect(variant({ containerEngine: "nerdctl" })).toBe(false);
  });

  it("opens URLs by default", () => {
    expect(loaded("db:\n  type: sqlite\n").variant.open).toBe(true);
  });

  it("does not open URLs when variant.open is false or VARIANT_OPEN is 0", () => {
    expect(loaded("variant:\n  open: false\n").variant.open).toBe(false);
    expect(loaded("variant:\n  open: true\n", { VARIANT_OPEN: "0" }).variant.open).toBe(false);
  });
});

describe("variant storage", () => {
  it("resolves defaults for an empty section", () => {
    expect(loaded("variant:\n  storage: {}\n").variant.storage).toEqual({
      dir: ".storage",
      envVarName: "STORAGE_ROOT",
    });
  });

  it("has no storage when absent", () => {
    expect(loaded("db:\n  type: sqlite\n").variant.storage).toBeUndefined();
  });

  it("rejects an absolute or escaping directory", () => {
    expect(variant({ storage: { dir: "../shared" } })).toBe(false);
    expect(variant({ storage: { dir: "/shared" } })).toBe(false);
    expect(variant({ storage: { dir: "data", envVarName: "APP_DATA" } })).toBe(true);
  });

  it("ignores the former env key with a warning", () => {
    expect(warned({ storage: { env: "APP_DATA" } })).toEqual(["storage.env"]);
  });
});

describe("provisioning steps", () => {
  const step = { cmd: "bun run migrate", dir: "server", filterLinesRegex: "^Migration ", runAfter: "seed" };

  it("accepts a step map and carries the step unchanged", () => {
    expect(
      loaded(
        "variant:\n  steps:\n    migrations:\n      cmd: bun run migrate\n      dir: server\n      filterLinesRegex: '^Migration '\n      runAfter: seed\n",
      ).variant.steps.migrations,
    ).toEqual({
      cmd: "bun run migrate",
      dir: "server",
      filterLinesRegex: "^Migration ",
      runAfter: "seed",
    });
    expect(variant({ steps: { migrations: { ...step, env: { A: "b" } } } })).toBe(true);
  });

  it("rejects a duplicated step name and names it", () => {
    const yaml =
      "variant:\n  steps:\n    migrations: { cmd: a, runAfter: seed }\n    migrations: { cmd: b, runAfter: seed }\n";

    expect(() => loaded(yaml)).toThrow(/migrations/);
  });

  it("rejects names that share an environment segment and names both", () => {
    const steps = {
      "db-seed": step,
      db_seed: { ...step, runAfter: "seed" },
    };

    expect(variant({ steps })).toBe(false);
    expect(issues({ steps })).toContain("db-seed");
    expect(issues({ steps })).toContain("db_seed");
  });

  it("rejects a name with other characters, a one-character name and a name of 21 characters", () => {
    expect(variant({ steps: { "db-seed_2": step } })).toBe(true);
    expect(variant({ steps: { "run migrations": step } })).toBe(false);
    expect(variant({ steps: { "a.b": step } })).toBe(false);
    expect(variant({ steps: { a: step } })).toBe(false);
    expect(variant({ steps: { a23456789012345678901: step } })).toBe(false);
  });

  it("keeps a builtin command when the overlay sets no cmd", () => {
    const { steps } = loaded("variant:\n  steps:\n    watch:\n      dir: server\n").variant;

    expect(steps.watch).toEqual({ cmd: "${builtin.step.watch}", dir: "server" });
  });

  it("rejects an invalid filterLinesRegex, an escaping dir, and warns for an unknown key", () => {
    expect(variant({ steps: { migrations: { ...step, filterLinesRegex: "(" } } })).toBe(false);
    expect(variant({ steps: { migrations: { ...step, dir: ".." } } })).toBe(false);
    expect(variant({ steps: { migrations: { ...step, dir: "/abs" } } })).toBe(false);
    expect(warned({ steps: { migrations: { ...step, other: 1 } } })).toEqual(["steps.migrations.other"]);
  });

  it("ignores show, unlessEnv and a run key beside cmd, and reads run as cmd", () => {
    const placed = { cmd: "bun run migrate", runAfter: "seed" };

    expect(warned({ steps: { migrations: { ...placed, show: "^x" } } })).toEqual(["steps.migrations.show"]);
    expect(warned({ steps: { migrations: { ...placed, unlessEnv: { SKIP: "true" } } } })).toEqual([
      "steps.migrations.unlessEnv",
    ]);
    expect(warned({ steps: { migrations: { ...placed, run: "other" } } })).toEqual(["steps.migrations.run"]);
    const migrated = loaded("variant:\n  steps:\n    migrations:\n      run: bun run migrate\n      runAfter: seed\n");
    expect(migrated.variant.steps.migrations?.cmd).toBe("bun run migrate");
    expect(migrated.warnings.join("\n")).toContain("variant.steps.migrations.run");
    expect(
      loaded(
        "variant:\n  steps:\n    migrations:\n      cmd: bun run migrate\n      run: other\n      runAfter: seed\n",
      ).variant.steps.migrations?.cmd,
    ).toBe("bun run migrate");
  });

  it("rejects a list", () => {
    expect(variant({ steps: [{ name: "migrations", run: "bun run migrate" }] })).toBe(false);
  });

  it("accepts a placement that names a builtin and rejects a missing one, both, itself, none, and a builtin that moves", () => {
    expect(variant({ steps: { report: { cmd: "bun run report", runBefore: "watch" } } })).toBe(true);
    expect(issues({ steps: { report: { cmd: "bun run report", runAfter: "missing" } } })).toContain("missing");
    expect(variant({ steps: { report: { cmd: "bun run report", runBefore: "seed", runAfter: "watch" } } })).toBe(false);
    expect(variant({ steps: { migrations: { cmd: "bun run migrate", runAfter: "migrations" } } })).toBe(false);
    expect(variant({ steps: { migrations: { cmd: "bun run migrate" } } })).toBe(false);
    expect(variant({ steps: { provision: { cmd: "bun run db:provision", runAfter: "seed" } } })).toBe(false);
    expect(variant({ steps: { implode: { runBefore: "watch" } } })).toBe(false);
  });
});

describe("resolved steps", () => {
  const builtin = ["create", "provision", "seed", "watch", "down", "deprovision", "implode"];

  it("prints every builtin step when variant.steps is absent", () => {
    const { steps } = loaded("db:\n  type: sqlite\n").variant;

    expect(Object.keys(steps)).toEqual(builtin);
    expect(Object.values(steps).map((entry) => entry.cmd)).toEqual(builtin.map((name) => `\${builtin.step.${name}}`));
  });

  it("prints a user command in place of the builtin command", () => {
    const { steps } = loaded("variant:\n  steps:\n    provision:\n      cmd: bun run db:provision\n").variant;

    expect(steps.provision?.cmd).toBe("bun run db:provision");
    expect(steps.seed?.cmd).toBe("${builtin.step.seed}");
  });

  it("keeps the builtin command when the overlay sets env and no cmd", () => {
    const { steps } = loaded("variant:\n  steps:\n    provision:\n      env:\n        A: b\n").variant;

    expect(steps.provision).toEqual({ cmd: "${builtin.step.provision}", env: { A: "b" } });
  });

  it("inserts a custom step immediately after the step it names", () => {
    const names = Object.keys(
      loaded("variant:\n  steps:\n    migrations:\n      cmd: bun run migrate\n      runAfter: seed\n").variant.steps,
    );

    expect(names.indexOf("migrations")).toBe(names.indexOf("seed") + 1);
    expect(names[names.indexOf("migrations") + 1]).toBe("watch");
  });
});

describe("supervision settings", () => {
  it("defaults to 2, 180 and 5", () => {
    expect(loaded("db:\n  type: sqlite\n").variant.supervise).toEqual({
      startDelaySeconds: 2,
      readyTimeoutSeconds: 180,
      checkoutPollSeconds: 5,
    });
  });

  it("merges partial settings with the defaults and rejects negative numbers", () => {
    expect(loaded("variant:\n  supervise:\n    checkoutPollSeconds: 0\n").variant.supervise).toEqual({
      startDelaySeconds: 2,
      readyTimeoutSeconds: 180,
      checkoutPollSeconds: 0,
    });
    expect(variant({ supervise: { startDelaySeconds: -1 } })).toBe(false);
  });
});

describe("implode settings", () => {
  it("defaults to empty lists, a merge gate and 200 diff lines", () => {
    expect(loaded("db:\n  type: sqlite\n").variant.implode).toEqual({
      preRm: [],
      discard: [],
      requireMerged: true,
      maxDiffLines: 200,
    });
  });

  it("carries configured lists", () => {
    const { implode } = loaded(
      'variant:\n  implode:\n    preRm: [dist, "openspec/changes/${slug}/pr*-demo.webm"]\n    discard: [bun.lock]\n    maxDiffLines: 10\n',
    ).variant;

    expect(implode.preRm).toEqual(["dist", "openspec/changes/${slug}/pr*-demo.webm"]);
    expect(implode.discard).toEqual(["bun.lock"]);
    expect(implode.maxDiffLines).toBe(10);
  });

  it("rejects preRm patterns that are absolute or climb out, and discard names with a path separator", () => {
    expect(variant({ implode: { preRm: ["a/b"] } })).toBe(true);
    expect(variant({ implode: { preRm: ["../outside"] } })).toBe(false);
    expect(variant({ implode: { preRm: ["a/../../b"] } })).toBe(false);
    expect(variant({ implode: { preRm: [".."] } })).toBe(false);
    expect(variant({ implode: { preRm: ["/tmp/x"] } })).toBe(false);
    expect(variant({ implode: { discard: ["a/b"] } })).toBe(false);
    expect(variant({ implode: { discard: [".."] } })).toBe(false);
    expect(variant({ implode: { maxDiffLines: -1 } })).toBe(false);
  });

  it("ignores the former untracked and restore keys with a warning each", () => {
    expect(warned({ implode: { untracked: ["x"], restore: ["bun.lock"] } }).sort()).toEqual([
      "implode.restore",
      "implode.untracked",
    ]);
  });
});

describe("port range", () => {
  it("defaults to 42000-42999", () => {
    expect(loaded("db:\n  type: sqlite\n").variant.ports).toEqual({ range: "42000-42999", low: 42000, high: 42999 });
  });

  it("carries a custom range", () => {
    expect(loaded('variant:\n  ports:\n    range: "50000-50099"\n').variant.ports).toEqual({
      range: "50000-50099",
      low: 50000,
      high: 50099,
    });
  });

  it("accepts a range of one port and the widest range", () => {
    expect(variant({ ports: { range: "50000-50000" } })).toBe(true);
    expect(variant({ ports: { range: "1024-65535" } })).toBe(true);
  });

  it.each([
    "42000",
    "42999-42000",
    "80-90",
    "abc",
    "42000-70000",
    "42000-",
    "-42999",
    " 42000-42999",
  ])("rejects the range %p", (range) => {
    expect(variant({ ports: { range } })).toBe(false);
  });

  it("reads the former reservedPorts as dropped, without a warning", () => {
    const config = loaded("variant:\n  reservedPorts: [3000]\n");

    expect(config.warnings).toEqual([]);
    expect(config.variant.ports.range).toBe("42000-42999");
  });
});

describe("watches as a keyed record", () => {
  it("accepts a record and keeps the key order", () => {
    const { watches } = loaded(
      "variant:\n  watches:\n    fe:\n      kind: vite\n      dir: fe\n    be:\n      kind: nestjs\n      dir: be\n",
    ).variant;

    expect(Object.keys(watches)).toEqual(["fe", "be"]);
  });

  it("resolves the directory of a watch without dir to its key and keeps a given dir", () => {
    const { watches } = loaded(
      "variant:\n  watches:\n    fe:\n      kind: vite\n    be:\n      kind: nestjs\n      dir: server\n    my-api:\n      kind: nestjs\n",
    ).variant;

    expect(watches.fe?.dir).toBe("fe");
    expect(watches.be?.dir).toBe("server");
    expect(watches["my-api"]?.dir).toBe("my-api");
  });

  it("keeps the explicit dir of an autodetected watch", () => {
    withProject(
      "db:\n  type: sqlite\n",
      (directory) => {
        const { watches } = loadConfig({ cwd: directory }).variant;

        expect(Object.entries(watches).map(([key, watch]) => [key, watch.dir])).toEqual([["web", "a/web"]]);
      },
      ["a/web"],
    );
  });

  it("rejects a list and bad keys, and ignores a name setting with a warning", () => {
    expect(variant({ watches: [{ kind: "vite", dir: "fe" }] })).toBe(false);
    expect(warned({ watches: { api: { kind: "nestjs", dir: "be", name: "api" } } })).toEqual(["watches.api.name"]);
    expect(variant({ watches: { "1st": { kind: "vite", dir: "fe" } } })).toBe(false);
    expect(variant({ watches: { "a b": { kind: "vite", dir: "fe" } } })).toBe(false);
  });

  it("rejects keys that share an environment segment and names both", () => {
    const watches = { "my-api": { kind: "nestjs", dir: "a" }, my_api: { kind: "nestjs", dir: "b" } };

    expect(variant({ watches })).toBe(false);
    expect(issues({ watches })).toContain("my-api");
    expect(issues({ watches })).toContain("my_api");
  });

  it("autodetects keys from directory names, with numeric suffixes for repeats", () => {
    withProject(
      "db:\n  type: sqlite\n",
      (directory) => {
        expect(Object.keys(loadConfig({ cwd: directory }).variant.watches)).toEqual(["web", "web-2"]);
      },
      ["a/web", "b/web"],
    );
  });
});

describe("watch runtime options", () => {
  const watch = {
    kind: "nestjs",
    dir: "be",
    env: { sourceFile: ".env", overrides: { PORT: "${port}", PUBLIC_BASE_URL: "${url}" } },
    install: "bun install --frozen-lockfile",
    ready: "/api/health/live",
  };

  it("accepts the options", () => {
    expect(variant({ watches: { be: watch } })).toBe(true);
  });

  it("rejects a ready path without a leading slash", () => {
    expect(variant({ watches: { be: { ...watch, ready: "api/health" } } })).toBe(false);
  });
});

describe("watch container", () => {
  const be = { kind: "nestjs", dir: "be", container: { dockerfile: "be/Dockerfile", internalPort: 3000 } };
  const withContainer = (container: object) => ({ watches: { be: { ...be, container } } });

  it("accepts a Dockerfile with and without an internal port", () => {
    expect(variant(withContainer({ dockerfile: "fe/Dockerfile" }))).toBe(true);
    expect(variant(withContainer({ dockerfile: "be/Dockerfile", internalPort: 3000 }))).toBe(true);
  });

  it("carries the container unchanged", () => {
    const { watches } = loaded(
      "variant:\n  watches:\n    be:\n      kind: nestjs\n      dir: be\n      container:\n        dockerfile: be/Dockerfile\n",
    ).variant;

    expect(watches.be?.container).toEqual({ dockerfile: "be/Dockerfile" });
  });

  it("requires a Dockerfile and a valid internal port", () => {
    expect(variant(withContainer({ internalPort: 3000 }))).toBe(false);
    expect(variant(withContainer({ image: "app:latest" }))).toBe(false);
    expect(variant(withContainer({ dockerfile: "be/Dockerfile", internalPort: 0 }))).toBe(false);
    expect(variant(withContainer({ dockerfile: "be/Dockerfile", internalPort: 1.5 }))).toBe(false);
  });

  it.each([
    ["image", "app"],
    ["build", "bunx vite build"],
    ["static", "dist"],
    ["port", 3000],
    ["proxy", { path: "/api/", to: "be" }],
    ["volumes", ["a:b"]],
    ["env", { A: "b" }],
  ])("ignores the former container key %s with a warning", (key, value) => {
    expect(warned(withContainer({ dockerfile: "be/Dockerfile", [key]: value }))).toEqual([
      `watches.be.container.${key}`,
    ]);
  });

  it("keeps a wrong type as an error", () => {
    expect(variant(withContainer({ dockerfile: "be/Dockerfile", internalPort: "3000" }))).toBe(false);
  });
});

describe("watch output mode", () => {
  const watch = (mode: string | undefined): string =>
    `variant:\n  watches:\n    fe:\n      dir: fe\n${mode === undefined ? "" : `      output:\n        mode: ${mode}\n`}`;

  it("accepts tty and no-tty and leaves an omitted mode unset", () => {
    expect(loaded(watch("tty")).variant.watches.fe?.output?.mode).toBe("tty");
    expect(loaded(watch("no-tty")).variant.watches.fe?.output?.mode).toBe("no-tty");
    expect(loaded(watch(undefined)).variant.watches.fe?.output).toBeUndefined();
  });

  it("rejects a mode other than tty or no-tty", () => {
    expect(variant({ watches: { fe: { dir: "fe", output: { mode: "color" } } } })).toBe(false);
  });
});

describe("variant-wide commands", () => {
  it("ignores variant.up and variant.watch with a warning", () => {
    expect(warned({ up: "bun run dev", watch: "bun run watch" }).sort()).toEqual(["up", "watch"]);
  });
});
