import { afterEach, describe, expect, it } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LogLevel } from "variant-api";
import { createWatchLogChannels, type WatchLogChannels, writeLibraryEvent } from "./watch-log-channel.ts";

interface FakeChannel {
  name: string;
  text: string;
  disposed: boolean;
  append(value: string): void;
  clear(): void;
  dispose(): void;
}

const opened: FakeChannel[] = [];
const directories: string[] = [];
const sessions: WatchLogChannels[] = [];

const openChannels = (pollMs?: number): WatchLogChannels => {
  const channels = createWatchLogChannels({ createChannel: fakeChannel, ...(pollMs === undefined ? {} : { pollMs }) });
  sessions.push(channels);
  return channels;
};

const fakeChannel = (name: string): FakeChannel => {
  const channel: FakeChannel = {
    name,
    text: "",
    disposed: false,
    append(value) {
      channel.text += value;
    },
    clear() {
      channel.text = "";
    },
    dispose() {
      channel.disposed = true;
    },
  };
  opened.push(channel);
  return channel;
};

const live = (name: string): FakeChannel[] => opened.filter((channel) => channel.name === name && !channel.disposed);

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.dispose();
  }
  opened.length = 0;
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("per-variant watch log channel", () => {
  it("opens one channel named Variant Worktrees - demo when watch.log exists", () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const logPath = join(directory, "watch.log");
    writeFileSync(logPath, "listening\n");
    const channels = openChannels();

    channels.sync([{ slug: "demo", log: logPath }]);
    channels.sync([{ slug: "demo", log: logPath }]);

    const demo = live("Variant Worktrees - demo");
    expect(demo).toHaveLength(1);
    expect(demo[0]?.text).toContain("listening");
    expect(opened.filter((channel) => channel.name === "Variant Worktrees - demo")).toHaveLength(1);
  });

  it("starts from the last 2000 lines of the watch log", () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const logPath = join(directory, "watch.log");
    const lines = Array.from({ length: 2001 }, (_, index) => `line-${index}`);
    writeFileSync(logPath, `${lines.join("\n")}\n`);
    const channels = openChannels();

    channels.sync([{ slug: "demo", log: logPath }]);

    const text = live("Variant Worktrees - demo")[0]?.text ?? "";
    expect(text).not.toContain("line-0\n");
    expect(text.startsWith("line-1\n")).toBe(true);
    expect(text).toContain("line-2000\n");
  });

  it("appends bytes a size poll reads, including a file this extension did not start", async () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const logPath = join(directory, "watch.log");
    writeFileSync(logPath, "listening\n");
    const channels = openChannels(15);

    channels.sync([{ slug: "demo", log: logPath }]);
    appendFileSync(logPath, "\u001b[32mready\u001b[0m\n");

    const demo = live("Variant Worktrees - demo");
    const deadline = Date.now() + 500;
    while (Date.now() < deadline && !demo[0]?.text.includes("\u001b[32mready\u001b[0m")) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(demo[0]?.text).toContain("listening");
    expect(demo[0]?.text).toContain("\u001b[32mready\u001b[0m");
  });

  it("clears the channel when the watch log shrinks", async () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const logPath = join(directory, "watch.log");
    writeFileSync(logPath, "previous line that is long\n");
    const channels = openChannels(15);
    channels.sync([{ slug: "demo", log: logPath }]);

    writeFileSync(logPath, "next\n");
    const demo = live("Variant Worktrees - demo");
    const deadline = Date.now() + 500;
    while (Date.now() < deadline && demo[0]?.text.includes("previous")) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    expect(demo[0]?.text).not.toContain("previous");
    expect(demo[0]?.text).toContain("next");
  });

  it("writes a slug event on the Variant Worktrees channel and one slug channel", () => {
    const main: string[] = [];
    const channels = openChannels();
    const event = (message: string) => {
      writeLibraryEvent({ level: LogLevel.info, message, slug: "demo" }, (_level, line) => main.push(line), channels);
    };

    event("ready");
    event("still ready");

    expect(main).toEqual(["<demo> ready", "<demo> still ready"]);
    const demo = live("Variant Worktrees - demo");
    expect(demo).toHaveLength(1);
    expect(demo[0]?.text).toContain("<demo> ready");
    expect(demo[0]?.text).toContain("<demo> still ready");
    expect(opened.filter((channel) => channel.name === "Variant Worktrees - demo")).toHaveLength(1);
  });

  it("creates no channel for an event that names no slug", () => {
    const channels = openChannels();

    writeLibraryEvent(
      { level: LogLevel.warn, message: "Cannot contact postgres database app at 127.0.0.1:5432" },
      () => {},
      channels,
    );

    expect(opened.filter((channel) => channel.name.startsWith("Variant Worktrees - "))).toHaveLength(0);
  });

  it("disposes the channel and stops the poll when the variant leaves the records", async () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const logPath = join(directory, "watch.log");
    writeFileSync(logPath, "listening\n");
    const channels = openChannels(15);
    channels.sync([{ slug: "demo", log: logPath }]);
    const demo = live("Variant Worktrees - demo")[0];

    channels.sync([]);

    expect(demo?.disposed).toBe(true);
    const before = demo?.text;
    appendFileSync(logPath, "later\n");
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(demo?.text).toBe(before);
  });

  it("keeps the channel when the variant is brought down", () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const logPath = join(directory, "watch.log");
    writeFileSync(logPath, "listening\n");
    const channels = openChannels();

    channels.sync([{ slug: "demo", log: logPath }]);
    channels.sync([{ slug: "demo", log: logPath }]);

    const demo = live("Variant Worktrees - demo");
    expect(demo).toHaveLength(1);
    expect(demo[0]?.disposed).toBe(false);
    expect(demo[0]?.text).toContain("listening");
  });

  it("deactivation disposes every channel and opens no more", () => {
    const directory = mkdtempSync(join(tmpdir(), "variant-watch-log-"));
    directories.push(directory);
    const demoLog = join(directory, "demo.log");
    const otherLog = join(directory, "other.log");
    writeFileSync(demoLog, "demo\n");
    writeFileSync(otherLog, "other\n");
    const channels = openChannels();
    channels.sync([
      { slug: "demo", log: demoLog },
      { slug: "other", log: otherLog },
    ]);

    channels.dispose();

    expect(opened.filter((channel) => channel.name === "Variant Worktrees - demo" && channel.disposed)).toHaveLength(1);
    expect(opened.filter((channel) => channel.name === "Variant Worktrees - other" && channel.disposed)).toHaveLength(
      1,
    );
    writeLibraryEvent({ level: LogLevel.info, message: "ready", slug: "demo" }, () => {}, channels);
    expect(live("Variant Worktrees - demo")).toHaveLength(0);
    expect(live("Variant Worktrees - other")).toHaveLength(0);
  });
});
