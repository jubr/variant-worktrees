import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import { readFileSync } from "node:fs";
import { createUiHost } from "./variants-ui-host.ts";

const cwd = "/work/vw";

describe("UI server in the extension host", () => {
  let closed = 0;
  const tokens: string[] = [];
  const entries: Array<{ port?: number; pid?: number; url?: string }> = [];
  const owners: string[] = [];
  const removed: string[] = [];

  beforeEach(() => {
    closed = 0;
    tokens.length = 0;
    entries.length = 0;
    owners.length = 0;
    removed.length = 0;
  });

  const host = () =>
    createUiHost({
      cwd,
      startServer: () => {
        closed = 0;
        return Promise.resolve({
          port: 64000,
          token: "fresh",
          url: "http://ui.vw.localhost:64000",
          close: () => {
            closed += 1;
            return Promise.resolve();
          },
        });
      },
      writeToken: (_cwd, token) => {
        tokens.push(token);
      },
      writeEntry: (_cwd, entry) => {
        entries.push(entry);
      },
      writeOwner: (_cwd, owner) => {
        owners.push(owner);
      },
      removeToken: () => {
        removed.push("token");
      },
      removeEntry: () => {
        removed.push("entry");
      },
      removeOwner: () => {
        removed.push("owner");
      },
    });

  it("records this process as the server and closes it without a signal", async () => {
    const kill = spyOn(process, "kill");
    try {
      const ui = host();
      const started = await ui.start();

      expect(started).toEqual({ url: "http://ui.vw.localhost:64000", token: "fresh" });
      expect(tokens).toEqual(["fresh"]);
      expect(entries).toEqual([{ port: 64000, pid: process.pid, url: "http://ui.vw.localhost:64000" }]);
      expect(owners).toEqual(["extension"]);
      expect(kill).not.toHaveBeenCalled();

      expect(await ui.stopOwned(process.pid)).toBe(true);

      expect(closed).toBe(1);
      expect(removed).toEqual(["entry", "token", "owner"]);
      expect(kill).not.toHaveBeenCalled();
    } finally {
      kill.mockRestore();
    }
  });

  it("leaves a server this process did not start to be signaled by the caller", async () => {
    expect(await host().stopOwned(4242)).toBe(false);
    expect(closed).toBe(0);
    expect(removed).toEqual([]);
  });

  it("starts through startUiServer and does not spawn the variant command", () => {
    const source = readFileSync(new URL("./variants-ui-host.ts", import.meta.url), "utf8");

    expect(source).toContain("startUiServer");
    expect(source).not.toContain("child_process");
    expect(source).not.toContain("spawn");
  });
});
