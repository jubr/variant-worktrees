/**
 * Specification: openspec/specs/variant-cli/variant-text/spec.md (Create, up and watch text name the main tree)
 *
 * `variant create` and `variant watch` text from source in a child process, in a git repository with worktrees.
 */
import { afterEach, describe, expect, it, setDefaultTimeout } from "bun:test";
import { cleanProjects, project } from "../test/git-project.js";

// AIDEV-NOTE: each test spawns the CLI several times, and the package tests run beside other steps of the hook
setDefaultTimeout(30_000);

afterEach(cleanProjects);

const linesOf = (stdout: string): string[] => stdout.split("\n");

describe("maintree line of the CLI", () => {
  it("names the main checkout right after the worktree in create", async () => {
    const { run, repo, worktree } = project();

    const result = await run(["-s", "demo", "create", "--mise-install=no"]);

    expect(result.exitCode).toBe(0);
    const lines = linesOf(result.stdout);
    expect(lines[0]).toBe("Created demo");
    expect(lines[1]).toBe(`worktree:  ${worktree("demo")}`);
    expect(lines[2]).toBe(`maintree:  ${repo}`);
    expect(lines[3]).toStartWith("database:  ");
  });

  it("names the main checkout when run from another worktree, in the start block of watch", async () => {
    const { run, repo, worktree } = project();
    await run(["-s", "other", "create", "--mise-install=no"]);

    const result = await run(["-s", "demo", "watch", "--detach", "--mise-install=no"], {}, worktree("other"));

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`worktree:  ${worktree("demo")}\nmaintree:  ${repo}\n`);
  });

  it("is left out of the start block of the main variant", async () => {
    const { run } = project();

    const result = await run(["-s", "main", "watch", "--detach", "--mise-install=no"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("Started main (watch)");
    expect(result.stdout).not.toContain("maintree:");
  });

  it("is no field of --json, and not in status", async () => {
    const { run } = project();

    const created = await run(["-s", "demo", "create", "--mise-install=no", "--json"]);
    const status = await run(["-s", "demo", "status"]);

    expect(created.stdout).not.toContain("maintree");
    expect(status.stdout).not.toContain("maintree");
  });
});
