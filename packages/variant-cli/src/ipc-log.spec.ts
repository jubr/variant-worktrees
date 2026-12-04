import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LogLevel, log, setLogSink } from "variant-api";
import { schemaHeaderFor } from "variant-config";
import { formatLogEvent, takeLogLevel } from "./ipc-log.ts";
import { attachLogLevel } from "./ipc-vscode.ts";
import { runCli, runCommand, withVariants } from "./test/cli.js";

const CLEAN_DB = {
  DATABASE_URL: "",
  POSTGRES_HOST: "",
  POSTGRES_PORT: "",
  POSTGRES_USER: "",
  POSTGRES_PASSWORD: "",
  POSTGRES_DB: "",
  POSTGRES_SCHEMA: "",
  MYSQL_HOST: "",
  MYSQL_PORT: "",
  MYSQL_USER: "",
  MYSQL_PASSWORD: "",
  MYSQL_DATABASE: "",
  MYSQL_SCHEMA: "",
  MARIADB_HOST: "",
  MARIADB_PORT: "",
  MARIADB_USER: "",
  MARIADB_PASSWORD: "",
  MARIADB_DATABASE: "",
  SQLITE_DATABASE: "",
  SQLITE_PATH: "",
};

/** A project whose PostgreSQL server refuses connections, with variant `demo` on disk. */
const withUnreachable = async (
  run: (environment: Record<string, string>, directory: string) => Promise<void>,
): Promise<void> => {
  const directory = realpathSync(mkdtempSync(join("/tmp", "variant-log-level-")));
  try {
    const yaml = `${schemaHeaderFor("variants.yaml")}\n\ndb:\n  type: postgres\n  host: 127.0.0.1\n  port: 1\n  database: app\n  password: s3cret-db\n`;
    mkdirSync(join(directory, "_v-demo", ".cache", "variant"), { recursive: true });
    writeFileSync(join(directory, "variants.yaml"), yaml);
    writeFileSync(join(directory, "_v-demo", ".cache", "variant", "state.yaml"), "slug: demo\n");
    await run({ ...CLEAN_DB, VARIANT_CONFIG: join(directory, "variants.yaml") }, directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

describe("log level flag", () => {
  it("prints the contact warning on stderr and keeps it off stdout", () =>
    withUnreachable(async (environment) => {
      const result = await runCli(["list"], environment);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toMatch(/^\[warn\]/m);
      expect(result.stderr).toContain("postgres");
      expect(result.stderr).toContain("app");
      expect(result.stderr).not.toContain("SELECT");
      expect(result.stderr).not.toContain("s3cret");
      expect(result.stdout).toContain("demo");
      expect(result.stdout).not.toContain("warning:");
      expect(result.stdout).not.toContain("Cannot contact");
    }));

  it("hides the warning at error and still exits 0", () =>
    withUnreachable(async (environment) => {
      const result = await runCli(["list", "--log-level=error"], environment);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).not.toContain("Cannot contact");
      expect(result.stdout).toContain("demo");
    }));

  it("prints trace lines when the threshold is trace", () =>
    withUnreachable(async (environment, directory) => {
      const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
      const result = await runCommand(["bun", cli], ["list", "--log-level=trace"], environment, directory);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toMatch(/^\[trace\]/m);
      expect(result.stderr).not.toContain("listed variants");
    }));

  it("selects debug when the flag comes before the command name", () =>
    withVariants(async (environment, directory) => {
      const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
      const debug = await runCommand(["bun", cli], ["--log-level=debug", "list"], environment, directory);
      expect(debug.exitCode).toBe(0);
      expect(debug.stderr).not.toContain("connect failed");
      expect(debug.stderr).not.toMatch(/^\[trace\]/m);
      const trace = await runCommand(["bun", cli], ["--log-level=trace", "list"], environment, directory);
      expect(trace.exitCode).toBe(0);
      expect(trace.stderr).toContain("[trace] ipc connect failed: file not found");
    }));

  it("treats warning as warn", () =>
    withUnreachable(async (environment) => {
      const result = await runCli(["list", "--log-level=warning"], environment);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toMatch(/^\[warn\]/m);
      expect(result.stderr).not.toMatch(/^\[debug\]/m);
    }));

  it("rejects an unknown level without running the command", () =>
    withVariants(async (environment) => {
      const result = await runCli(["list", "--log-level=loud"], environment);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("--log-level");
      expect(result.stderr).toContain("trace");
      expect(result.stderr).toContain("debug");
      expect(result.stderr).toContain("info");
      expect(result.stderr).toContain("warn");
      expect(result.stderr).toContain("error");
      expect(result.stderr).not.toContain("warning");
      expect(result.stdout).not.toContain("alpha");
    }));

  it("prints a mise command at info without the slug", () => {
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    attachLogLevel(LogLevel.info);
    try {
      log(LogLevel.info, '+"mise install"', { step: "create", slug: "add-auth" });
      log(LogLevel.debug, '+"mise trust --all"', { step: "create", slug: "add-auth" });
    } finally {
      setLogSink(undefined);
      process.stderr.write = write;
    }
    expect(lines).toEqual(['[info] create +"mise install"\n']);
    expect(lines.join("")).not.toContain("add-auth");
    expect(lines.join("")).not.toContain("cmd=");
    expect(lines.join("")).not.toContain(" [cli]");
    expect(lines.join("")).not.toContain(" @cli");
  });

  it("prints the message after the level when the event has no step", () => {
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    attachLogLevel(LogLevel.info);
    try {
      log(LogLevel.info, "ready");
    } finally {
      setLogSink(undefined);
      process.stderr.write = write;
    }
    expect(lines).toEqual(["[info] ready\n"]);
  });

  it("does not treat brackets in the message as a step", () => {
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    attachLogLevel(LogLevel.info);
    try {
      log(LogLevel.info, "[provision] create schema app");
    } finally {
      setLogSink(undefined);
      process.stderr.write = write;
    }
    expect(lines).toEqual(["[info] [provision] create schema app\n"]);
  });
});

const ESC = "\u001b";

describe("log line color", () => {
  const event = { level: LogLevel.info, message: '+"mise install"', step: "create", slug: "add-auth" };

  it("colors the brackets, the level word, and the step on a terminal", () => {
    expect(formatLogEvent(event, { isTTY: true })).toBe(
      `${ESC}[90m[${ESC}[32minfo${ESC}[90m]${ESC}[0m ${ESC}[36mcreate${ESC}[0m +"mise install"\n`,
    );
  });

  it("uses the level color for trace, debug, warn, and error", () => {
    const colored = (level: LogLevel): string => formatLogEvent({ level, message: "x" }, { isTTY: true });
    expect(colored(LogLevel.trace)).toContain(`${ESC}[38;5;67mtrace`);
    expect(colored(LogLevel.debug)).toContain(`${ESC}[33mdebug`);
    expect(colored(LogLevel.warn)).toContain(`${ESC}[38;5;208mwarn`);
    expect(colored(LogLevel.error)).toContain(`${ESC}[31merror`);
  });

  it("prints a plain warn line when stderr is not a terminal or NO_COLOR is set", () => {
    const warn = { level: LogLevel.warn, message: "database down" };
    for (const output of [{ isTTY: false }, { isTTY: true, NO_COLOR: "1" }, { isTTY: true, NO_COLOR: "" }]) {
      const line = formatLogEvent(warn, output);
      expect(line.startsWith("[warn]")).toBe(true);
      expect(line).toContain("database down");
      expect(line).not.toContain(ESC);
    }
  });
});

describe("short verbosity flags", () => {
  it("maps -v, -vv and -vvv to info, debug and trace", () => {
    expect(takeLogLevel(["-v"]).level).toBe(LogLevel.info);
    expect(takeLogLevel(["list", "-vv"]).level).toBe(LogLevel.debug);
    expect(takeLogLevel(["-vvv", "list"]).level).toBe(LogLevel.trace);
    expect(takeLogLevel(["-vvvvv"]).level).toBe(LogLevel.trace);
  });

  it("takes the flags out of the arguments", () => {
    expect(takeLogLevel(["-vv", "list", "--json"]).args).toEqual(["list", "--json"]);
  });

  it("lets --log-level win wherever it stands", () => {
    expect(takeLogLevel(["-vvv", "--log-level=error"]).level).toBe(LogLevel.error);
    expect(takeLogLevel(["--log-level", "error", "-vvv"]).level).toBe(LogLevel.error);
  });

  it("keeps warning as a silent alias of warn and does not name it in the error", () => {
    expect(takeLogLevel(["--log-level=warning"]).level).toBe(LogLevel.warn);
    expect(() => takeLogLevel(["--log-level=loud"])).toThrow(/trace, debug, info, warn, error\.$/);
  });

  it("prints info lines with -v after the command and before it", () =>
    withVariants(async (environment, directory) => {
      const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
      for (const args of [
        ["down", "-s", "main", "-v"],
        ["-v", "down", "-s", "main"],
      ]) {
        const result = await runCommand(["bun", cli], args, environment, directory);
        expect(result.exitCode).toBe(0);
        expect(result.stderr).toMatch(/^\[info\] down$/m);
        expect(result.stderr).not.toMatch(/^\[debug\]/m);
      }
      const listed = await runCommand(["bun", cli], ["list", "-v"], environment, directory);
      expect(listed.exitCode).toBe(0);
      expect(listed.stderr).not.toMatch(/^\[info\] list/m);
      expect(listed.stderr).not.toMatch(/^\[debug\]/m);
      expect(listed.stdout).not.toContain("runtime:");
    }));

  it("hides the editor connect line at -vv and keeps the plain list", () =>
    withVariants(async (environment, directory) => {
      const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
      const result = await runCommand(["bun", cli], ["list", "-vv"], environment, directory);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).not.toContain("connect failed");
      expect(result.stderr).not.toMatch(/^\[trace\]/m);
      expect(result.stdout).not.toContain("runtime:");
      const trace = await runCommand(["bun", cli], ["list", "-vvv"], environment, directory);
      expect(trace.exitCode).toBe(0);
      expect(trace.stderr).toContain("[trace] ipc connect failed: file not found");
      expect(trace.stdout).not.toContain("runtime:");
    }));
});

describe("verbose is not a log level", () => {
  it("keeps the verbose listing and does not print debug lines", () =>
    withVariants(async (environment) => {
      const result = await runCli(["list", "--verbose"], environment);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("runtime:");
      expect(result.stderr).not.toMatch(/^\[debug\]/m);
    }));
});
