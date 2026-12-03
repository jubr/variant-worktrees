import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import * as vscode from "vscode";
import { openInBrowser } from "./variants-browser.ts";
import { record } from "./variants-test-support.ts";

const openExternal = spyOn(vscode.env, "openExternal");
const showInformationMessage = spyOn(vscode.window, "showInformationMessage");
const writeText = spyOn(vscode.env.clipboard, "writeText");

const running = record("main", {
  watches: { "variant-ui": { alive: true, pid: 1, url: "http://ui.vw.localhost:62100" } },
});

beforeEach(() => {
  openExternal.mockClear();
  showInformationMessage.mockClear();
  writeText.mockClear();
  openExternal.mockImplementation((async () => true) as never);
  showInformationMessage.mockImplementation((async () => undefined) as never);
  writeText.mockImplementation((async () => {}) as never);
});

describe("open the web page", () => {
  it("opens the URL of the running server, with its token, in the external browser", async () => {
    let started = 0;
    const startServer = (): Promise<{ url: string; token: string }> => {
      started += 1;
      return Promise.reject(new Error("already running"));
    };

    await openInBrowser({ records: () => [running], readToken: () => "t0ken", startServer });

    expect(String(openExternal.mock.calls[0]?.[0])).toBe("http://ui.vw.localhost:62100/?token=t0ken");
    expect(started).toBe(0);
    expect(showInformationMessage).not.toHaveBeenCalled();
  });

  it("starts a server in the extension host when none is running, then opens it", async () => {
    const startServer = () => Promise.resolve({ url: "http://ui.vw.localhost:64000", token: "fresh" });

    await openInBrowser({ records: () => [record("main")], readToken: () => undefined, startServer });

    expect(String(openExternal.mock.calls[0]?.[0])).toBe("http://ui.vw.localhost:64000/?token=fresh");
    expect(showInformationMessage).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });

  it("starts a server when the recorded one is gone", async () => {
    const stale = record("main", {
      watches: { "variant-ui": { alive: false, url: "http://ui.vw.localhost:62100" } },
    });
    const startServer = () => Promise.resolve({ url: "http://ui.vw.localhost:64000", token: "fresh" });

    await openInBrowser({ records: () => [stale], readToken: () => "t0ken", startServer });

    expect(String(openExternal.mock.calls[0]?.[0])).toBe("http://ui.vw.localhost:64000/?token=fresh");
  });

  it("starts a server when the token file is missing", async () => {
    const startServer = () => Promise.resolve({ url: "http://ui.vw.localhost:64000", token: "fresh" });

    await openInBrowser({ records: () => [running], readToken: () => undefined, startServer });

    expect(String(openExternal.mock.calls[0]?.[0])).toBe("http://ui.vw.localhost:64000/?token=fresh");
  });
});
