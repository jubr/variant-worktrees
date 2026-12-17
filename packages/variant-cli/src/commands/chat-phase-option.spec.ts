/**
 * Specification: openspec/specs/variant-cli/global-options/spec.md (--chat-phase reports a spec phase as early as the
 * variant exists)
 *
 * The global option from source in a child process, in a git repository with SQLite worktrees in a temporary directory.
 */
import { afterEach, describe, expect, it, setDefaultTimeout } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readRuntime } from "variant-config";
import { cleanProjects, project } from "../test/git-project.js";

const PHASES = ["start", "start-done", "iterate", "iterate-done", "pipeline", "pipeline-done", "wrapup", "wrapup-done"];

// AIDEV-NOTE: each test spawns the CLI several times, and the package tests run beside other steps of the hook
setDefaultTimeout(30_000);

afterEach(cleanProjects);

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
