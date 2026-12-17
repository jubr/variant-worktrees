import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { readClaudeSessions } from "./registry";
import { makeConfigHome, readFixture, writeRegistry } from "./test-helpers";

let env: ReturnType<typeof makeConfigHome>;
beforeEach(() => {
  env = makeConfigHome();
});
afterEach(() => env.cleanup());

const alive = () => true;

describe("readClaudeSessions", () => {
  it("lists a running session with its fields", async () => {
    writeRegistry(env.home, "4242.json", readFixture("registry-busy.json"));

    expect(await readClaudeSessions({ configHome: env.home, isRunning: alive })).toEqual([
      {
        pid: 4242,
        sessionId: "11111111-2222-4333-8444-555555555555",
        cwd: "/work/app",
        entrypoint: "claude-vscode",
        kind: "interactive",
        name: "app",
        status: "busy",
        startedAt: 1797242000809,
        updatedAt: 1797242001000,
      },
    ]);
  });

  it("reads every status of the fixtures", async () => {
    for (const [index, status] of ["idle", "busy", "waiting", "shell"].entries()) {
      writeRegistry(env.home, `${100 + index}.json`, readFixture(`registry-${status}.json`));
    }
    const sessions = await readClaudeSessions({ configHome: env.home, isRunning: alive });
    expect(sessions.map((session) => session.status).sort()).toEqual(["busy", "idle", "shell", "waiting"]);
  });

  it("skips a record whose process is not running", async () => {
    writeRegistry(env.home, "4242.json", readFixture("registry-busy.json"));
    expect(await readClaudeSessions({ configHome: env.home, isRunning: () => false })).toEqual([]);
  });

  it("asks the operating system by default", async () => {
    writeRegistry(env.home, `${process.pid}.json`, { sessionId: "s1", cwd: "/w" });
    writeRegistry(env.home, "2147483646.json", { sessionId: "s2", cwd: "/w" });
    const sessions = await readClaudeSessions({ configHome: env.home });
    expect(sessions.map((session) => session.sessionId)).toEqual(["s1"]);
  });

  it("lists a record with an unknown status and no status", async () => {
    writeRegistry(env.home, "4242.json", { sessionId: "s1", status: "compacting" });
    const [session] = await readClaudeSessions({ configHome: env.home, isRunning: alive });
    expect(session?.sessionId).toBe("s1");
    expect(session?.status).toBeUndefined();
  });

  it("leaves out fields of the wrong type", async () => {
    writeRegistry(env.home, "4242.json", { sessionId: "s1", cwd: 5, entrypoint: ["x"], name: null, updatedAt: "now" });
    expect(await readClaudeSessions({ configHome: env.home, isRunning: alive })).toEqual([
      { pid: 4242, sessionId: "s1" },
    ]);
  });

  it("skips malformed, oversize, id-less and non-canonical records", async () => {
    writeRegistry(env.home, "1.json", "{ nope");
    writeRegistry(env.home, "2.json", { sessionId: "" });
    writeRegistry(env.home, "3.json", { cwd: "/w" });
    writeRegistry(env.home, "4.json", JSON.stringify({ sessionId: "big", pad: "x".repeat(256 * 1024) }));
    writeRegistry(env.home, "05.json", { sessionId: "leading-zero" });
    writeRegistry(env.home, "6.txt", { sessionId: "ext" });
    writeRegistry(env.home, "abc.json", { sessionId: "name" });
    writeRegistry(env.home, "7.json", { sessionId: "ok" });
    mkdirSync(join(env.home, "sessions", "8.json"));

    const sessions = await readClaudeSessions({ configHome: env.home, isRunning: alive });
    expect(sessions.map((session) => session.sessionId)).toEqual(["ok"]);
  });

  it("returns an empty list when the sessions folder is missing", async () => {
    expect(await readClaudeSessions({ configHome: join(env.home, "none"), isRunning: alive })).toEqual([]);
  });
});
