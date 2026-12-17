import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type ClaudeAwakeSource, startClaudeAwakeSource } from "./awake-source";

let home: string;
let sources: ClaudeAwakeSource[];
let states: boolean[];

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "claude-awake-"));
  sources = [];
  states = [];
});
afterEach(() => {
  for (const source of sources) {
    source.dispose();
  }
  rmSync(home, { recursive: true, force: true });
});

const record = (pid: number, extra: Record<string, unknown> = {}) => {
  mkdirSync(join(home, "sessions"), { recursive: true });
  writeFileSync(
    join(home, "sessions", `${pid}.json`),
    JSON.stringify({
      pid,
      sessionId: `s${pid}`,
      cwd: "/work/app",
      entrypoint: "claude-vscode",
      status: "idle",
      ...extra,
    }),
  );
};

const start = (overrides: Partial<Parameters<typeof startClaudeAwakeSource>[0]> = {}) => {
  const source = startClaudeAwakeSource({
    configHome: () => home,
    workspaceFolders: () => ["/work/app"],
    onActive: (active) => states.push(active),
    watch: { isRunning: () => true, debounceMs: 5, pollMs: 30 },
    ...overrides,
  });
  sources.push(source);
  return source;
};

const waitFor = async (condition: () => boolean, what: string) => {
  for (let waited = 0; waited < 3000; waited += 10) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`timed out waiting for ${what}; saw ${JSON.stringify(states)}`);
};

describe("startClaudeAwakeSource", () => {
  it("is active while a session of this window is busy", async () => {
    record(1, { status: "busy" });
    const source = start();
    await waitFor(() => source.active(), "active");
    expect(states.at(-1)).toBe(true);
  });

  it("is active while a session runs a shell command", async () => {
    record(1, { status: "shell" });
    const source = start();
    await waitFor(() => source.active(), "active");
  });

  it("is not active while sessions are idle or waiting for a permission", async () => {
    record(1, { status: "idle" });
    record(2, { status: "waiting" });
    const source = start();
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(source.active()).toBe(false);
    expect(states).toEqual([]);
  });

  it("follows the status of a record as it changes, and tells the host once per change", async () => {
    record(1, { status: "idle" });
    const source = start();
    record(1, { status: "busy" });
    await waitFor(() => source.active(), "busy");
    record(1, { status: "waiting" });
    await waitFor(() => !source.active(), "waiting");
    expect(states).toEqual([true, false]);
  });

  it("ignores a session of another workspace and a terminal session", async () => {
    record(1, { status: "busy", cwd: "/work/other" });
    record(2, { status: "busy", entrypoint: "cli" });
    const source = start();
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(source.active()).toBe(false);
  });

  it("ignores a record whose process is gone", async () => {
    record(1, { status: "busy" });
    const source = start({ watch: { isRunning: () => false, debounceMs: 5, pollMs: 30 } });
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(source.active()).toBe(false);
  });

  it("is idle when the registry does not exist", async () => {
    const source = start();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(source.active()).toBe(false);
  });

  it("becomes idle when the record is removed", async () => {
    record(1, { status: "busy" });
    const source = start();
    await waitFor(() => source.active(), "busy");
    rmSync(join(home, "sessions", "1.json"));
    await waitFor(() => !source.active(), "removal");
  });

  it("stops and reports idle on dispose", async () => {
    record(1, { status: "busy" });
    const source = start();
    await waitFor(() => source.active(), "busy");
    source.dispose();
    expect(source.active()).toBe(false);
    record(2, { status: "busy" });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(states.at(-1)).toBe(false);
  });
});
