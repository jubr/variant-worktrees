import { afterAll, afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { loadConfig, readRuntime } from "variant-config";
import { stringify as stringifyYaml } from "yaml";
import { type LogEvent, setLogSink } from "../log.js";
import { isProcessAlive } from "../runtime-state.js";
import { type EngineStub, installEngineStub } from "../test/engine-stub.js";
import { stopProjectProcesses } from "../test/project-processes.js";
import { sleep, until } from "../test/wait.js";
import type { DatabaseAdapter, WatchOptions, WatchResult } from "../types.js";
import { relayModulePath, relaySpawnArgs } from "../watch-relay.js";
import { downVariant } from "./down.js";
import type { OperationContext } from "./types.js";
import { upVariant } from "./up.js";
import { watchVariant } from "./watch.js";

const originalPath = process.env.PATH;
const killAtEnd: number[] = [];
const servers: Server[] = [];
/** Every pid a test project started, collected before its directory goes. */
const everStarted = new Set<number>();
/** Project directories of tests that have not ended, so a test that timed out is still cleaned up. */
const projects = new Set<string>();
/** Stops every process of the projects and removes their directories, however the test ended. */
const stopProjects = (directories: readonly string[]): void => {
  for (const pid of stopProjectProcesses(directories)) {
    everStarted.add(pid);
  }
  for (const directory of directories) {
    projects.delete(directory);
  }
};
afterAll(() => {
  const alive = [...everStarted].filter((pid) => isProcessAlive(pid));
  expect(alive).toEqual([]);
});
afterEach(() => {
  stopProjects([...projects]);
  process.env.PATH = originalPath;
  for (const pid of killAtEnd.splice(0)) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
  for (const server of servers.splice(0)) {
    server.close();
    server.closeAllConnections();
  }
});

const untilDead = (pid: number): Promise<void> => until(() => !isProcessAlive(pid));

/** What every watched process runs: it records itself, then idles, or exits after `DIE_AFTER` milliseconds. */
const WATCH_SCRIPT = `
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
const who = process.env.WHO ?? "variant";
appendFileSync(process.env.ORDER_LOG ?? "order.log", who + " " + Date.now() + "\\n");
if (process.env.PRINT) {
  console.log("out " + who);
  console.error("err " + who);
}
if (process.env.STDOUT_LINE) console.log(process.env.STDOUT_LINE);
if (process.env.STDERR_LINE) console.error(process.env.STDERR_LINE);
if (process.env.TTY_PROBE) {
  const terminal = process.stdout.isTTY === true;
  console.log(terminal ? "tty" : "pipe");
  console.log(terminal ? "\u001b[32mgreen\u001b[0m" : "plain");
  process.stdout.write("\u001b[2J\u001b[3J\u001b[Hcleared\\n");
  // AIDEV-NOTE: console.error colors stderr on a Linux terminal. Write the plain oops the spec names.
  process.stderr.write("oops\\n");
  console.log("cols " + String(process.stdout.columns ?? 0));
  console.log("term " + (process.env.TERM ?? ""));
  process.stdin.resume();
  process.stdin.on("end", () => {
    console.log("stdin-end");
    process.exit(0);
  });
  setTimeout(() => console.log("held"), 250);
}
if (process.env.WAIT_FILE) {
  const deadline = Date.now() + 10000;
  const pause = new Int32Array(new SharedArrayBuffer(4));
  while (!existsSync(process.env.WAIT_FILE)) {
    if (Date.now() > deadline) process.exit(2);
    Atomics.wait(pause, 0, 0, 30);
  }
  console.log("ready");
}
if (process.env.STDIN_LOG) {
  process.stdin.on("data", (chunk) => appendFileSync(process.env.STDIN_LOG, chunk));
}
if (process.env.SIGNAL_LOG) {
  process.on("SIGINT", () => appendFileSync(process.env.SIGNAL_LOG, "INT\\n"));
  process.on("SIGTERM", () => {
    appendFileSync(process.env.SIGNAL_LOG, "TERM\\n");
    process.exit(0);
  });
}
if (process.env.PARTIAL_STDOUT) process.stdout.write(process.env.PARTIAL_STDOUT + "\\r");
writeFileSync("started-" + who + ".txt", String(process.pid));
if (process.env.PARTIAL_STDOUT) process.exit(0);
setInterval(() => {}, 1000);
if (process.env.DIE_AFTER) setTimeout(() => process.exit(3), Number(process.env.DIE_AFTER));
`;

const lines = (...entries: string[]): string => `${entries.join("\n")}\n`;

const watcher = (who: string, extra = ""): string =>
  `{ kind: ${who === "be" ? "nestjs" : "vite"}, dir: ${who}, watch: "${process.execPath} ../watch.js", env: { overrides: { WHO: ${who}, ORDER_LOG: "\${worktree}/order.log" } }${extra} }`;

/** `watcher`, with a process that also prints one line to stdout and one to stderr. */
const printingWatcher = (who: string): string => watcher(who).replace("ORDER_LOG:", "PRINT: '1', ORDER_LOG:");

const BASE = lines(
  "db:",
  "  type: sqlite",
  "variant:",
  "  supervise: { startDelaySeconds: 0, readyTimeoutSeconds: 3, checkoutPollSeconds: 0 }",
  "  watches:",
  `    be: ${watcher("be")}`,
  `    fe: ${watcher("fe", ", url: 'http://${slug}.vw.localhost:${port}'")}`,
);

interface Project {
  directory: string;
  engine: EngineStub;
  database: string[];
  context: OperationContext;
  messages: string[];
  opened: string[];
  watch: (options?: WatchOptions, slug?: string) => Promise<WatchResult>;
  /** An attached watch that ends when `stop()` is called. */
  attach: (options?: WatchOptions) => { done: Promise<WatchResult>; stop: () => void };
  localFile: string;
  runtime: () => {
    createdAt?: string;
    watches: Record<string, { port?: number; pid?: number; url?: string; startedAt?: string }>;
    log?: string;
  } & Record<string, unknown>;
  /** The pid of a started watch, once it has written its marker. */
  started: (who: string) => Promise<number>;
}

const withProject = async (
  run: (project: Project) => Promise<void>,
  yaml: string = BASE,
  files: Record<string, string> = {},
  env: NodeJS.ProcessEnv = {},
): Promise<void> => {
  const directory = realpathSync(mkdtempSync(join("/tmp", "variant-watch-")));
  projects.add(directory);
  try {
    for (const folder of ["fe", "be"]) {
      mkdirSync(join(directory, folder));
    }
    writeFileSync(join(directory, "watch.js"), WATCH_SCRIPT);
    for (const [path, content] of Object.entries(files)) {
      writeFileSync(join(directory, path), content);
    }
    writeFileSync(join(directory, "variants.yaml"), yaml);
    const engine = installEngineStub(directory);
    process.env.PATH = `${engine.bin}:${originalPath}`;
    const database: string[] = [];
    const adapter: DatabaseAdapter = {
      type: "sqlite",
      create: async (slug) => {
        database.push(`create ${slug}`);
        return slug;
      },
      createSchema: async (name) => {
        database.push(`schema ${name}`);
      },
      matchingSchemas: async (prefix) => {
        database.push(`match ${prefix}`);
        return [];
      },
      dropSchema: async (name) => {
        database.push(`drop ${name}`);
      },
      destroy: async (slug) => {
        database.push(`destroy ${slug}`);
        return true;
      },
      list: async () => [],
      target: (slug) => `v_${slug}`,
      close: async () => {},
    };
    const stateDir = join(directory, ".cache", "variants");
    mkdirSync(stateDir, { recursive: true });
    const context: OperationContext = {
      config: loadConfig({ cwd: directory, env }),
      variantRoot: directory,
      stateDir,
      cwd: directory,
      useWorktree: false,
      adapter,
    };
    const messages: string[] = [];
    const opened: string[] = [];
    const defaults: WatchOptions = {
      log: (line) => messages.push(line),
      opener: (url) => {
        opened.push(url);
      },
    };
    const localFile = join(directory, "variants.local.yaml");
    const watch = async (options: WatchOptions = {}, slug = "demo"): Promise<WatchResult> => {
      const result = await watchVariant(context, slug, { ...defaults, ...options });
      killAtEnd.push(...result.processes.map(({ pid }) => pid));
      return result;
    };
    await run({
      directory,
      engine,
      database,
      context,
      messages,
      opened,
      watch,
      attach: (options = {}) => {
        const abort = new AbortController();
        const done = watch({ ...options, signal: abort.signal });
        return { done, stop: () => abort.abort() };
      },
      localFile,
      runtime: () => readRuntime(directory) as never,
      started: async (who) => {
        const marker = join(directory, who, `started-${who}.txt`);
        await until(() => existsSync(marker) && readFileSync(marker, "utf8") !== "");
        const pid = Number(readFileSync(marker, "utf8"));
        killAtEnd.push(pid);
        return pid;
      },
    });
  } finally {
    stopProjects([directory]);
  }
};

/** An HTTP server whose `/health` answers 503 until `healthyAfterMs` have passed, then `status`. */
const healthServer = async (
  healthyAfterMs: number,
  status = 200,
): Promise<{ port: number; healthyAt: () => number }> => {
  const born = Date.now();
  let healthyAt = 0;
  const server = createServer((request, response) => {
    const healthy = request.url === "/health" && Date.now() - born >= healthyAfterMs;
    if (healthy && healthyAt === 0) {
      healthyAt = Date.now();
    }
    response.statusCode = healthy ? status : 503;
    response.end();
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen({ port: 0, host: "::", ipv6Only: false }, done));
  return { port: (server.address() as { port: number }).port, healthyAt: () => healthyAt };
};

const orderLog = (directory: string): { who: string; at: number }[] =>
  readFileSync(join(directory, "order.log"), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => ({ who: line.split(" ")[0] as string, at: Number(line.split(" ")[1]) }));

/** Runs attached `watch` on a terminal. Does not force exit 0, so a stuck event loop stays a hang. */
const shellWatch = async (
  directory: string,
  drive: (terminal: { write: (data: string) => void }, output: () => string) => Promise<void>,
): Promise<number | "hang"> => {
  const driver = `
    import { loadConfig } from "variant-config";
    import { watchVariant } from ${JSON.stringify(join(import.meta.dir, "watch.ts"))};
    const directory = ${JSON.stringify(directory)};
    const result = await watchVariant({
      config: loadConfig({ cwd: directory }),
      variantRoot: directory,
      stateDir: ${JSON.stringify(join(directory, ".cache", "variants"))},
      cwd: directory,
      useWorktree: false,
      adapter: {
        type: "sqlite",
        create: async (slug) => slug,
        createSchema: async () => {},
        matchingSchemas: async () => [],
        dropSchema: async () => {},
        destroy: async () => true,
        list: async () => [],
        target: (slug) => "v_" + slug,
        close: async () => {},
      },
    }, "demo", { opener: () => {} });
    if (result.exitCode !== 0) process.exit(result.exitCode);
  `;
  let text = "";
  const proc = Bun.spawn(["bun", "-e", driver], {
    cwd: join(import.meta.dir, "../.."),
    env: process.env,
    terminal: {
      cols: 80,
      rows: 24,
      data(_terminal, data) {
        text += new TextDecoder().decode(data);
      },
    },
  });
  try {
    const deadline = Date.now() + 2000;
    while (!text.includes("Interactive") && Date.now() < deadline) {
      await sleep(25);
    }
    if (!text.includes("Interactive")) {
      throw new Error(text === "" ? "no terminal output" : text);
    }
    await drive(proc.terminal, () => text);
    return await Promise.race([proc.exited, sleep(2500).then(() => "hang" as const)]);
  } finally {
    proc.kill();
  }
};

describe("watch starts host processes", () => {
  it("starts every watch with a watch command in order, waits between them and records the pids", () =>
    withProject(
      async ({ watch, directory, runtime, started, messages }) => {
        const result = await watch({ detach: true });
        const be = await started("be");
        const fe = await started("fe");

        expect(result.exitCode).toBe(0);
        expect(result.processes.map(({ key }) => key)).toEqual(["be", "fe"]);
        expect(runtime().mode).toBe("watch");
        expect(runtime().watches.be?.pid).toBe(result.processes[0]?.pid);
        expect(runtime().watches.fe?.pid).toBe(result.processes[1]?.pid);
        expect(runtime().watches.fe?.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}:\d{2}:\d{2}$/);
        expect(isProcessAlive(be) && isProcessAlive(fe)).toBe(true);
        const [first, second] = orderLog(directory);
        expect([first?.who, second?.who]).toEqual(["be", "fe"]);
        expect((second?.at as number) - (first?.at as number)).toBeGreaterThanOrEqual(900);
        expect(messages).toContain(`[be] ${process.execPath} ../watch.js`);
      },
      BASE.replace("startDelaySeconds: 0", "startDelaySeconds: 1"),
    ));

  it("writes the start time and keeps createdAt", () =>
    withProject(
      async ({ watch, runtime, context, started }) => {
        context.now = () => new Date(2026, 10, 4, 12, 30, 0);

        await watch({ detach: true });
        await started("fe");

        expect(runtime().createdAt).toBe("2026-01-02_03:04:05");
        expect(runtime().watches.fe?.startedAt).toBe("2026-11-04_12:30:00");
      },
      undefined,
      { "variants.local.yaml": "runtime:\n  createdAt: 2026-01-02_03:04:05\n" },
    ));

  it("does not start a watch without a watch command", () =>
    withProject(
      async ({ watch, started, directory }) => {
        const result = await watch({ detach: true });
        await started("fe");

        expect(result.processes.map(({ key }) => key)).toEqual(["fe"]);
        expect(existsSync(join(directory, "be", "started-be.txt"))).toBe(false);
      },
      BASE.replace(/ {4}be: .*\n/, "    be: { kind: nestjs, dir: be }\n"),
    ));

  it("starts again when a recorded watch process has exited", () =>
    withProject(async ({ watch, started }) => {
      const first = await watch({ detach: true });
      const be = await started("be");
      await started("fe");
      process.kill(be, "SIGKILL");
      await untilDead(be);

      const second = await watch({ detach: true });

      expect(second.processes.find((process) => process.key === "be")?.pid).not.toBe(first.processes[0]?.pid);
      expect(isProcessAlive(second.processes.find((process) => process.key === "fe")?.pid as number)).toBe(true);
    }));

  it("leaves a running watch in place", () =>
    withProject(async ({ watch, started }) => {
      const first = await watch({ detach: true });
      const be = await started("be");
      await started("fe");

      const second = await watch({ detach: true });

      expect(second.processes.map(({ pid }) => pid)).toEqual(first.processes.map(({ pid }) => pid));
      expect(isProcessAlive(be)).toBe(true);
    }));

  it("prints a watch comment and the last 50 log lines when the watch is already running", () =>
    withProject(async ({ watch, started, messages, directory }) => {
      await watch({ detach: true });
      await started("be");
      await started("fe");
      const body = Array.from({ length: 60 }, (_, index) => `line ${index + 1}`);
      writeFileSync(join(directory, ".cache", "variant", "watch.log"), `${body.join("\n")}\n`);
      messages.length = 0;
      const previous = process.env.NO_COLOR;
      process.env.NO_COLOR = "1";
      try {
        await watch({ detach: true });
      } finally {
        if (previous === undefined) {
          delete process.env.NO_COLOR;
        } else {
          process.env.NO_COLOR = previous;
        }
      }

      expect(messages[0]).toBe("[watch] # already running: reattached, showing last 50 lines");
      expect(messages.slice(1, 51)).toEqual(body.slice(10));
    }));

  it("follows new log lines when a second watch stays attached", () =>
    withProject(async ({ watch, started, messages, directory }) => {
      await watch({ detach: true });
      const be = await started("be");
      await started("fe");
      const logPath = join(directory, ".cache", "variant", "watch.log");
      writeFileSync(logPath, "old\n");
      messages.length = 0;
      const abort = new AbortController();
      const done = watch({ signal: abort.signal });
      await until(() => messages.includes("old"));
      appendFileSync(logPath, "fresh line\n");

      await until(() => messages.includes("fresh line"), 1000);
      abort.abort();
      const result = await done;

      expect(result.exitCode).toBe(130);
      expect(isProcessAlive(be)).toBe(true);
    }));

  it("sends SIGINT and waits when a reattached terminal sends 3", () =>
    withProject(
      async ({ watch, started, directory }) => {
        await watch({ detach: true });
        const be = await started("be");
        await started("fe");
        const input = new PassThrough();
        const abort = new AbortController();
        const done = watch({ input, signal: abort.signal });
        input.write("3\n");
        const signals = join(directory, "signals.txt");
        await until(() => existsSync(signals) && readFileSync(signals, "utf8").includes("INT"), 1000);
        await sleep(300);

        expect(isProcessAlive(be)).toBe(true);
        expect(readFileSync(signals, "utf8")).not.toContain("TERM");
        abort.abort();
        const result = await done;
        expect(result.exitCode).toBe(130);
      },
      BASE.replace("WHO: be,", "WHO: be, SIGNAL_LOG: '${worktree}/signals.txt',"),
    ));

  it("sends SIGTERM and ends when a second Ctrl+C arrives a second after a reattached 3", () =>
    withProject(
      async ({ watch, started, directory }) => {
        await watch({ detach: true });
        const be = await started("be");
        await started("fe");
        const input = new PassThrough();
        const done = watch({ input });
        input.write("3\n");
        const signals = join(directory, "signals.txt");
        await until(() => existsSync(signals) && readFileSync(signals, "utf8").includes("INT"), 1000);
        process.emit("SIGINT");
        await sleep(200);
        expect(readFileSync(signals, "utf8")).not.toContain("TERM");
        expect(isProcessAlive(be)).toBe(true);
        await sleep(900);
        process.emit("SIGINT");
        const result = await Promise.race([done, sleep(1500).then(() => "hang" as const)]);

        expect(result).not.toBe("hang");
        if (result === "hang") {
          return;
        }
        expect(result.exitCode).toBe(0);
        expect(readFileSync(signals, "utf8")).toContain("TERM");
      },
      BASE.replace("WHO: be,", "WHO: be, SIGNAL_LOG: '${worktree}/signals.txt',"),
    ));

  it("stops the watches when a reattached terminal sends 3", () =>
    withProject(async ({ watch, started }) => {
      await watch({ detach: true });
      const be = await started("be");
      await started("fe");
      const input = new PassThrough();
      const done = watch({ input });
      input.write("3\n");
      const result = await Promise.race([done, sleep(1000).then(() => "hang" as const)]);

      expect(result).not.toBe("hang");
      expect((result as WatchResult).exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(false);
    }));

  it("returns the shell when a reattached terminal sends 2 and leaves the watches running", () =>
    withProject(async ({ watch, started }) => {
      await watch({ detach: true });
      const be = await started("be");
      await started("fe");
      const input = new PassThrough();
      const done = watch({ input });
      input.write("2\n");
      const result = await Promise.race([done, sleep(1000).then(() => "hang" as const)]);

      expect(result).not.toBe("hang");
      expect((result as WatchResult).exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(true);
    }));

  it("starts the watches again when a reattached terminal sends 1", () =>
    withProject(async ({ watch, started, directory, database }) => {
      await watch({ detach: true });
      const be = await started("be");
      await started("fe");
      const input = new PassThrough();
      const abort = new AbortController();
      const done = watch({ input, signal: abort.signal });
      input.write("1\n");
      const marker = join(directory, "be", "started-be.txt");
      await until(() => {
        const next = Number(readFileSync(marker, "utf8"));
        return next !== be && isProcessAlive(next);
      });
      const next = Number(readFileSync(marker, "utf8"));
      abort.abort();
      const result = await done;

      expect(result.exitCode).toBe(130);
      expect(next).not.toBe(be);
      expect(database).toEqual(["create demo"]);
    }));

  it("passes other stdin lines to the watches it started", () =>
    withProject(
      async ({ watch, started, directory }) => {
        const input = new PassThrough();
        const abort = new AbortController();
        const done = watch({ input, signal: abort.signal });
        await started("be");
        input.write("hello\n");
        const stdinLog = join(directory, "stdin.log");
        await until(() => existsSync(stdinLog) && readFileSync(stdinLog, "utf8").includes("hello\n"), 1000);
        abort.abort();
        await done;
      },
      BASE.replace("WHO: be,", "WHO: be, STDIN_LOG: '${worktree}/stdin.log',"),
    ));

  it("passes other stdin lines to the running watches after reattach", () =>
    withProject(
      async ({ watch, started, directory }) => {
        await watch({ detach: true });
        await started("be");
        const input = new PassThrough();
        const abort = new AbortController();
        const done = watch({ input, signal: abort.signal });
        input.write("hello\n");
        const stdinLog = join(directory, "stdin.log");
        await until(() => existsSync(stdinLog) && readFileSync(stdinLog, "utf8").includes("hello\n"), 1000);
        abort.abort();
        const result = await done;

        expect(result.exitCode).toBe(130);
      },
      BASE.replace("WHO: be,", "WHO: be, STDIN_LOG: '${worktree}/stdin.log',"),
    ));

  it("stops the containers of the variant and keeps the database target", () =>
    withProject(
      async ({ watch, engine, database }) => {
        engine.seed({ containers: ["v-be-demo"], networks: ["v-net-demo"] });

        await watch({ detach: true });

        expect(engine.state()).toEqual({ containers: [], networks: [] });
        expect(database).toEqual(["create demo"]);
      },
      BASE.replace(
        "kind: nestjs, dir: be,",
        "kind: nestjs, dir: be, container: { dockerfile: be/Dockerfile, internalPort: 3000 },",
      ),
    ));

  it("fails naming the directory when a process cannot be started and stops the ones already running", () =>
    withProject(
      async ({ watch, directory }) => {
        const failure = await watch({ detach: true }).catch((error: Error) => error);

        expect((failure as Error).message).toContain(join(directory, "gone"));
        await sleep(200);
        const marker = join(directory, "be", "started-be.txt");
        if (existsSync(marker)) {
          await untilDead(Number(readFileSync(marker, "utf8")));
        }
      },
      BASE.replace("    fe: { kind: vite, dir: fe,", "    fe: { kind: vite, dir: gone,"),
    ));

  it("keeps the variant-ui entry that the server recorded in the runtime state of main", () =>
    withProject(async ({ watch, localFile, runtime }) => {
      const ui = { port: 62100, pid: process.pid, url: "http://ui.vw.localhost:62100" };
      writeFileSync(localFile, stringifyYaml({ runtime: { watches: { "variant-ui": ui } } }));

      await watch({ detach: true }, "main");

      expect(runtime().watches["variant-ui"]).toEqual(ui);
      expect(Object.keys(runtime().watches).sort()).toEqual(["be", "fe", "variant-ui"]);
    }));

  it("never touches the database target of main", () =>
    withProject(async ({ watch, database }) => {
      await watch({ detach: true }, "main");

      expect(database).toEqual([]);
    }));
});

describe("watch supervision", () => {
  it("ends with 130 on abort, terminates the processes and removes the pids from the runtime state", () =>
    withProject(async ({ attach, started, runtime }) => {
      const { done, stop } = attach();
      const be = await started("be");
      const fe = await started("fe");
      await until(() => runtime().watches.fe?.pid !== undefined);

      stop();
      const result = await done;

      expect(result.exitCode).toBe(130);
      await untilDead(be);
      await untilDead(fe);
      expect(runtime().watches.be?.pid).toBeUndefined();
      expect(runtime().watches.fe?.pid).toBeUndefined();
    }));

  it("ends with 130 on SIGINT", () =>
    withProject(async ({ attach, started }) => {
      const { done } = attach();
      const be = await started("be");
      await started("fe");

      process.emit("SIGINT");
      const result = await done;

      expect(result.exitCode).toBe(130);
      await untilDead(be);
    }));

  it("ends the other watches with 1 when one dies", () =>
    withProject(
      async ({ attach, started }) => {
        const { done } = attach();
        const fe = await started("fe");

        const result = await done;

        expect(result.exitCode).toBe(1);
        await untilDead(fe);
      },
      BASE.replace("overrides: { WHO: be,", "overrides: { DIE_AFTER: '600', WHO: be,"),
    ));

  it("sends SIGINT and waits when the terminal sends 3", () =>
    withProject(
      async ({ watch, started, directory }) => {
        const input = new PassThrough();
        const abort = new AbortController();
        const done = watch({ input, signal: abort.signal });
        const be = await started("be");
        await started("fe");
        input.write("3\n");
        const signals = join(directory, "signals.txt");
        await until(() => existsSync(signals) && readFileSync(signals, "utf8").includes("INT"), 1000);
        await sleep(300);

        expect(isProcessAlive(be)).toBe(true);
        expect(readFileSync(signals, "utf8")).not.toContain("TERM");
        abort.abort();
        const result = await done;
        expect(result.exitCode).toBe(130);
      },
      BASE.replace("WHO: be,", "WHO: be, SIGNAL_LOG: '${worktree}/signals.txt',"),
    ));

  it("sends SIGTERM and ends when a second Ctrl+C arrives a second after 3", () =>
    withProject(
      async ({ watch, started, directory }) => {
        const input = new PassThrough();
        const done = watch({ input });
        const be = await started("be");
        await started("fe");
        input.write("3\n");
        const signals = join(directory, "signals.txt");
        await until(() => existsSync(signals) && readFileSync(signals, "utf8").includes("INT"), 1000);
        process.emit("SIGINT");
        await sleep(200);
        expect(readFileSync(signals, "utf8")).not.toContain("TERM");
        expect(isProcessAlive(be)).toBe(true);
        await sleep(900);
        process.emit("SIGINT");
        const result = await Promise.race([done, sleep(1500).then(() => "hang" as const)]);
        expect(result).not.toBe("hang");
        if (result === "hang") {
          return;
        }
        expect(result.exitCode).toBe(0);
        expect(readFileSync(signals, "utf8")).toContain("TERM");
      },
      BASE.replace("WHO: be,", "WHO: be, SIGNAL_LOG: '${worktree}/signals.txt',"),
    ));

  it("stops the watches and returns when the terminal sends 3", () =>
    withProject(async ({ watch, started }) => {
      const input = new PassThrough();
      const done = watch({ input });
      const be = await started("be");
      await started("fe");
      input.write("3\n");
      const result = await done;

      expect(result.exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(false);
    }));

  it("leaves the watches running and returns when the terminal sends 2", () =>
    withProject(async ({ watch, started }) => {
      const input = new PassThrough();
      const done = watch({ input });
      const be = await started("be");
      input.write("2\n");
      const result = await done;

      expect(result.exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(true);
    }));

  it("returns the shell when a terminal sends 2 and leaves the watch running", () =>
    withProject(async ({ directory }) => {
      const exitCode = await shellWatch(directory, (terminal) => {
        terminal.write("2\r");
        return Promise.resolve();
      });
      const marker = join(directory, "be", "started-be.txt");
      await until(() => existsSync(marker));
      const be = Number(readFileSync(marker, "utf8"));

      expect(exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(true);
    }));

  it("stops the first watch when the terminal sends Ctrl+C", () =>
    withProject(async ({ directory }) => {
      const marker = join(directory, "be", "started-be.txt");
      const exitCode = await shellWatch(directory, async (terminal) => {
        await until(() => existsSync(marker));
        terminal.write("\x03");
      });
      const be = Number(readFileSync(marker, "utf8"));

      expect(exitCode).toBe(130);
      expect(isProcessAlive(be)).toBe(false);
    }));

  it("returns the shell when a terminal sends 3 and stops the watch", () =>
    withProject(async ({ directory }) => {
      const exitCode = await shellWatch(directory, (terminal) => {
        terminal.write("3\r");
        return Promise.resolve();
      });
      const marker = join(directory, "be", "started-be.txt");
      await until(() => existsSync(marker));
      const be = Number(readFileSync(marker, "utf8"));

      expect(exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(false);
    }));

  it("accepts 3 after a restart", () =>
    withProject(async ({ directory }) => {
      const marker = join(directory, "be", "started-be.txt");
      const exitCode = await shellWatch(directory, async (terminal, output) => {
        await until(() => existsSync(marker));
        const first = Number(readFileSync(marker, "utf8"));
        const hints = () => output().split("Interactive").length - 1;
        const before = hints();
        terminal.write("1\r");
        await until(() => {
          if (!existsSync(marker)) return false;
          const next = Number(readFileSync(marker, "utf8"));
          return next !== first && isProcessAlive(next) && hints() > before;
        });
        terminal.write("3\r");
      });
      const be = Number(readFileSync(marker, "utf8"));

      expect(exitCode).toBe(0);
      expect(isProcessAlive(be)).toBe(false);
    }));

  it("replaces the watch processes when the terminal sends 1", () =>
    withProject(async ({ watch, started, directory }) => {
      const input = new PassThrough();
      const abort = new AbortController();
      const done = watch({ input, signal: abort.signal });
      const be = await started("be");
      input.write("1\n");
      const marker = join(directory, "be", "started-be.txt");
      await until(() => {
        const next = Number(readFileSync(marker, "utf8"));
        return next !== be && isProcessAlive(next);
      });

      expect(isProcessAlive(be)).toBe(false);
      abort.abort();
      expect((await done).exitCode).toBe(130);
    }));

  it("drops the database target and ends with 1 when the worktree disappears", () =>
    withProject(
      async ({ attach, started, directory, database }) => {
        const { done } = attach();
        const fe = await started("fe");
        await started("be");

        rmSync(directory, { recursive: true, force: true });
        const result = await done;

        expect(result.exitCode).toBe(1);
        expect(database).toContain("destroy demo");
        await untilDead(fe);
        expect(existsSync(directory)).toBe(false);
      },
      BASE.replace("checkoutPollSeconds: 0", "checkoutPollSeconds: 1"),
    ));

  it("announces what it does with watch-cleanup events when the worktree disappears", () =>
    withProject(
      async ({ attach, started, directory }) => {
        const events: LogEvent[] = [];
        setLogSink((event) => events.push(event));
        try {
          const { done } = attach();
          await started("fe");
          await started("be");

          rmSync(directory, { recursive: true, force: true });
          await done;

          const cleanup = events.filter((event) => event.step === "watch-cleanup");
          const messages = cleanup.map((event) => event.message);
          expect(cleanup.every((event) => event.slug === "demo")).toBe(true);
          expect(messages[0]).toContain(directory);
          // The pid the supervision holds can be that of a wrapper of the process that records its own pid.
          const stopping = (key: string): number =>
            messages.findIndex((message) => /^stopping watch (\w+) pid \d+$/.exec(message)?.[1] === key);
          expect(stopping("fe")).toBeGreaterThan(0);
          expect(stopping("be")).toBeGreaterThan(0);
          expect(messages).toContain("dropping database target v_demo");
          expect(messages.indexOf("dropping database target v_demo")).toBeGreaterThan(stopping("fe"));
        } finally {
          setLogSink(undefined);
        }
      },
      BASE.replace("checkoutPollSeconds: 0", "checkoutPollSeconds: 1"),
    ));

  it("counts a recreated worktree directory as gone", () =>
    withProject(
      async ({ attach, started, directory, database }) => {
        const { done } = attach();
        await started("fe");
        await started("be");

        rmSync(directory, { recursive: true, force: true });
        mkdirSync(join(directory, "recreated"), { recursive: true });
        const result = await done;

        expect(result.exitCode).toBe(1);
        expect(database).toContain("destroy demo");
      },
      BASE.replace("checkoutPollSeconds: 0", "checkoutPollSeconds: 1"),
    ));

  it("stops a detached watch and leaves the path missing when the worktree disappears", () =>
    withProject(
      async ({ watch, started, directory }) => {
        await watch({ detach: true });
        const fe = await started("fe");
        const be = await started("be");

        rmSync(directory, { recursive: true, force: true });
        await untilDead(fe);
        await untilDead(be);
        await sleep(1500);

        expect(existsSync(directory)).toBe(false);
      },
      BASE.replace("checkoutPollSeconds: 0", "checkoutPollSeconds: 1"),
    ));

  it("does not check the worktree when checkoutPollSeconds is 0", () =>
    withProject(async ({ attach, started, directory, database }) => {
      const { done, stop } = attach();
      await started("fe");
      await started("be");
      let ended = false;
      void done.then(() => {
        ended = true;
      });

      rmSync(directory, { recursive: true, force: true });
      await sleep(1500);

      expect(ended).toBe(false);
      expect(database).not.toContain("destroy demo");
      stop();
      expect((await done).exitCode).toBe(130);
    }));

  it("returns a detached watch with its processes still running", () =>
    withProject(async ({ watch, started }) => {
      const result = await watch({ detach: true });
      const be = await started("be");

      expect(result.exitCode).toBe(0);
      await sleep(300);
      expect(isProcessAlive(be)).toBe(true);
    }));
});

describe("watch readiness and opening", () => {
  const withHealth = (
    healthyAfterMs: number,
    run: (project: Project, health: { port: number; healthyAt: () => number }) => Promise<void>,
    yaml: string = BASE,
    env: NodeJS.ProcessEnv = {},
  ): Promise<void> =>
    healthServer(healthyAfterMs).then((health) =>
      withProject(
        (project) => run(project, health),
        yaml.replace("kind: nestjs, dir: be,", "kind: nestjs, dir: be, ready: /health,"),
        {
          "variants.local.yaml": `runtime:\n  watches:\n    be: { port: ${health.port} }\n    fe: { port: 62060 }\n`,
        },
        env,
      ),
    );

  it("logs the joined ready URL on the first probe", () =>
    healthServer(0).then((health) =>
      withProject(
        async ({ attach, directory, messages }) => {
          const { done, stop } = attach();
          const url = `http://demo.vw.localhost:${health.port}/health`;
          const tried = `[watch] be URL try ${url}`;
          const ok = `[watch] be URL 200 ${url}`;
          const log = join(directory, ".cache", "variant", "watch.log");
          await until(
            () => messages.includes(ok) && existsSync(log) && readFileSync(log, "utf8").includes(ok),
            3000,
          ).catch(() => {});
          expect(messages).toContain(tried);
          expect(messages.filter((line) => line === tried || line === ok)).toEqual([tried, ok]);
          expect(readFileSync(log, "utf8")).toContain(`${tried}\n`);
          expect(readFileSync(log, "utf8")).toContain(`${ok}\n`);
          stop();
          await done;
        },
        BASE.replace(
          "kind: nestjs, dir: be,",
          "kind: nestjs, dir: be, ready: /health, url: 'http://demo.vw.localhost:${port}',",
        ),
        { "variants.local.yaml": `runtime:\n  watches:\n    be: { port: ${health.port} }\n    fe: { port: 62060 }\n` },
      ),
    ));

  it("opens the URLs after the watch with ready answers", () =>
    withHealth(1500, async ({ attach, opened, messages }, health) => {
      const { done, stop } = attach();

      await sleep(700);
      expect(opened).toEqual([]);
      await until(() => opened.length > 0);

      expect(opened).toEqual(["http://demo.vw.localhost:62060"]);
      expect(Date.now()).toBeGreaterThanOrEqual(health.healthyAt());
      expect(messages).not.toContain("fe: http://demo.vw.localhost:62060");
      stop();
      await done;
    }));

  it("opens right away when no watch sets ready", () =>
    withProject(async ({ attach, opened, messages }) => {
      const { done, stop } = attach();

      await until(() => opened.length > 0, 1500);

      expect(opened).toEqual([expect.stringMatching(/^http:\/\/demo\.vw\.localhost:\d+$/)]);
      expect(messages).not.toContain(expect.stringContaining("URL try"));
      stop();
      await done;
    }));

  it("does not treat status 204 as ready", () =>
    healthServer(0, 204).then((health) =>
      withProject(
        async ({ attach, opened, messages, started }) => {
          const { done, stop } = attach();
          const be = await started("be");
          await until(() => messages.some((line) => line.startsWith("Warning")), 4000);
          expect(messages.some((line) => line.includes("URL 200"))).toBe(false);
          expect(opened).toEqual([]);
          expect(isProcessAlive(be)).toBe(true);
          stop();
          await done;
        },
        BASE.replace("readyTimeoutSeconds: 3", "readyTimeoutSeconds: 1").replace(
          "kind: nestjs, dir: be,",
          "kind: nestjs, dir: be, ready: /health,",
        ),
        { "variants.local.yaml": `runtime:\n  watches:\n    be: { port: ${health.port} }\n` },
      ),
    ));

  it("ends a repeat watch with the URL 200 line and the key commands", () =>
    withHealth(0, async ({ watch, started, messages, directory }, health) => {
      await watch({ detach: true });
      await started("be");
      await started("fe");
      writeFileSync(join(directory, ".cache", "variant", "watch.log"), "only line\n");
      messages.length = 0;
      const previous = process.env.NO_COLOR;
      process.env.NO_COLOR = "1";
      try {
        await watch({ detach: true });
      } finally {
        if (previous === undefined) {
          delete process.env.NO_COLOR;
        } else {
          process.env.NO_COLOR = previous;
        }
      }

      expect(messages.at(-2)).toBe(`[watch] be URL 200 http://127.0.0.1:${health.port}/health`);
      expect(messages.at(-1)).toBe("[watch] Interactive:   1 restart   2 detach   3 quit   (press number + ⏎)");
    }));

  it("logs the loopback URL when a ready watch has no URL template", () =>
    withHealth(0, async ({ attach, messages }, health) => {
      const { done, stop } = attach();
      const line = `[watch] be URL try http://127.0.0.1:${health.port}/health`;
      await until(() => messages.includes(line), 2000);
      expect(messages).toContain(line);
      stop();
      await done;
    }));

  it("logs the 200 line and opens nothing when opening is disabled", () =>
    withHealth(
      0,
      async ({ attach, opened, messages }, health) => {
        const { done, stop } = attach();
        const line = `[watch] be URL 200 http://127.0.0.1:${health.port}/health`;
        await until(() => messages.includes(line), 2000);
        expect(opened).toEqual([]);
        stop();
        await done;
      },
      BASE.replace("variant:\n", "variant:\n  open: false\n"),
    ));

  it("logs the 200 line and opens nothing when VARIANT_OPEN is 0", () =>
    withHealth(
      0,
      async ({ attach, opened, messages }, health) => {
        const { done, stop } = attach();
        const line = `[watch] be URL 200 http://127.0.0.1:${health.port}/health`;
        await until(() => messages.includes(line), 2000);
        expect(opened).toEqual([]);
        stop();
        await done;
      },
      BASE,
      { VARIANT_OPEN: "0" },
    ));

  it("does not repeat a ready line on a later poll", () =>
    withHealth(
      0,
      async ({ attach, messages }, health) => {
        const { done, stop } = attach();
        const tried = `[watch] be URL try http://127.0.0.1:${health.port}/health`;
        const ok = `[watch] be URL 200 http://127.0.0.1:${health.port}/health`;
        await until(() => messages.includes(ok), 2000);
        await sleep(1200);
        expect(messages.filter((line) => line === tried)).toHaveLength(1);
        expect(messages.filter((line) => line === ok)).toHaveLength(1);
        stop();
        await done;
      },
      BASE.replace(
        `    fe: ${watcher("fe", ", url: 'http://${slug}.vw.localhost:${port}'")}`,
        `    fe: ${watcher("fe", ", ready: /missing, url: 'http://${slug}.vw.localhost:${port}'")}`,
      ),
    ));

  it("does not append ready lines to a watch log for up", () =>
    withHealth(0, async ({ context, directory, messages }, health) => {
      await upVariant(context, "demo", {
        log: (line) => messages.push(line),
        opener: () => {},
      });
      expect(messages).toContain(`[watch] be URL try http://127.0.0.1:${health.port}/health`);
      expect(existsSync(join(directory, ".cache", "variant", "watch.log"))).toBe(false);
    }));

  it("does not probe or open URLs for a detached watch", () =>
    withHealth(0, async ({ watch, opened, messages }) => {
      await watch({ detach: true });
      await sleep(400);
      expect(messages.some((line) => line.includes("URL try"))).toBe(false);
      expect(opened).toEqual([]);
    }));

  it("warns after readyTimeoutSeconds, opens nothing and keeps the watches running", () =>
    withHealth(
      60_000,
      async ({ attach, opened, messages, started }) => {
        const { done, stop } = attach();
        const be = await started("be");

        await until(() => messages.some((line) => line.startsWith("Warning")), 4000);

        expect(opened).toEqual([]);
        expect(isProcessAlive(be)).toBe(true);
        stop();
        await done;
      },
      BASE.replace("readyTimeoutSeconds: 3", "readyTimeoutSeconds: 1"),
    ));

  it("does not print or open the URL when variant.open is false", () =>
    withProject(
      async ({ attach, opened, messages, started }) => {
        const { done, stop } = attach();

        await started("fe");

        expect(messages.some((line) => line.startsWith("fe: "))).toBe(false);
        expect(opened).toEqual([]);
        stop();
        await done;
      },
      BASE.replace("variant:\n", "variant:\n  open: false\n"),
    ));

  it("does not open URLs when VARIANT_OPEN is 0", () =>
    withProject(
      async ({ attach, opened, messages, started }) => {
        const { done, stop } = attach();

        await started("fe");

        expect(messages.some((line) => line.startsWith("fe: "))).toBe(false);
        expect(opened).toEqual([]);
        stop();
        await done;
      },
      BASE,
      {},
      { VARIANT_OPEN: "0" },
    ));

  it("reports an opener that fails without failing the command", () =>
    withProject(async ({ attach, messages }) => {
      const { done, stop } = attach({
        opener: () => {
          throw new Error("no browser");
        },
      });

      await until(() => messages.some((line) => line.startsWith("Could not open")));

      stop();
      expect((await done).exitCode).toBe(130);
    }));
});

/** Bytes written through a stream, including lines the watch relay prefixes onto the console. */
const captureWrite = (stream: NodeJS.WriteStream): { text: () => string; stop: () => void } => {
  const chunks: string[] = [];
  const original = stream.write;
  stream.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
    chunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return original.call(stream, chunk, ...(args as []));
  }) as typeof stream.write;
  return {
    text: () => chunks.join(""),
    stop: () => {
      stream.write = original;
    },
  };
};

describe("watch output log", () => {
  const logIn = (directory: string): string => join(directory, ".cache", "variant", "watch.log");
  const withLine = (
    who: string,
    name: "STDOUT_LINE" | "STDERR_LINE" | "PARTIAL_STDOUT" | "WAIT_FILE",
    value: string,
  ): string =>
    BASE.replace(
      `    ${who}: ${watcher(who, who === "fe" ? ", url: 'http://${slug}.vw.localhost:${port}'" : "")}`,
      `    ${who}: ${watcher(who, who === "fe" ? ", url: 'http://${slug}.vw.localhost:${port}'" : "").replace("ORDER_LOG:", `${name}: '${value}', ORDER_LOG:`)}`,
    );

  it("prefixes attached stdout and appends it to the log while the process runs", () =>
    withProject(
      async ({ attach, directory, started }) => {
        const stdout = captureWrite(process.stdout);
        const { done, stop } = attach();
        try {
          await started("fe");
          const log = logIn(directory);
          await until(
            () =>
              stdout.text().includes("[fe] ready") &&
              existsSync(log) &&
              readFileSync(log, "utf8").includes("[fe] ready"),
            1500,
          ).catch(() => {});
          expect(stdout.text()).toContain("[fe] ready\n");
          expect(existsSync(log) ? readFileSync(log, "utf8") : "").toContain("[fe] ready\n");
          expect(isProcessAlive(await started("fe"))).toBe(true);
        } finally {
          stdout.stop();
          stop();
          await done;
        }
      },
      withLine("fe", "STDOUT_LINE", "ready"),
    ));

  it("prefixes attached stderr onto stderr and the log, not stdout", () =>
    withProject(
      async ({ attach, directory, started }) => {
        const stdout = captureWrite(process.stdout);
        const stderr = captureWrite(process.stderr);
        const { done, stop } = attach();
        try {
          await started("fe");
          const log = logIn(directory);
          await until(
            () =>
              stderr.text().includes("[fe] oops") && existsSync(log) && readFileSync(log, "utf8").includes("[fe] oops"),
            1500,
          ).catch(() => {});
          expect(stderr.text()).toContain("[fe] oops\n");
          expect(stdout.text()).not.toContain("oops");
          expect(readFileSync(log, "utf8")).toContain("[fe] oops\n");
        } finally {
          stdout.stop();
          stderr.stop();
          stop();
          await done;
        }
      },
      withLine("fe", "STDERR_LINE", "oops"),
    ));

  it("prefixes a trailing partial stdout line when the stream ends", () =>
    withProject(
      async ({ attach, directory }) => {
        const stdout = captureWrite(process.stdout);
        const { done, stop } = attach();
        try {
          const log = logIn(directory);
          await until(
            () =>
              stdout.text().includes("[fe] partial") &&
              existsSync(log) &&
              readFileSync(log, "utf8").includes("[fe] partial"),
            1500,
          ).catch(() => {});
          expect(stdout.text()).toContain("[fe] partial\n");
          expect(stdout.text()).not.toContain("[fe] partial\r");
          expect(readFileSync(log, "utf8")).toContain("[fe] partial\n");
        } finally {
          stdout.stop();
          stop();
          await done;
        }
      },
      withLine("fe", "PARTIAL_STDOUT", "partial"),
    ));

  it("truncates the log on the next run, records its absolute path, and writes each command first", () =>
    withProject(
      async ({ attach, directory, runtime, started }) => {
        const log = logIn(directory);
        mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
        writeFileSync(log, "old run\n");
        const first = attach();
        await started("fe");
        await until(() => readFileSync(log, "utf8").includes(`[fe] ${process.execPath} ../watch.js`), 1500);
        first.stop();
        await first.done;
        expect(readFileSync(log, "utf8")).not.toContain("old run");

        writeFileSync(log, "old run\n");
        for (const who of ["be", "fe"]) {
          rmSync(join(directory, who, `started-${who}.txt`), { force: true });
        }
        const second = attach();
        try {
          await started("be");
          await started("fe");
          await until(() => {
            const text = readFileSync(log, "utf8");
            return text.includes("[be] out be") && text.includes("[fe] out fe") && !text.includes("old run");
          }, 1500).catch(() => {});
          const text = readFileSync(log, "utf8");
          const beBanner = `[be] ${process.execPath} ../watch.js`;
          const feBanner = `[fe] ${process.execPath} ../watch.js`;
          expect(text).not.toContain("old run");
          expect(text.indexOf(beBanner)).toBeGreaterThanOrEqual(0);
          expect(text.indexOf(beBanner)).toBeLessThan(text.indexOf("[be] out be"));
          expect(text.indexOf(feBanner)).toBeLessThan(text.indexOf("[fe] out fe"));
          expect(runtime().log).toBe(log);
        } finally {
          second.stop();
          await second.done;
        }
      },
      BASE.replace(`    be: ${watcher("be")}`, `    be: ${printingWatcher("be")}`).replace(
        `    fe: ${watcher("fe", ", url: 'http://${slug}.vw.localhost:${port}'")}`,
        `    fe: ${printingWatcher("fe")}`,
      ),
    ));

  it("drops the recorded log on down and keeps the file", () =>
    withProject(async ({ attach, directory, context, started, runtime }) => {
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => runtime().log === log && existsSync(log), 1500);
        await downVariant(context, "demo");
        expect(runtime().log).toBeUndefined();
        expect(readFileSync(log, "utf8").length).toBeGreaterThan(0);
      } finally {
        stop();
        await done;
      }
    }));

  it("prefixes detached stdout into the log and leaves it off the caller's stdout", () =>
    withProject(
      async ({ watch, directory, runtime }) => {
        const stdout = captureWrite(process.stdout);
        try {
          const result = await watch({ detach: true });
          const log = logIn(directory);
          await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] ready"), 1500).catch(() => {});
          expect(existsSync(log) ? readFileSync(log, "utf8") : "").toContain("[fe] ready\n");
          expect(stdout.text()).not.toContain("[fe] ready");
          expect(runtime().log).toBe(log);
          expect(isProcessAlive(result.processes.find((process) => process.key === "fe")?.pid as number)).toBe(true);
        } finally {
          stdout.stop();
        }
      },
      withLine("fe", "STDOUT_LINE", "ready"),
    ));

  it("appends detached output that arrives after the call returns", () =>
    withProject(
      async ({ watch, directory }) => {
        const stdout = captureWrite(process.stdout);
        try {
          await watch({ detach: true });
          const log = logIn(directory);
          await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] "), 1500);
          expect(readFileSync(log, "utf8")).not.toContain("[fe] ready");
          writeFileSync(join(directory, "go.txt"), "go\n");
          await until(() => readFileSync(log, "utf8").includes("[fe] ready"), 1500);
          expect(stdout.text()).not.toContain("[fe] ready");
        } finally {
          stdout.stop();
        }
      },
      withLine("fe", "WAIT_FILE", "../go.txt"),
    ));

  it("spawns the on-disk relay module for a detached watch", () =>
    withProject(async ({ watch, started }) => {
      await watch({ detach: true });
      const commandOf = (pid: number): string =>
        execFileSync("ps", ["-ww", "-o", "command=", "-p", String(pid)], { encoding: "utf8" }).trim();
      const parentOf = (pid: number): number =>
        Number(execFileSync("ps", ["-o", "ppid=", "-p", String(pid)], { encoding: "utf8" }).trim());
      let current = await started("fe");
      let command = "";
      for (let hop = 0; hop < 5 && !command.includes("watch-relay.ts"); hop += 1) {
        current = parentOf(current);
        command = commandOf(current);
      }
      expect(command).toContain("watch-relay.ts");
    }));

  it("selects --internal-watch-relay when the program is a compiled executable", () => {
    expect(relaySpawnArgs("/usr/bin/variant", "/$bunfs/root/cli", "/no/such/watch-relay.ts")).toEqual([
      "/usr/bin/variant",
      "--internal-watch-relay",
    ]);
    expect(relaySpawnArgs(process.execPath, process.argv[1], relayModulePath())).toEqual([
      process.execPath,
      relayModulePath(),
    ]);
  });

  it("writes no watch log for up", () =>
    withProject(async ({ directory, context, runtime }) => {
      await upVariant(context, "demo", { log: () => {}, opener: () => {} });
      expect(existsSync(logIn(directory))).toBe(false);
      expect(runtime().log).toBeUndefined();
    }));
});

describe("detached watch log", () => {
  const PRINTING = BASE.replace(`    be: ${watcher("be")}`, `    be: ${printingWatcher("be")}`).replace(
    `    fe: ${watcher("fe", ", url: 'http://${slug}.vw.localhost:${port}'")}`,
    `    fe: ${printingWatcher("fe")}`,
  );
  const logIn = (directory: string): string => join(directory, ".cache", "variant", "watch.log");
  const untilLogHas = (directory: string, ...needles: string[]): Promise<void> =>
    until(
      () =>
        existsSync(logIn(directory)) &&
        needles.every((needle) => readFileSync(logIn(directory), "utf8").includes(needle)),
    );

  it("writes the output of every process to one file while they run and records its path", () =>
    withProject(async ({ watch, directory, runtime }) => {
      const result = await watch({ detach: true });

      await untilLogHas(directory, "out be", "err be", "out fe", "err fe");
      const log = readFileSync(logIn(directory), "utf8");
      for (const { key, command } of result.processes) {
        expect(log).toContain(`[${key}] ${command}`);
      }
      expect(runtime().log).toBe(logIn(directory));
      expect(isProcessAlive(result.processes[0]?.pid as number)).toBe(true);
    }, PRINTING));

  it("starts the file over when the watch runs again", () =>
    withProject(async ({ watch, directory }) => {
      mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
      writeFileSync(logIn(directory), "old run\n");
      await watch({ detach: true });
      await untilLogHas(directory, "out be");

      expect(readFileSync(logIn(directory), "utf8")).not.toContain("old run");
    }, PRINTING));

  it("leaves no log file or runtime log behind when a process cannot start", () =>
    withProject(
      async ({ watch, directory, localFile }) => {
        const failure = await watch({ detach: true }).catch((error: Error) => error);

        expect(failure).toBeInstanceOf(Error);
        expect((failure as Error).message).toContain("Could not start be");
        expect(existsSync(logIn(directory))).toBe(false);
        expect(existsSync(localFile)).toBe(false);
      },
      PRINTING.replace("dir: be", "dir: gone"),
    ));
});

/** Command lines of `root` and every descendant. */
const processCommands = (root: number): string[] => {
  const table = execFileSync("ps", ["-A", "-o", "pid=,ppid=,command="], { encoding: "utf8" });
  const children = new Map<number, number[]>();
  const command = new Map<number, string>();
  for (const line of table.split("\n")) {
    const match = /^(\d+)\s+(\d+)\s+(.*)$/.exec(line.trim());
    if (match?.[1] === undefined || match[2] === undefined || match[3] === undefined) {
      continue;
    }
    const pid = Number(match[1]);
    const parent = Number(match[2]);
    command.set(pid, match[3]);
    children.set(parent, [...(children.get(parent) ?? []), pid]);
  }
  const found: string[] = [];
  const queue = [root];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const text = command.get(next);
    if (text !== undefined) {
      found.push(text);
    }
    for (const child of children.get(next) ?? []) {
      queue.push(child);
    }
  }
  return found;
};

