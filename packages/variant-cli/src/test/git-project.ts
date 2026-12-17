import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runCommand } from "./cli.js";

const cli = ["bun", "run", join(import.meta.dir, "../cli.ts")];

const parents: string[] = [];
/** Removes the projects made by {@link project}; call it from `afterEach`. */
export const cleanProjects = (): void => {
  for (const parent of parents.splice(0)) {
    rmSync(parent, { recursive: true, force: true });
  }
};

const git = (cwd: string, ...args: string[]): void =>
  void execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });

/**
 * A git repository with a committed `mise.toml`, a SQLite `variants.yaml` and a stub Mise. When `mise install` runs the
 * stub copies the runtime state of the worktree to `<parent>/state-at-install`, so a test sees what was recorded by then.
 */
export const project = () => {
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
  const run = (args: string[], environment: Record<string, string> = {}, cwd = repo) =>
    runCommand(cli, args, { VARIANT_WORKTREE: "1", CURSOR_CONVERSATION_ID: "c1", ...environment }, cwd);
  const worktree = (slug: string): string => join(repo, `_v-${slug}`);
  const atInstall = (): string =>
    existsSync(join(parent, "state-at-install")) ? readFileSync(join(parent, "state-at-install"), "utf8") : "";
  return { parent, repo, run, worktree, atInstall };
};
