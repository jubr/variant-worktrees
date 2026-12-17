import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { platformToken, VERSION_BANNER, variantString } from "variant-api";
import { runCli, runCommand, withVariants } from "./test/cli.js";

/** Package version plus `variantString` for this checkout. */
const versionToken = (version: string): string => {
  const directory = join(import.meta.dir, "..");
  const git = (args: string[]): string =>
    execFileSync("git", ["-C", directory, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
  const commit = git(["rev-parse", "HEAD"]);
  let commits = git(["rev-list", "--count", "HEAD"]);
  try {
    const tag = git(["describe", "--tags", "--abbrev=0"]);
    commits = git(["rev-list", "--count", `${tag}..HEAD`]);
  } catch {
    // A checkout with no tag counts every commit.
  }
  const variant = variantString({ branch, commitsSinceTag: Number(commits), commit });
  return variant ? `${version}-${variant}` : version;
};

/** The version text of two runs differs by the clock when the build is not of `main`, so compare it without the time. */
const sameClock = (text: string): string => text.replace(/\(\d{4}-\d{2}-\d{2}[^)]*\)/, "(date)");

/** The CLI under test runs on the default Bun runtime. */
const detailsLine = `${platformToken(process.platform, process.arch)}, bun-v${Bun.version}, https://github.com/jubr/variant-worktrees`;

/** Empty variant (`main`, or no commit) is a UTC date. Any other variant is a UTC date and time. */
const parenthetical = (token: string, version: string): string =>
  token === version ? String.raw`\d{4}-\d{2}-\d{2}` : String.raw`\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}`;

const expectVersionOutput = (stdout: string, token: string, version: string): void => {
  const lines = stdout.trimEnd().split("\n");
  expect(lines[0]).toMatch(
    new RegExp(`^${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\(${parenthetical(token, version)}\\)$`),
  );
  expect(lines).toHaveLength(2);
  expect(lines[1]).toBe(detailsLine);
  expect(stdout).not.toContain(VERSION_BANNER);
};

describe("variant CLI", () => {
  it("does not log list, with or without the flags typed after it", async () => {
    const plain = await runCli(["list", "--log-level=info"]);
    const verbose = await runCli(["list", "--verbose", "--log-level=info"]);

    expect(plain.exitCode).toBe(0);
    expect(verbose.exitCode).toBe(0);
    expect(plain.stderr).not.toContain("[info] list");
    expect(verbose.stderr).not.toContain("[info] list");
  });

  it("does not log config", async () => {
    const result = await runCli(["config", "--verbose", "--log-level=info"]);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).not.toContain("[info] config");
  });

  it("does not log a lifecycle command when the user asks for help", async () => {
    const result = await runCli(["watch", "--help", "--log-level=info"]);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).not.toContain("[info] watch");
  });

  it("logs a lifecycle command with the flags as they were typed", async () => {
    const directory = mkdtempSync(join("/tmp", "variant-cli-log-"));
    const configPath = join(directory, "variants.yaml");
    writeFileSync(configPath, "db:\n  type: sqlite\n");
    try {
      const result = await runCli(["create", "--from", "abc", "--pull-ff=no", "--log-level=info"], {
        VARIANT_CONFIG: configPath,
        VARIANT_WORKTREE: "0",
      });

      expect(result.stderr).toContain("[info] create --from abc --pull-ff=no\n");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("lists lifecycle commands in help", async () => {
    const result = await runCli(["--help"]);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("create");
    expect(result.stdout).toContain("provision");
  });

  it("shows help when invoked without arguments", async () => {
    const noArgs = await runCli([]);
    const explicitHelp = await runCli(["--help"]);
    expect(noArgs.exitCode).toBe(0);
    expect(sameClock(noArgs.stdout)).toBe(sameClock(explicitHelp.stdout));
    expect(noArgs.stderr).toBe(explicitHelp.stderr);
  });

  it("starts the help with the text of --version", async () => {
    const { version } = (await Bun.file(`${import.meta.dir}/../package.json`).json()) as { version: string };
    const flag = await runCli(["--version"]);
    const token = versionToken(version);
    expectVersionOutput(flag.stdout, token, version);

    for (const args of [["--help"], ["-h"], []]) {
      const help = await runCli(args);
      expect(help.exitCode).toBe(0);
      expect(sameClock(help.stdout).startsWith(`${sameClock(flag.stdout)}\n`)).toBe(true);
      expect(help.stdout.slice(flag.stdout.length + 1)).toContain("USAGE:");
      expect(help.stdout).not.toMatch(/^variant v\d/m);
    }
  });

  it("leaves the help of a command without the version text", async () => {
    const help = await runCli(["list", "--help"]);

    expect(help.stdout).toMatch(/^variant list v\d/);
    expect(help.stdout).not.toContain("https://github.com/jubr/variant-worktrees");
  });

  it("has no destroy command; implode replaces it", async () => {
    const help = await runCli(["--help"]);
    const destroy = await runCli(["destroy"]);

    expect(help.stdout).toContain("implode");
    expect(help.stdout).not.toContain("destroy");
    expect(destroy.exitCode).not.toBe(0);
  });

  it("lists the runtime commands with their descriptions", async () => {
    const help = (await runCli(["--help"])).stdout;

    for (const name of ["up", "down", "deprovision", "watch", "implode"]) {
      expect(help).toMatch(new RegExp(`^\\s+${name}\\s+\\S`, "m"));
    }
  });

  it("lists --from with no short flag on the commands that create a worktree", async () => {
    for (const name of ["create", "provision", "up", "watch"]) {
      const help = (await runCli([name, "--help"])).stdout;
      expect(help).toContain("--from");
      expect(help).not.toContain("-f, --from");
    }
    const short = await runCli(["create", "-f", "feat/other"]);
    expect(short.exitCode).not.toBe(0);
    expect(short.stderr).toContain("Unknown flag");
  });

  it("lists --pull-ff with no short flag on the commands that create a worktree", async () => {
    for (const name of ["create", "provision", "up", "watch"]) {
      const help = (await runCli([name, "--help"])).stdout;
      expect(help).toContain("--pull-ff");
      expect(help).not.toMatch(/-\w, --pull-ff/);
    }
  });

  it("lists --mise-install with no short flag on create, provision, and watch", async () => {
    for (const name of ["create", "provision", "watch"]) {
      const help = (await runCli([name, "--help"])).stdout;
      expect(help).toContain("--mise-install");
      expect(help).toContain("bg");
      expect(help).toContain("sync");
      expect(help).toContain("no");
      expect(help).toContain("background");
      expect(help).not.toMatch(/-\w, --mise-install/);
    }
  });

  it("rejects --mise-install on up, down, implode, and config", async () => {
    for (const name of ["up", "down", "implode", "config"]) {
      const result = await runCli([name, "--mise-install=no"]);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("Unknown flag: --mise-install");
    }
  });

  it("rejects --pull-ff on down and implode", async () => {
    for (const name of ["down", "implode"]) {
      const result = await runCli([name, "--pull-ff"]);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("Unknown flag: --pull-ff");
    }
  });

  it("rejects --from on down and implode", async () => {
    for (const name of ["down", "implode"]) {
      const result = await runCli([name, "--from", "abc123"]);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("Unknown flag: --from");
    }
  });

  it("takes --detach, --force and --verbose", async () => {
    expect((await runCli(["watch", "--help"])).stdout).toContain("--detach");
    expect((await runCli(["watch", "--help"])).stdout).toContain("--reprovision");
    expect((await runCli(["implode", "--help"])).stdout).toContain("--force");
    expect((await runCli(["implode", "--help"])).stdout).toContain("--branch-rm");
    const implodeHelp = (await runCli(["implode", "--help"])).stdout;
    expect(implodeHelp).toContain("yes or no");
    expect(implodeHelp).not.toContain("true");
    expect(implodeHelp).not.toContain("false");
    expect((await runCli(["provision", "--help"])).stdout).toContain("--verbose");
  });

  it("rejects branch-rm tokens other than yes and no", async () => {
    for (const value of ["maybe"]) {
      const result = await runCli(["implode", `--branch-rm=${value}`, "-s", "demo"]);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("--branch-rm");
      expect(result.stderr).toContain("yes, no");
    }
    const bare = await runCli(["implode", "--branch-rm"]);
    expect(bare.exitCode).not.toBe(0);
    expect(bare.stderr).toContain("--branch-rm");
    expect(bare.stderr).toContain("yes, no");
  });

  it("takes --verbose, and not -v, on every command that has it", async () => {
    for (const name of ["config", "create", "list", "provision", "up", "down", "deprovision", "watch", "implode"]) {
      const help = (await runCli([name, "--help"])).stdout;
      expect(help).toContain("--verbose");
      expect(help).not.toContain("-v, --verbose");
    }
    expect((await runCli(["config", "--verbose"])).exitCode).toBe(0);
  });

  it("keeps --version as the only version flag", async () => {
    const { version } = (await Bun.file(`${import.meta.dir}/../package.json`).json()) as { version: string };
    const token = versionToken(version);
    const verbose = await runCli(["-v", "config"]);
    const flag = await runCli(["--version"]);

    expect(verbose.stdout).not.toContain(token);
    expect(verbose.stdout).not.toContain(VERSION_BANNER);
    expectVersionOutput(flag.stdout, token, version);
  });

  describe("global slug option", () => {
    it("takes -s after and before the command name", () =>
      withVariants(async (environment) => {
        const after = await runCli(["status", "-s", "alpha", "--json"], environment);
        const before = await runCli(["-s", "alpha", "status", "--json"], environment);
        const long = await runCli(["--slug=alpha", "status", "--json"], environment);

        expect(JSON.parse(after.stdout)).toMatchObject({ slug: "alpha" });
        expect(before.stdout).toBe(after.stdout);
        expect(long.stdout).toBe(after.stdout);
      }));

    it("is ignored without a message by commands that take no slug", () =>
      withVariants(async (environment) => {
        const plain = await runCli(["list", "--json"], environment);
        const list = await runCli(["list", "-s", "alpha", "--json"], environment);
        const config = await runCli(["-s", "alpha", "config", "--json"], environment);

        expect(list.exitCode).toBe(0);
        expect(list.stderr).toBe("");
        expect(list.stdout).toBe(plain.stdout);
        expect(config.exitCode).toBe(0);
        expect(config.stderr).toBe("");
      }));

    it("fails when a slug is given as a positional argument", () =>
      withVariants(async (environment) => {
        for (const name of ["status", "implode", "create"]) {
          const result = await runCli([name, "alpha"], environment);
          expect(result.exitCode).toBe(1);
          expect(result.stderr).toContain("alpha");
          expect(result.stderr).toContain("-s");
          expect(result.stdout).toBe("");
        }
      }));

    it("fails when -s has no value", () =>
      withVariants(async (environment) => {
        const result = await runCli(["status", "-s"], environment);
        expect(result.exitCode).toBe(1);
        expect(result.stderr).toContain("-s requires a slug");
      }));
  });

  describe("warnings for extra properties", () => {
    const withExtra = async (run: (environment: Record<string, string>) => Promise<void>): Promise<void> => {
      const directory = mkdtempSync(join("/tmp", "variant-cli-warn-"));
      const configPath = join(directory, "variants.yaml");
      writeFileSync(configPath, "db:\n  type: sqlite\n  colour: red\nvariant:\n  ui:\n    color: red\n");
      try {
        await run({ VARIANT_CONFIG: configPath });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    };

    it("prints one warning line per extra key on stderr and still runs the command", () =>
      withExtra(async (environment) => {
        const result = await runCli(["config", "--json"], environment);
        const lines = result.stderr.split("\n").filter((line) => line.startsWith("warning:"));

        expect(result.exitCode).toBe(0);
        expect(lines).toHaveLength(2);
        expect(lines.join("\n")).toContain("variants.yaml: unknown key db.colour");
        expect(lines.join("\n")).toContain("variants.yaml: unknown key variant.ui.color");
        expect(JSON.parse(result.stdout).warnings).toHaveLength(2);
      }));

    it("keeps standard output free of warnings", () =>
      withExtra(async (environment) => {
        const result = await runCli(["list", "--json"], environment);

        expect(result.exitCode).toBe(0);
        expect(result.stdout).not.toContain("warning:");
        expect(JSON.parse(result.stdout)).toBeArray();
      }));

    it("warns about an unknown key in state.yaml and still lists the worktree", () =>
      withVariants(
        async (environment, directory) => {
          const mainState = join(directory, ".cache/variant/state.yaml");
          const gammaState = join(directory, "_v-gamma/.cache/variant/state.yaml");
          const warningLines = (stderr: string): string[] =>
            stderr.split("\n").filter((line) => line.startsWith("warning:"));

          const config = await runCli(["config", "--json"], environment);
          const listed = await runCli(["list", "--json"], environment);

          expect(config.exitCode).toBe(0);
          expect(warningLines(config.stderr)).toEqual([`warning: ${mainState}: unknown key colour`]);
          expect(config.stdout).not.toContain("warning:");
          expect(listed.exitCode).toBe(0);
          expect(listed.stdout).not.toContain("warning:");
          expect(JSON.parse(listed.stdout).map((record: { slug: string }) => record.slug)).toContain("gamma");
          expect(warningLines(listed.stderr).sort()).toEqual(
            [`warning: ${mainState}: unknown key colour`, `warning: ${gammaState}: unknown key tint`].sort(),
          );
        },
        {
          ".cache/variant/state.yaml": "slug: main\ncolour: blue\n",
          "_v-gamma/.cache/variant/state.yaml": "slug: gamma\ntint: red\n",
        },
      ));

    it("prints nothing for a configuration without extra keys", async () => {
      const directory = mkdtempSync(join("/tmp", "variant-cli-warn-"));
      const configPath = join(directory, "variants.yaml");
      writeFileSync(configPath, "db:\n  type: sqlite\n");
      try {
        const result = await runCli(["config", "--json"], { VARIANT_CONFIG: configPath });

        expect(result.stderr).not.toContain("warning:");
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  });

  it("prints the watch summary as soon as the pids are known", async () => {
    const directory = mkdtempSync(join("/tmp", "variant-cli-watch-"));
    const configPath = join(directory, "variants.yaml");
    writeFileSync(
      configPath,
      "db:\n  type: sqlite\nvariant:\n  open: false\n  watches:\n    be: { kind: nestjs, dir: ., watch: sleep 30 }\n",
    );
    const { FORCE_COLOR: _color, ...inherited } = process.env;
    const proc = Bun.spawn(["bun", "run", "src/cli.ts", "watch", "-s", "demo"], {
      cwd: join(import.meta.dir, ".."),
      env: { ...inherited, NO_COLOR: "1", VARIANT_WORKTREE: "0", VARIANT_CONFIG: configPath },
      stdout: "pipe",
      stderr: "pipe",
    });
    const decoder = new TextDecoder();
    let stdout = "";
    const reading = (async () => {
      for await (const chunk of proc.stdout) {
        stdout += decoder.decode(chunk);
      }
    })();
    const deadline = Date.now() + 3000;
    try {
      while (Date.now() < deadline && !stdout.includes("pid ")) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(proc.exitCode).toBeNull();
      expect(stdout).toContain("Started demo (watch)");
      expect(stdout).toMatch(/pid \d+/);
      // The pid line prints before the SIGINT listener exists. A signal in that gap exits 130 with no exit line.
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(proc.exitCode).toBeNull();
      proc.kill("SIGINT");
      const exitCode = await proc.exited;
      await reading;
      expect(exitCode).toBe(130);
      expect(stdout.match(/Started demo \(watch\)/g)).toHaveLength(1);
      expect(stdout).toMatch(/exit code:\s+130/);
    } finally {
      proc.kill();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("sets the exit code of an attached watch from its result", async () => {
    const directory = mkdtempSync(join("/tmp", "variant-cli-watch-"));
    const configPath = join(directory, "variants.yaml");
    writeFileSync(
      configPath,
      "db:\n  type: sqlite\nvariant:\n  open: false\n  watches:\n    be: { kind: nestjs, dir: ., watch: exit 0 }\n",
    );
    try {
      const result = await runCli(["watch", "-s", "demo", "--json"], { VARIANT_CONFIG: configPath });

      expect(JSON.parse(result.stdout).exitCode).toBe(1);
      expect(result.exitCode).toBe(1);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("prints detected config as JSON with --json", async () => {
    const result = await runCli(["config", "--json"]);
    expect(result.exitCode).toBe(0);
    const config = JSON.parse(result.stdout);
    expect(config.db).toBeDefined();
    expect(config.variant).toBeDefined();
    expect(config.db.password).not.toBe("pnv_password");
  });

  it("runs the config, create, list, implode smoke sequence", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-cli-")));
    const configPath = join(directory, "variants.yaml");
    writeFileSync(configPath, "db:\n  type: sqlite\n");
    execFileSync("git", ["init", "-q", "-b", "main", directory]);
    execFileSync("git", ["-C", directory, "config", "user.email", "variant@example.test"]);
    execFileSync("git", ["-C", directory, "config", "user.name", "Variant Tests"]);
    execFileSync("git", ["-C", directory, "commit", "-q", "--allow-empty", "-m", "initial"]);
    const environment = { VARIANT_CONFIG: configPath, VARIANT_WORKTREE: "1" };
    const variant = (args: string[]) =>
      runCommand(["bun", join(import.meta.dir, "../src/cli.ts")], args, environment, directory);
    try {
      expect((await variant(["config"])).exitCode).toBe(0);
      expect((await variant(["create", "-s", "test-feature"])).exitCode).toBe(0);
      expect((await variant(["list"])).stdout).toContain("test-feature");
      const quiet = await variant(["implode", "-s", "test-feature"]);
      expect(quiet.exitCode).toBe(0);
      expect(quiet.stdout).toContain("removed branch feat/test-feature");
      expect(quiet.stderr).not.toContain("[debug]");
      expect(
        execFileSync("git", ["-C", directory, "branch", "--list", "feat/test-feature"], { encoding: "utf8" }),
      ).toBe("");

      expect((await variant(["create", "-s", "other"])).exitCode).toBe(0);
      const kept = await variant(["implode", "-s", "other", "--branch-rm=no", "--log-level=trace"]);
      expect(kept.exitCode).toBe(0);
      expect(kept.stderr).toContain("[trace] kept branch feat/other");
      expect(execFileSync("git", ["-C", directory, "branch", "--list", "feat/other"], { encoding: "utf8" })).toContain(
        "feat/other",
      );
      const removed = await variant(["implode", "-s", "other", "--log-level=trace"]);
      expect(removed.stderr).toContain("[trace] removed branch feat/other");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 30_000);

  it("exits before a background install finishes and skips install for no", async () => {
    const parent = realpathSync(mkdtempSync(join("/tmp", "variant-cli-mise-")));
    const directory = join(parent, "repo");
    const marker = join(parent, "finished");
    const log = join(parent, "calls");
    const binary = join(parent, "mise");
    writeFileSync(
      binary,
      `#!/bin/sh\necho "$3" >> "${log}"\ncase "$3" in install) sleep 0.4; echo done > "${marker}";; esac\nexit 0\n`,
    );
    chmodSync(binary, 0o755);
    execFileSync("git", ["init", "-q", "-b", "main", directory]);
    execFileSync("git", ["-C", directory, "config", "user.email", "variant@example.test"]);
    execFileSync("git", ["-C", directory, "config", "user.name", "Variant Tests"]);
    writeFileSync(join(directory, "mise.toml"), "[tools]\n");
    writeFileSync(join(directory, "variants.yaml"), `db:\n  type: sqlite\nvariant:\n  mise:\n    binPath: ${binary}\n`);
    execFileSync("git", ["-C", directory, "add", "mise.toml", "variants.yaml"]);
    execFileSync("git", ["-C", directory, "commit", "-q", "-m", "initial"]);
    writeFileSync(log, "");
    const variant = (args: string[]) =>
      runCommand(["bun", join(import.meta.dir, "../src/cli.ts")], args, { VARIANT_WORKTREE: "1" }, directory);
    try {
      const created = await variant(["create", "--slug", "demo"]);
      expect(created.exitCode).toBe(0);
      expect(existsSync(marker)).toBe(false);
      expect(created.stderr).toContain("background");
      const deadline = Date.now() + 3000;
      while (!existsSync(marker) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(existsSync(marker)).toBe(true);

      writeFileSync(log, "");
      const skipped = await variant(["create", "--mise-install=no", "--slug", "quiet"]);
      expect(skipped.exitCode).toBe(0);
      expect(readFileSync(log, "utf8")).toBe("");
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("rejects --mise-install=later before creating a worktree", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-cli-mise-")));
    writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");
    execFileSync("git", ["init", "-q", "-b", "main", directory]);
    execFileSync("git", ["-C", directory, "config", "user.email", "variant@example.test"]);
    execFileSync("git", ["-C", directory, "config", "user.name", "Variant Tests"]);
    execFileSync("git", ["-C", directory, "commit", "-q", "--allow-empty", "-m", "initial"]);
    try {
      const result = await runCommand(
        ["bun", join(import.meta.dir, "../src/cli.ts")],
        ["create", "--mise-install=later", "--slug", "demo"],
        { VARIANT_WORKTREE: "1" },
        directory,
      );
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("bg, sync, or no");
      expect(existsSync(join(directory, "_v-demo"))).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("internal watch relay", () => {
  it("runs the relay before command parsing", async () => {
    const directory = realpathSync(mkdtempSync(join("/tmp", "variant-relay-")));
    const log = join(directory, "watch.log");
    try {
      const proc = Bun.spawn(["bun", "run", "src/cli.ts", "--internal-watch-relay"], {
        cwd: join(import.meta.dir, ".."),
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
        env: { ...process.env, NO_COLOR: "1" },
      });
      proc.stdin.write(
        JSON.stringify({
          launches: [
            {
              key: "fe",
              command: "echo ready",
              cwd: directory,
              env: { PATH: process.env.PATH ?? "/usr/bin:/bin" },
            },
          ],
          startDelayMs: 0,
          logPath: log,
        }),
      );
      proc.stdin.end();
      const [exitCode, stdout, stderr] = await Promise.all([
        proc.exited,
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
      ]);
      expect(exitCode).toBe(0);
      expect(stdout).toContain('"pids"');
      expect(stdout).not.toContain("Usage");
      expect(stderr).not.toContain("Unknown command");
      expect(readFileSync(log, "utf8")).toContain("[fe] ready\n");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
