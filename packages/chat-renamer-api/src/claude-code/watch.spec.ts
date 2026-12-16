import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { readClaudeSessions } from "./registry";
import { makeConfigHome, readFixture, writeRegistry, writeTranscript } from "./test-helpers";
import {
  type ClaudeWatch,
  type ClaudeWatchEvent,
  type PathWatcher,
  type Scheduler,
  watchClaudeSessions,
} from "./watch";

const id = (n: number) => `1111111${n}-2222-4333-8444-555555555555`;

const record = (n: number, extra: Record<string, unknown> = {}) => ({
  sessionId: id(n),
  cwd: "/work/app",
  entrypoint: "claude-vscode",
  status: "idle",
  ...extra,
});

const prompt = (text: string) =>
  JSON.stringify({ type: "user", message: { role: "user", content: text }, timestamp: "2026-12-14T10:00:00Z" });

/** A scheduler the test drives: `fire` runs the timers that wait for a debounce, `poll` runs the interval. */
const fakeScheduler = () => {
  const afters = new Set<() => void>();
  const everys = new Set<() => void>();
  const scheduler: Scheduler = {
    after: (_ms, fn) => {
      afters.add(fn);
      return () => afters.delete(fn);
    },
    every: (_ms, fn) => {
      everys.add(fn);
      return () => everys.delete(fn);
    },
  };
  return {
    scheduler,
    pending: () => afters.size + everys.size,
    fire: () => {
      for (const fn of [...afters]) {
        afters.delete(fn);
        fn();
      }
    },
    poll: () => {
      for (const fn of [...everys]) {
        fn();
      }
    },
  };
};

/** A file watcher the test drives: `touch(path)` is a file system event on that path. */
const fakeWatcher = () => {
  const open = new Map<string, () => void>();
  const watchPath: PathWatcher = (path, onChange) => {
    open.set(path, onChange);
    return { close: () => void open.delete(path) };
  };
  return { watchPath, open, touch: (path: string) => open.get(path)?.() };
};

let env: ReturnType<typeof makeConfigHome>;
let events: ClaudeWatchEvent[];
let errors: unknown[];
let clock: ReturnType<typeof fakeScheduler>;
let files: ReturnType<typeof fakeWatcher>;
let watch: ClaudeWatch | undefined;

beforeEach(() => {
  env = makeConfigHome();
  events = [];
  errors = [];
  clock = fakeScheduler();
  files = fakeWatcher();
  watch = undefined;
});
afterEach(() => {
  watch?.dispose();
  env.cleanup();
});

const start = async () => {
  watch = await watchClaudeSessions({
    configHome: env.home,
    onEvent: (event) => events.push(event),
    onError: (error) => errors.push(error),
    isRunning: () => true,
    scheduler: clock.scheduler,
    watchPath: files.watchPath,
  });
  return watch;
};

/** The file event, the debounce and the read that follows it. */
const change = async (path = join(env.home, "sessions")) => {
  files.touch(path);
  clock.fire();
  await watch?.whenIdle();
};

const kinds = () => events.map((event) => event.type);

