/**
 * Specification: openspec/specs/variant-cli/global-options/spec.md (--chat-phase reports a spec phase as early as the
 * variant exists)
 *
 * The global option from source in a child process, in a git repository with SQLite worktrees in a temporary directory.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readRuntime } from "variant-config";
import { runCommand } from "../test/cli.js";

const cli = ["bun", "run", join(import.meta.dir, "../cli.ts")];
const PHASES = ["start", "start-done", "iterate", "iterate-done", "pipeline", "pipeline-done", "wrapup", "wrapup-done"];

const parents: string[] = [];
afterEach(() => {
  for (const parent of parents.splice(0)) {
    rmSync(parent, { recursive: true, force: true });
  }
});

const git = (cwd: string, ...args: string[]): void =>
  void execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });

/**
 * A git repository with a committed `mise.toml`, a SQLite `variants.yaml` and a stub Mise. When `mise install` runs the
 * stub copies the runtime state of the worktree to `<parent>/state-at-install`, so a test sees what was recorded by then.
 */
const project = () => {
  const parent = realpathSync(mkdtempSync(join("/tmp", "variant-chat-phase-option-")));
  parents.push(parent);
  const repo = join(parent, "repo");
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  git(repo, "config", "user.email", "variant@example.test");
  git(repo, "config", "user.name", "Variant Tests");
  const mise = join(parent, "mise");
  writeFileSync(
    mise,
    `#!/bin/sh\ncase "$3" in install) cp "$2/.cache/variant/state.yaml" "${parent}/state-at-install" 2>/dev/null || echo none > "${parent}/state-at-install";; esac\nexit 0\n`,
  );
  chmodSync(mise, 0o755);
  writeFileSync(join(repo, ".gitignore"), ".cache\n_v-*\n");
  writeFileSync(join(repo, "mise.toml"), "[tools]\n");
  writeFileSync(join(repo, "variants.yaml"), `db:\n  type: sqlite\nvariant:\n  mise:\n    binPath: ${mise}\n`);
  git(repo, "add", ".gitignore", "mise.toml", "variants.yaml");
  git(repo, "commit", "-q", "-m", "initial");
  const run = (args: string[], environment: Record<string, string> = {}) =>
    runCommand(cli, args, { VARIANT_WORKTREE: "1", CURSOR_CONVERSATION_ID: "c1", ...environment }, repo);
  const worktree = (slug: string): string => join(repo, `_v-${slug}`);
  const atInstall = (): string =>
    existsSync(join(parent, "state-at-install")) ? readFileSync(join(parent, "state-at-install"), "utf8") : "";
  return { parent, repo, run, worktree, atInstall };
};

/** The lines of `variant chat phase` that name the variant and the phase. */
const reportLine = (stdout: string, slug: string, phase: string): number =>
  stdout.split("\n").findIndex((line) => line.includes(slug) && line.includes(phase) && !line.startsWith("Created"));