/** Whether `command` is the program `name`, not merely an argument that contains that word. */
const isProgram = (command: string, name: string): boolean => {
  const token = command.trim().split(/\s+/)[0] ?? "";
  return token === name || token.endsWith(`/${name}`);
};

describe("watch output terminal", () => {
  const logIn = (directory: string): string => join(directory, ".cache", "variant", "watch.log");
  const green = "\u001b[32mgreen\u001b[0m";
  const reset = "\u001b[0m";
  const modeLine = (args = ""): string =>
    `${args === "" ? "[watch] mode=tty" : `[watch] ${args} mode=tty`} # set to 'no-tty' likely suppresses ansi escape sequences\n`;
  const feLine = watcher("fe", ", url: 'http://${slug}.vw.localhost:${port}'");
  const probe = (mode?: "tty" | "no-tty"): string => {
    const body = feLine.replace("ORDER_LOG:", "TTY_PROBE: '1', ORDER_LOG:");
    const withMode = mode === undefined ? body : body.replace(/\}$/, `, output: { mode: ${mode} }}`);
    return BASE.replace(`    fe: ${feLine}`, `    fe: ${withMode}`);
  };

  it("writes terminal color to stdout and the log, including stderr, without the allocator echo", () =>
    withProject(async ({ attach, directory, started }) => {
      const stdout = captureWrite(process.stdout);
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] held"), 2000).catch(() => {});
        const logged = existsSync(log) ? readFileSync(log, "utf8") : "";
        expect(logged.startsWith(modeLine())).toBe(true);
        expect(logged).not.toContain("stdin-end");
        expect(stdout.text()).toContain("[fe] tty\n");
        expect(stdout.text()).toContain(`[fe] ${green}${reset}\n`);
        expect(stdout.text()).toContain("[fe] oops\n");
        expect(stdout.text()).toContain("[fe] cols 10000\n");
        expect(stdout.text()).not.toContain("^D\b\b");
        expect(logged).toContain("[fe] tty\n");
        expect(logged).toContain(`[fe] ${green}${reset}\n`);
        expect(logged).toContain("[fe] oops\n");
        expect(logged).not.toContain("^D\b\b");
      } finally {
        stdout.stop();
        stop();
        await done;
      }
    }, probe("tty")));

  it("keeps pipes when the mode is no-tty", () =>
    withProject(async ({ attach, directory, started }) => {
      const stdout = captureWrite(process.stdout);
      const stderr = captureWrite(process.stderr);
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] pipe"), 2000).catch(() => {});
        expect(stdout.text()).toContain("[fe] pipe\n");
        expect(stdout.text()).toContain("[fe] plain\n");
        expect(stdout.text()).not.toContain("\u001b[32m");
        expect(stdout.text()).not.toContain("oops");
        expect(stderr.text()).toContain("[fe] oops\n");
        expect(readFileSync(log, "utf8")).not.toContain("mode=tty");
      } finally {
        stdout.stop();
        stderr.stop();
        stop();
        await done;
      }
    }, probe("no-tty")));

  it("keeps pipes when the mode and the caller default are both omitted", () =>
    withProject(async ({ attach, started }) => {
      const stdout = captureWrite(process.stdout);
      const { done, stop } = attach();
      try {
        await started("fe");
        await until(() => stdout.text().includes("[fe] pipe"), 2000).catch(() => {});
        expect(stdout.text()).toContain("[fe] pipe\n");
      } finally {
        stdout.stop();
        stop();
        await done;
      }
    }, probe()));

  it("uses a caller default of tty when the watch sets no mode", () =>
    withProject(async ({ attach, directory, started }) => {
      const { done, stop } = attach({ outputMode: "tty" });
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] tty"), 2000).catch(() => {});
        const logged = readFileSync(log, "utf8");
        expect(logged.startsWith(modeLine())).toBe(true);
        expect(logged).toContain("[fe] tty\n");
      } finally {
        stop();
        await done;
      }
    }, probe()));

  it("keeps an explicit no-tty when the caller asks for a terminal", () =>
    withProject(async ({ attach, started }) => {
      const stdout = captureWrite(process.stdout);
      const { done, stop } = attach({ outputMode: "tty" });
      try {
        await started("fe");
        await until(() => stdout.text().includes("[fe] pipe"), 2000).catch(() => {});
        expect(stdout.text()).toContain("[fe] pipe\n");
      } finally {
        stdout.stop();
        stop();
        await done;
      }
    }, probe("no-tty")));

  it("replaces a dumb TERM with a color terminal", () =>
    withProject(async ({ attach, directory, started }) => {
      const previous = process.env.TERM;
      process.env.TERM = "dumb";
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] term "), 2000).catch(() => {});
        expect(readFileSync(log, "utf8")).toContain("[fe] term xterm-256color\n");
      } finally {
        if (previous === undefined) delete process.env.TERM;
        else process.env.TERM = previous;
        stop();
        await done;
      }
    }, probe("tty")));

  it("leaves a set TERM alone", () =>
    withProject(async ({ attach, directory, started }) => {
      const previous = process.env.TERM;
      process.env.TERM = "vt100";
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] term "), 2000).catch(() => {});
        expect(readFileSync(log, "utf8")).toContain("[fe] term vt100\n");
      } finally {
        if (previous === undefined) delete process.env.TERM;
        else process.env.TERM = previous;
        stop();
        await done;
      }
    }, probe("tty")));

  it("calls onWorktree once and does not hand it to the detached relay", () =>
    withProject(async ({ watch, directory }) => {
      const seen: string[] = [];
      await watch({ detach: true, onWorktree: ({ slug }) => void seen.push(slug) });
      const log = logIn(directory);
      await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[watch] "), 2000).catch(() => {});

      expect(seen).toHaveLength(1);
      expect(readFileSync(log, "utf8").startsWith(modeLine("--detach"))).toBe(true);
    }, probe("tty")));

  it("keeps detached terminal color in the log and off the caller's stdout", () =>
    withProject(async ({ watch, directory }) => {
      const stdout = captureWrite(process.stdout);
      try {
        await watch({ detach: true });
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes(green), 2000).catch(() => {});
        const logged = readFileSync(log, "utf8");
        expect(logged.startsWith(modeLine("--detach"))).toBe(true);
        expect(logged).toContain(`[fe] ${green}${reset}\n`);
        expect(stdout.text()).not.toContain(green);
        expect(stdout.text()).not.toContain("[fe] tty");
      } finally {
        stdout.stop();
      }
    }, probe("tty")));

  it("removes clear-screen sequences from attached terminal output and the log", () =>
    withProject(async ({ attach, directory, started }) => {
      const stdout = captureWrite(process.stdout);
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] held"), 2000).catch(() => {});
        const logged = readFileSync(log, "utf8");
        expect(stdout.text()).toContain("[fe] cleared\n");
        expect(logged).toContain("[fe] cleared\n");
        for (const text of [stdout.text(), logged]) {
          expect(text).not.toContain("\u001b[2J");
          expect(text).not.toContain("\u001b[3J");
          expect(text).not.toContain("\u001b[H");
        }
      } finally {
        stdout.stop();
        stop();
        await done;
      }
    }, probe("tty")));

  it("removes clear-screen sequences from a pipe watch", () =>
    withProject(async ({ attach, directory, started }) => {
      const stdout = captureWrite(process.stdout);
      const { done, stop } = attach();
      try {
        await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] cleared"), 2000).catch(() => {});
        expect(stdout.text()).toContain("[fe] cleared\n");
        expect(readFileSync(log, "utf8")).toContain("[fe] cleared\n");
        expect(readFileSync(log, "utf8")).not.toContain("\u001b[2J");
      } finally {
        stdout.stop();
        stop();
        await done;
      }
    }, probe("no-tty")));

  it("removes clear-screen sequences from a detached terminal watch log", () =>
    withProject(async ({ watch, directory }) => {
      await watch({ detach: true });
      const log = logIn(directory);
      await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] cleared"), 2000).catch(() => {});
      const logged = readFileSync(log, "utf8");
      expect(logged).toContain("[fe] cleared\n");
      expect(logged).not.toContain("\u001b[2J");
      expect(logged).not.toContain("\u001b[H");
    }, probe("tty")));

  it("allocates the terminal in process when the host is Bun", () =>
    withProject(async ({ attach, directory, started, runtime }) => {
      const stdout = captureWrite(process.stdout);
      const { done, stop } = attach();
      try {
        const watchPid = await started("fe");
        const log = logIn(directory);
        await until(() => existsSync(log) && readFileSync(log, "utf8").includes("[fe] held"), 2000).catch(() => {});
        const logged = existsSync(log) ? readFileSync(log, "utf8") : "";
        const commands = processCommands(runtime().watches.fe?.pid as number);
        expect(logged).toContain("[fe] tty\n");
        expect(logged).toContain(`[fe] ${green}${reset}\n`);
        expect(stdout.text()).toContain("[fe] tty\n");
        expect(commands.some((command) => isProgram(command, "script"))).toBe(false);
        expect(commands.some((command) => isProgram(command, "mise"))).toBe(false);
        expect(isProcessAlive(watchPid)).toBe(true);
      } finally {
        stdout.stop();
        stop();
        await done;
      }
    }, probe("tty")));

  it("stops a terminal watch on down", () =>
    withProject(async ({ watch, context, started }) => {
      await watch({ detach: true });
      const watchPid = await started("fe");
      await downVariant(context, "demo");
      await untilDead(watchPid);
      expect(isProcessAlive(watchPid)).toBe(false);
    }, probe("tty")));
});