describe("watchClaudeSessions", () => {
  it("delivers a session that appears as started", async () => {
    await start();
    writeRegistry(env.home, "4242.json", record(2));
    await change();

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "started",
      session: { sessionId: id(2), cwd: "/work/app", entrypoint: "claude-vscode" },
    });
  });

  it("delivers the first prompt of a listed session once it is readable", async () => {
    writeRegistry(env.home, "4242.json", record(2));
    await start();
    writeTranscript(env.home, "/work/app", id(2), `${prompt("/vw-spec-start abc")}\n`);
    await change();

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "prompt",
      session: { sessionId: id(2) },
      prompt: { text: "/vw-spec-start abc", submittedAtMs: Date.parse("2026-12-14T10:00:00Z") },
    });
    await change();
    expect(events).toHaveLength(1);
  });

  it("delivers a prompt that is readable when a new session first appears", async () => {
    await start();
    writeRegistry(env.home, "4242.json", record(2));
    writeTranscript(env.home, "/work/app", id(2), `${prompt("hello")}\n`);
    await change();

    expect(kinds()).toEqual(["started", "prompt"]);
  });

  it("delivers a status change with the old and the new status", async () => {
    writeRegistry(env.home, "4242.json", record(1, { status: "idle" }));
    await start();
    writeRegistry(env.home, "4242.json", record(1, { status: "busy" }));
    await change();

    expect(events).toEqual([expect.objectContaining({ type: "status", from: "idle", to: "busy" })]);
  });

  it("delivers a title when it appears in the transcript", async () => {
    writeRegistry(env.home, "4242.json", record(1));
    const file = writeTranscript(env.home, "/work/app", id(1), `${prompt("hi")}\n`);
    await start();
    appendFileSync(file, `${JSON.stringify({ type: "ai-title", aiTitle: "Fix the build" })}\n`);
    await change(file);

    expect(events).toEqual([expect.objectContaining({ type: "title", title: "Fix the build" })]);
  });

  it("reports a custom title that replaces an ai title", async () => {
    writeRegistry(env.home, "4242.json", record(1));
    const file = writeTranscript(
      env.home,
      "/work/app",
      id(1),
      readFixture("transcript-plain.jsonl").replaceAll("11111111-2222-4333-8444-555555555555", id(1)),
    );
    await start();
    appendFileSync(file, `${JSON.stringify({ type: "custom-title", customTitle: "abc" })}\n`);
    await change(file);

    expect(events).toEqual([expect.objectContaining({ type: "title", title: "abc" })]);
  });

  it("treats the sessions that exist at start as a snapshot", async () => {
    writeRegistry(env.home, "4242.json", record(1));
    writeTranscript(env.home, "/work/app", id(1), readFixture("transcript-plain.jsonl"));
    const { snapshot } = await start();
    await change();
    await change();

    expect(snapshot.map((session) => session.sessionId)).toEqual([id(1)]);
    expect(events).toEqual([]);
  });

  it("catches a change the file system did not report at the next poll", async () => {
    await start();
    writeRegistry(env.home, "4242.json", record(2));
    clock.poll();
    await watch?.whenIdle();

    expect(kinds()).toEqual(["started"]);
  });

  it("coalesces a burst of file events into one read", async () => {
    await start();
    writeRegistry(env.home, "4242.json", record(2));
    files.touch(join(env.home, "sessions"));
    files.touch(join(env.home, "sessions"));
    files.touch(join(env.home, "sessions"));

    expect(clock.pending()).toBe(2); // one debounce timer and the poll interval
    clock.fire();
    await watch?.whenIdle();
    expect(kinds()).toEqual(["started"]);
  });

  it("reports a read error and keeps watching", async () => {
    let failing = false;
    watch = await watchClaudeSessions({
      configHome: env.home,
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
      isRunning: () => true,
      readSessions: (options) => (failing ? Promise.reject(new Error("disk")) : readClaudeSessions(options)),
      scheduler: clock.scheduler,
      watchPath: files.watchPath,
    });
    writeRegistry(env.home, "4242.json", record(2));
    failing = true;
    await change();
    expect(errors).toHaveLength(1);
    expect(events).toEqual([]);

    failing = false;
    await change();
    expect(kinds()).toEqual(["started"]);
  });

  it("reports a failing event handler and keeps watching", async () => {
    let thrown = 0;
    watch = await watchClaudeSessions({
      configHome: env.home,
      onEvent: () => {
        thrown += 1;
        throw new Error("boom");
      },
      onError: (error) => errors.push(error),
      isRunning: () => true,
      scheduler: clock.scheduler,
      watchPath: files.watchPath,
    });
    writeRegistry(env.home, "4242.json", record(2));
    await change();
    writeRegistry(env.home, "4243.json", record(3));
    await change();

    expect(thrown).toBe(2);
    expect(errors).toHaveLength(2);
  });

  it("stops watching a session that is gone, and reports it as started when it returns", async () => {
    writeRegistry(env.home, "4242.json", record(1));
    const file = writeTranscript(env.home, "/work/app", id(1), `${prompt("hi")}\n`);
    await start();
    expect(files.open.has(file)).toBe(true);

    rmSync(join(env.home, "sessions", "4242.json"));
    await change();
    expect(files.open.has(file)).toBe(false);

    writeRegistry(env.home, "4242.json", record(1));
    await change();
    expect(kinds()).toEqual(["started", "prompt"]);
  });

  it("releases every watcher and timer on dispose and delivers nothing later", async () => {
    writeRegistry(env.home, "4242.json", record(1));
    writeTranscript(env.home, "/work/app", id(1), `${prompt("hi")}\n`);
    await start();
    expect(files.open.size).toBeGreaterThan(0);

    watch?.dispose();
    expect(files.open.size).toBe(0);
    expect(clock.pending()).toBe(0);

    writeRegistry(env.home, "4243.json", record(3));
    files.touch(join(env.home, "sessions"));
    clock.fire();
    clock.poll();
    expect(events).toEqual([]);
  });

  it("delivers real file changes with the default watchers and timers", async () => {
    mkdirSync(join(env.home, "sessions"), { recursive: true });
    const got: ClaudeWatchEvent[] = [];
    const real = await watchClaudeSessions({
      configHome: env.home,
      onEvent: (event) => got.push(event),
      isRunning: () => true,
      debounceMs: 10,
      pollMs: 50,
    });
    try {
      writeRegistry(env.home, "4242.json", record(2));
      for (let waited = 0; got.length === 0 && waited < 2000; waited += 20) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(got.map((event) => event.type)).toEqual(["started"]);
    } finally {
      real.dispose();
    }
  });
});
