import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";
import { parse as parseYaml } from "yaml";
import { runCommand } from "./test/cli.js";

/** Specification: openspec/specs/variant-api/bootstrap/spec.md, openspec/specs/variant-api/commands/spec.md (Required flags) */

let directory: string;
let work: string;
let remote: string;
let miseLog: string;

beforeEach(() => {
  directory = realpathSync(mkdtempSync(join("/tmp", "variant-cli-bootstrap-")));
  work = join(directory, "work");
  mkdirSync(work);
  remote = join(directory, "shop-api.git-source", "shop-api");
  mkdirSync(remote, { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main", remote]);
  writeFileSync(join(remote, "AGENTS.md"), "# agents\n");
  execFileSync("git", ["-C", remote, "add", "."]);
  execFileSync("git", [
    "-C",
    remote,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.test",
    "commit",
    "-q",
    "-m",
    "x",
  ]);
  // AIDEV-NOTE: a stand-in `mise` first on PATH keeps the tests off the real trust state of the machine
  mkdirSync(join(directory, "bin"));
  miseLog = join(directory, "mise.log");
  writeFileSync(miseLog, "");
  const binary = join(directory, "bin", "mise");
  writeFileSync(
    binary,
    [
      "#!/bin/sh",
      `echo "$*" >> "${miseLog}"`,
      'for word in "$@"; do',
      '  case "$word" in config|ls) echo "[]";; esac',
      "done",
      "exit 0",
      "",
    ].join("\n"),
  );
  chmodSync(binary, 0o755);
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const bootstrap = (...args: string[]) =>
  runCommand(
    ["bun", "run", `${import.meta.dir}/../src/cli.ts`, "bootstrap", ...args],
    [],
    { PATH: `${join(directory, "bin")}${delimiter}${process.env.PATH ?? ""}` },
    work,
  );

const miseCalls = (): string[] =>
  readFileSync(miseLog, "utf8")
    .split("\n")
    .filter((line) => line !== "");

describe("variant bootstrap", () => {
  it("clones into the root, links the shared files and names each step in the text output", async () => {
    const result = await bootstrap("--url", remote, "--abbr", "sa");

    expect(result.stderr).not.toContain("Error");
    expect(result.exitCode).toBe(0);
    expect(result.stdout.split("\n")[0]).toBe(`Bootstrapped ${join(work, "sa")}`);
    expect(result.stdout).toMatch(/checkout:\s+.*\/sa\/shop-api/);
    expect(result.stdout).toMatch(/symlinks:\s+.*AGENTS\.md created/);
    expect(result.stdout).toMatch(/mise\.local\.toml:\s+created /);
    expect(result.stdout).toMatch(/mise trust:\s+.*not trusted/);
    expect(result.stdout).toContain(`Initialized ${join(work, "sa", "shop-api")}`);
    expect(readlinkSync(join(work, "sa", "AGENTS.md"))).toBe(join("shop-api", "AGENTS.md"));
    expect(existsSync(join(work, "sa", "mise.local.toml"))).toBe(true);
    expect(existsSync(join(work, "sa", "shop-api", "variants.yaml"))).toBe(true);
  });

  it("warns on standard error that Mise trust does not work in a temporary directory", async () => {
    const result = await bootstrap("--url", remote, "--abbr", "sa");

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toMatch(/temporary directory.*mise trust does not work/);
    expect(result.stderr).toContain(join(work, "sa"));
  });

  it("trusts only the Mise file of the root by default, and the clone as well with --mise-trust yes", async () => {
    await bootstrap("--url", remote, "--abbr", "sa");
    expect(miseCalls().some((call) => call.includes("trust --all"))).toBe(false);
    expect(miseCalls().some((call) => call.includes(`trust ${join(work, "sa", "mise.local.toml")}`))).toBe(true);

    rmSync(join(work, "sa"), { recursive: true, force: true });
    writeFileSync(miseLog, "");
    const result = await bootstrap("--url", remote, "--abbr", "sa", "--mise-trust", "yes");

    expect(result.exitCode).toBe(0);
    expect(miseCalls().some((call) => call.includes(`${join(work, "sa", "shop-api")} trust --all`))).toBe(true);
  });

  it("clones into {dir}/{abbr}/{main-dir} with -C, --abbr, --main-dir and --mise-trust yes", async () => {
    const result = await runCommand(
      [
        "bun",
        "run",
        `${import.meta.dir}/../src/cli.ts`,
        "-C",
        work,
        "bootstrap",
        "--url",
        remote,
        "--abbr",
        "bs",
        "--main-dir",
        "bun-slim",
        "--mise-trust",
        "yes",
      ],
      [],
      { PATH: `${join(directory, "bin")}${delimiter}${process.env.PATH ?? ""}` },
      directory,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(new RegExp(`checkout:\\s+${join(work, "bs", "bun-slim")}\\n`));
    expect(existsSync(join(work, "bs", "bun-slim", "AGENTS.md"))).toBe(true);
    expect(existsSync(join(work, "bs", "bun-slim", "variants.yaml"))).toBe(true);
    expect(readlinkSync(join(work, "bs", "AGENTS.md"))).toBe(join("bun-slim", "AGENTS.md"));
    expect(existsSync(join(work, "bs", "shop-api"))).toBe(false);
    expect(miseCalls().some((call) => call.includes(`${join(work, "bs", "bun-slim")} trust --all`))).toBe(true);
    expect(existsSync(join(directory, "bs"))).toBe(false);
  });

  it("refuses a --main-dir with a path separator and creates nothing", async () => {
    const result = await bootstrap("--url", remote, "--main-dir", "a/b");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toMatch(/mainDir|main-dir/);
    expect(existsSync(join(work, "sa"))).toBe(false);
  });

  it("prints the result as JSON", async () => {
    const result = await bootstrap("--json", "--url", remote, "--abbr", "sa", "--root", "there");
    const json = JSON.parse(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(json).toMatchObject({
      url: remote,
      abbr: "sa",
      root: join(work, "there"),
      main: join(work, "there", "shop-api"),
      miseLocal: { status: "created" },
      miseTrust: { status: "skipped" },
    });
    expect(json.symlinks).toContainEqual({
      name: "AGENTS.md",
      status: "created",
      path: join(work, "there", "AGENTS.md"),
    });
    expect(json.symlinks).toContainEqual(expect.objectContaining({ name: ".agents", status: "missing" }));
    expect(lstatSync(join(work, "there", "AGENTS.md")).isSymbolicLink()).toBe(true);
  });

  it("prints the result as YAML", async () => {
    const result = await bootstrap("--yaml", "--url", remote, "--abbr", "sa");

    expect(parseYaml(result.stdout)).toMatchObject({ abbr: "sa", miseTrust: { status: "skipped" } });
  });

  it("fails without --url and creates nothing", async () => {
    const result = await bootstrap("--abbr", "sa");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("--url is required");
    expect(existsSync(join(work, "sa"))).toBe(false);
  });

  it("fails on an empty --url", async () => {
    const result = await bootstrap("--url", "");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("--url is required");
  });

  it("does not take the URL as a positional argument", async () => {
    const result = await bootstrap(remote);

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("Unexpected argument");
    expect(existsSync(join(work, "shop-api"))).toBe(false);
  });

  it("rejects --mise-trust true naming the flag and the tokens", async () => {
    const result = await bootstrap("--url", remote, "--mise-trust", "true");

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toMatch(/--mise-trust.*yes.*no/);
    expect(existsSync(join(work, "shop-api"))).toBe(false);
  });

  it("marks --url as required in the help and lists --mise-trust", async () => {
    const result = await bootstrap("--help");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(/--url.*\(required\)/);
    expect(result.stdout).toContain("--mise-trust");
    expect(result.stdout).toContain("--symlinks");
  });
});
