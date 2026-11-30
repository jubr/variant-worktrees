/**
 * Specification: openspec/specs/meta/release-artifacts/spec.md
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Resource = {
  kind?: string;
  bin?: string;
  shells?: string[];
  exec?: string[];
  env?: Record<string, string>;
  archive?: string;
  asset?: string;
  repo?: string;
  os?: string;
  arch?: string;
  libc?: string;
  artifact?: string;
};

type Manifest = {
  project?: string;
  version?: string;
  url_base?: string;
  bin?: string[];
  source?: { repo?: string; tag?: string; commit?: string };
  resource?: Resource[];
};

const root = join(import.meta.dir, "..");
const manifest = Bun.TOML.parse(readFileSync(join(root, "release.toml"), "utf8")) as Manifest;
const repository = "https://github.com/jubr/variant-worktrees";

const completions = (): Resource[] => (manifest.resource ?? []).filter((resource) => resource.kind === "completion");

describe("release.toml", () => {
  test("declares bash, zsh and fish completions that run `variant completions {shell}`", () => {
    const [completion, ...others] = completions();

    expect(others).toEqual([]);
    expect(completion?.bin).toBe("variant");
    expect(completion?.shells).toEqual(["bash", "zsh", "fish"]);
    expect(completion?.exec).toEqual(["variant", "completions", "{shell}"]);
  });

  test("applies the completions to every artifact", () => {
    const [completion] = completions();

    for (const key of ["archive", "asset", "repo", "os", "arch", "libc", "artifact"] as const) {
      expect(completion?.[key]).toBeUndefined();
    }
  });

  test("names the repository and the executable", () => {
    expect(manifest.project).toBe("github.com/jubr/variant-worktrees");
    expect(manifest.bin).toEqual(["variant"]);
    expect(manifest.source?.repo).toBe(repository);
  });

  test("sets no value that differs per release", () => {
    expect(manifest.version).toBeUndefined();
    expect(manifest.url_base).toBeUndefined();
    expect(manifest.source?.tag).toBeUndefined();
    expect(manifest.source?.commit).toBeUndefined();
  });

  // AIDEV-NOTE: runs the built CLI, so it needs `task build` first, like the scripts step of `task test`.
  test("prints a non-empty script for every declared shell", () => {
    const [completion] = completions();
    const cli = join(root, "packages", "variant-cli", "dist", "cli.js");

    expect(completion?.shells?.length).toBeGreaterThan(0);
    for (const shell of completion?.shells ?? []) {
      const command = (completion?.exec ?? []).map((word) => word.replace("{shell}", shell)).slice(1);
      const run = spawnSync("bun", [cli, ...command], { encoding: "utf8" });

      expect(run.status).toBe(0);
      expect(run.stdout.trim()).not.toBe("");
    }
  });
});