describe("--chat-phase", () => {
  it("reports after the worktree exists and before mise install, and prints its line before Created", async () => {
    const { run, worktree, atInstall } = project();

    const result = await run(["-s", "demo", "create", "--mise-install=sync", "--chat-phase=start"]);

    expect(result.exitCode).toBe(0);
    expect(readRuntime(worktree("demo"), {})).toMatchObject({ slug: "demo", phase: "start" });
    expect(readRuntime(worktree("demo"), {})?.chats?.cursor).toEqual([{ id: "c1", phase: "start" }]);
    expect(atInstall()).toContain("phase: start");
    const lines = result.stdout.split("\n");
    const reported = reportLine(result.stdout, "demo", "start");
    expect(reported).toBe(0);
    expect(lines.findIndex((line) => line.startsWith("Created demo"))).toBeGreaterThan(reported);
  });

  it("is taken before and after the command name", async () => {
    const { run, worktree } = project();

    const before = await run(["--chat-phase=start", "-s", "one", "create", "--mise-install=no"]);
    const after = await run(["-s", "two", "create", "--mise-install=no", "--chat-phase", "start"]);

    expect(before.exitCode).toBe(0);
    expect(after.exitCode).toBe(0);
    expect(readRuntime(worktree("one"), {})?.phase).toBe("start");
    expect(readRuntime(worktree("two"), {})?.phase).toBe("start");
  });

  it("reports before a command without a worktree step and prints its line before the command output", async () => {
    const { run, worktree } = project();
    await run(["-s", "demo", "create", "--mise-install=no"]);

    const result = await run(["-s", "demo", "status", "--chat-phase=iterate"]);

    expect(result.exitCode).toBe(0);
    expect(readRuntime(worktree("demo"), {})?.phase).toBe("iterate");
    const lines = result.stdout.split("\n");
    expect(reportLine(result.stdout, "demo", "iterate")).toBe(0);
    expect(lines.length).toBeGreaterThan(2);
  });

  it("reports for an existing worktree of a detached watch", async () => {
    const { run, worktree } = project();
    await run(["-s", "demo", "create", "--mise-install=no"]);

    const result = await run(["-s", "demo", "watch", "--detach", "--mise-install=no", "--chat-phase=iterate"]);

    expect(result.exitCode).toBe(0);
    expect(readRuntime(worktree("demo"), {})?.phase).toBe("iterate");
    expect(reportLine(result.stdout, "demo", "iterate")).toBeGreaterThanOrEqual(0);
  });

  it("keeps --json one document and records the phase", async () => {
    const { run, worktree } = project();

    const result = await run(["-s", "demo", "create", "--mise-install=no", "--json", "--chat-phase=start"]);

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ slug: "demo", exists: true });
    expect(readRuntime(worktree("demo"), {})?.phase).toBe("start");
  });

  it("keeps --yaml free of the report line", async () => {
    const { run } = project();

    const result = await run(["-s", "demo", "create", "--mise-install=no", "--yaml", "--chat-phase=start"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.startsWith("slug: demo")).toBe(true);
  });

  it("does not fail the command when the report fails, and warns", async () => {
    const { run, worktree } = project();

    const result = await run(["-s", "demo", "create", "--mise-install=no", "--chat-phase=start"], {
      CURSOR_CONVERSATION_ID: "",
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("Created demo");
    expect(result.stderr).toContain("[warn]");
    expect(result.stderr.toLowerCase()).toContain("no chat");
    expect(readRuntime(worktree("demo"), {})?.phase).toBe("start");
  });

  it("warns and still runs the command when the variant of the report has no worktree", async () => {
    const { run } = project();

    const result = await run(["-s", "ghost", "list", "--chat-phase=iterate"]);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain("[warn]");
    expect(result.stderr).toContain("ghost");
  });

  it("fails for an unknown phase before anything runs and names the eight phases", async () => {
    const { run, worktree } = project();

    const result = await run(["-s", "demo", "create", "--chat-phase=finished"]);

    expect(result.exitCode).toBe(1);
    for (const phase of PHASES) {
      expect(result.stderr).toContain(phase);
    }
    expect(existsSync(worktree("demo"))).toBe(false);
  });

  it("fails for a missing value and does not run the command", async () => {
    const { run, worktree } = project();

    const result = await run(["-s", "demo", "create", "--chat-phase"]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("--chat-phase requires a phase");
    expect(existsSync(worktree("demo"))).toBe(false);
  });

  it("is ignored by chat, which reports its own phase once", async () => {
    const { run, worktree } = project();
    await run(["-s", "demo", "create", "--mise-install=no"]);

    const result = await run(["chat", "phase", "iterate", "-s", "demo", "--chat-phase=start"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim().split("\n")).toHaveLength(1);
    expect(readRuntime(worktree("demo"), {})).toMatchObject({ phase: "iterate" });
    expect(readRuntime(worktree("demo"), {})?.chats?.cursor).toEqual([{ id: "c1", phase: "iterate" }]);
  });
});
