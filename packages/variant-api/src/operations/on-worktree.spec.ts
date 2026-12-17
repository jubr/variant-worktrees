/**
 * Specification: openspec/specs/variant-cli/global-options/spec.md (--chat-phase reports as early as the variant exists)
 *
 * `onWorktree` is the library hook behind it: called once the worktree exists, before Mise install, provisioning,
 * container start or watch start.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig, readRuntime } from "variant-config";
import { createVariantClient } from "../index.js";
import { installEngineStub } from "../test/engine-stub.js";

const parents: string[] = [];
const previousPath = process.env.PATH;
afterEach(() => {
  process.env.PATH = previousPath;
  for (const parent of parents.splice(0)) {
    rmSync(parent, { recursive: true, force: true });
  }
});

const git = (cwd: string, ...args: string[]): void =>
  void execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });

interface Seen {
  slug: string;
  worktree: string;
  /** Whether the worktree directory existed when the hook ran. */
  exists: boolean;
  /** `runtime.slug` of the worktree when the hook ran: the identity of a created variant is recorded. */
  recorded: string | undefined;
  /** The Mise calls that had happened when the hook ran. */
  mise: string[];
}

/** A git repository with a `mise.toml`, a SQLite `variants.yaml`, a stub Mise and a stub container engine. */
const project = () => {
  const parent = realpathSync(mkdtempSync(join("/tmp", "variant-on-worktree-")));
  parents.push(parent);
  const repo = join(parent, "repo");
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  git(repo, "config", "user.email", "variant@example.test");
  git(repo, "config", "user.name", "Variant Tests");
  writeFileSync(join(repo, ".gitignore"), ".cache\n_v-*\n");
  writeFileSync(join(repo, "mise.toml"), "[tools]\n");
  git(repo, "add", ".gitignore", "mise.toml");
  git(repo, "commit", "-q", "-m", "initial");
  const calls = join(parent, "mise-calls");
  writeFileSync(calls, "");
  const mise = join(parent, "mise");
  writeFileSync(mise, `#!/bin/sh\necho "$*" >> "${calls}"\nexit 0\n`);
  chmodSync(mise, 0o755);
  const engine = installEngineStub(parent);
  process.env.PATH = `${engine.bin}:${previousPath ?? ""}`;
  const config = { ...loadConfig({ cwd: repo, env: {} }), db: { type: "sqlite" as const } };
  const client = createVariantClient({
    config,
    cwd: repo,
    stateDir: join(repo, ".cache", "variants"),
    miseBinPath: mise,
  });
  const miseCalls = (): string[] =>
    readFileSync(calls, "utf8")
      .split("\n")
      .filter((line) => line !== "");
  const hook = () => {
    const seen: Seen[] = [];
    return {
      seen,
      onWorktree: (info: { slug: string; worktree: string }): void => {
        seen.push({
          ...info,
          exists: existsSync(info.worktree),
          recorded: readRuntime(info.worktree, {})?.slug,
          mise: miseCalls(),
        });
      },
    };
  };
  return { repo, client, miseCalls, hook };
};

describe("onWorktree", () => {
  it("is called once by create after the worktree and its identity exist and before mise install", async () => {
    const { repo, client, miseCalls, hook } = project();
    const { seen, onWorktree } = hook();

    await client.create("demo", { miseInstall: "sync", onWorktree });

    expect(seen).toEqual([{ slug: "demo", worktree: join(repo, "_v-demo"), exists: true, recorded: "demo", mise: [] }]);
    expect(miseCalls().length).toBeGreaterThan(0);
  });

  it("is called again, once, for a worktree that already exists", async () => {
    const { repo, client, hook } = project();
    await client.create("demo", { miseInstall: "no" });
    const { seen, onWorktree } = hook();

    await client.create("demo", { miseInstall: "sync", onWorktree });

    expect(seen).toEqual([{ slug: "demo", worktree: join(repo, "_v-demo"), exists: true, recorded: "demo", mise: [] }]);
  });

  it("is called by create for main with the checkout", async () => {
    const { repo, client, hook } = project();
    const { seen, onWorktree } = hook();

    await client.create("main", { onWorktree });

    expect(seen.map(({ slug, worktree }) => ({ slug, worktree }))).toEqual([{ slug: "main", worktree: repo }]);
  });

  it("is called once by provision after the worktree exists and before mise install", async () => {
    const { repo, client, miseCalls, hook } = project();
    const { seen, onWorktree } = hook();

    await client.provision("demo", { miseInstall: "sync", onWorktree });

    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ slug: "demo", worktree: join(repo, "_v-demo"), exists: true, mise: [] });
    expect(miseCalls().length).toBeGreaterThan(0);
  });

  it("is called once by up with the worktree of a new variant", async () => {
    const { repo, client, hook } = project();
    const { seen, onWorktree } = hook();

    await client.up("demo", { onWorktree });

    expect(seen).toEqual([{ slug: "demo", worktree: join(repo, "_v-demo"), exists: true, recorded: "demo", mise: [] }]);
  });

  it("is called once by up for main with the checkout", async () => {
    const { repo, client, hook } = project();
    const { seen, onWorktree } = hook();

    await client.up("main", { onWorktree });

    expect(seen.map(({ slug, worktree }) => ({ slug, worktree }))).toEqual([{ slug: "main", worktree: repo }]);
  });

  it("is called once by a detached watch before the provisioning and the mise install", async () => {
    const { repo, client, miseCalls, hook } = project();
    const { seen, onWorktree } = hook();

    await client.watch("demo", { detach: true, miseInstall: "sync", onWorktree });

    expect(seen).toEqual([{ slug: "demo", worktree: join(repo, "_v-demo"), exists: true, recorded: "demo", mise: [] }]);
    expect(miseCalls().length).toBeGreaterThan(0);
  });

  it("is called once by a detached watch for main with the checkout", async () => {
    const { repo, client, hook } = project();
    const { seen, onWorktree } = hook();

    await client.watch("main", { detach: true, onWorktree });

    expect(seen.map(({ slug, worktree }) => ({ slug, worktree }))).toEqual([{ slug: "main", worktree: repo }]);
  });
});
