import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as vscode from "vscode";
import { mockHost } from "./test/mock-host.ts";
import { createActions } from "./variants-actions.ts";
import { buildPanelHtml, createPanelManager } from "./variants-panel.ts";
import { createVariantsStore } from "./variants-store.ts";
import { fakeClient, record } from "./variants-test-support.ts";
import { createWatchLogChannels, type WatchLogChannels } from "./watch-log-channel.ts";

const createWebviewPanel = spyOn(vscode.window, "createWebviewPanel");
const showErrorMessage = spyOn(vscode.window, "showErrorMessage");

const INDEX = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Variants</title>
  <link rel="stylesheet" crossorigin href="./chunk-aaa.css"><script type="module" crossorigin src="./chunk-bbb.js"></script></head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

/** A webview panel a test drives: the messages posted to it, and a way to send one from the page. */
const fakePanel = () => {
  const posted: unknown[] = [];
  const receivers = new Set<(message: unknown) => unknown>();
  const disposers = new Set<() => void>();
  let revealed = 0;
  const panel = {
    webview: {
      html: "",
      options: undefined as unknown,
      cspSource: "vscode-webview://abc",
      asWebviewUri: (uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://abc${uri.fsPath}`),
      postMessage: async (message: unknown) => {
        posted.push(message);
        return true;
      },
      onDidReceiveMessage: (listener: (message: unknown) => unknown) => {
        receivers.add(listener);
        return { dispose: () => receivers.delete(listener) };
      },
    },
    reveal: () => {
      revealed += 1;
    },
    onDidDispose: (listener: () => void) => {
      disposers.add(listener);
      return { dispose: () => disposers.delete(listener) };
    },
    dispose: () => {
      for (const listener of [...disposers]) {
        listener();
      }
    },
  };
  return {
    panel,
    posted,
    revealed: () => revealed,
    send: async (message: unknown) => {
      for (const receiver of [...receivers]) {
        receiver(message);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
};

interface FakeOutput {
  name: string;
  text: string;
  disposed: boolean;
  append(value: string): void;
  clear(): void;
  dispose(): void;
}

const openedOutputs: FakeOutput[] = [];
const logDirectories: string[] = [];
const logSessions: WatchLogChannels[] = [];

const fakeOutput = (name: string): FakeOutput => {
  const channel: FakeOutput = {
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
  openedOutputs.push(channel);
  return channel;
};

const liveOutput = (name: string): FakeOutput[] =>
  openedOutputs.filter((channel) => channel.name === name && !channel.disposed);

const writeWatchLog = (text: string): string => {
  const directory = mkdtempSync(join(tmpdir(), "variant-panel-log-"));
  logDirectories.push(directory);
  const path = join(directory, "watch.log");
  writeFileSync(path, text);
  return path;
};

const openWatchLogs = (): WatchLogChannels => {
  const channels = createWatchLogChannels({ createChannel: fakeOutput, pollMs: 15 });
  logSessions.push(channels);
  return channels;
};

const waitUntil = async (ready: () => boolean): Promise<void> => {
  const deadline = Date.now() + 500;
  while (Date.now() < deadline && !ready()) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const logTexts = (posted: readonly unknown[]): string[] =>
  posted.flatMap((message) => {
    if (typeof message !== "object" || message === null || !("type" in message) || message.type !== "log") {
      return [];
    }
    return "text" in message && typeof message.text === "string" ? [message.text] : [];
  });

const setup = async (
  records = [record("demo")],
  readIndex: () => string = () => INDEX,
  watchLogs?: WatchLogChannels,
) => {
  const fake = fakeClient(records);
  const store = createVariantsStore({ loadClient: async () => fake.client, hasConfig: () => true });
  await store.start();
  const actions = createActions({ loadClient: async () => fake.client, records: store.records });
  const page = fakePanel();
  createWebviewPanel.mockImplementation((() => page.panel) as never);
  const manager = createPanelManager({
    extensionUri: vscode.Uri.file("/ext"),
    loadClient: async () => fake.client,
    actions,
    store,
    nonce: () => "n0nce",
    readIndex,
    ...(watchLogs === undefined ? {} : { watchLogs }),
  });
  return { fake, store, page, manager };
};

beforeEach(() => {
  createWebviewPanel.mockClear();
  showErrorMessage.mockClear();
  showErrorMessage.mockImplementation((async () => undefined) as never);
});

afterEach(() => {
  for (const session of logSessions.splice(0)) {
    session.dispose();
  }
  openedOutputs.length = 0;
  for (const directory of logDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("panel html", () => {
  const html = buildPanelHtml({
    indexHtml: INDEX,
    nonce: "n0nce",
    cspSource: "vscode-webview://abc",
    toUri: (file) => `vscode-webview://abc/ext/dist/webview/${file}`,
  });

  it("allows scripts only with the nonce", () => {
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";

    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'nonce-n0nce'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
    const scriptSrc = csp.split("; ").find((part) => part.startsWith("script-src")) ?? "";
    expect(scriptSrc).toBe("script-src 'nonce-n0nce'");
  });

  it("allows frames from http and https", () => {
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";

    expect(csp).toContain("frame-src http: https:");
  });

  it("allows no connections to other origins", () => {
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";

    expect(csp.split("; ").find((part) => part.startsWith("connect-src"))).toBe("connect-src 'none'");
  });

  it("loads styles only from the extension's own files, and the inlined font as data", () => {
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";

    expect(csp).toContain("style-src vscode-webview://abc");
    expect(csp).toContain("font-src data:");
  });

  it("points the script and the stylesheet at the extension's files, and gives the script the nonce", () => {
    expect(html).toContain('src="vscode-webview://abc/ext/dist/webview/chunk-bbb.js"');
    expect(html).toContain('href="vscode-webview://abc/ext/dist/webview/chunk-aaa.css"');
    expect(html).toMatch(/<script[^>]*nonce="n0nce"/);
    expect(html).not.toContain('"./');
  });
});

describe("variants panel", () => {
  it("opens one webview panel with scripts on, restricted to the extension's webview files", async () => {
    const { manager } = await setup();

    await manager.open();

    const [type, title, , options] = createWebviewPanel.mock.calls[0] as [
      string,
      string,
      unknown,
      { enableScripts: boolean; localResourceRoots: vscode.Uri[] },
    ];
    expect(type).toBe("variant.panel");
    expect(title).toBe("Variant Worktrees");
    expect(options.enableScripts).toBe(true);
    expect(options.localResourceRoots.map((uri) => uri.fsPath)).toEqual(["/ext/dist/webview"]);
  });

  it("generates the html with a fresh nonce policy", async () => {
    const { manager, page } = await setup();

    await manager.open();

    expect(page.panel.webview.html).toContain("script-src 'nonce-n0nce'");
  });

  it("reveals the open panel instead of opening a second one", async () => {
    const { manager, page } = await setup();

    await manager.open();
    await manager.open();

    expect(createWebviewPanel).toHaveBeenCalledTimes(1);
    expect(page.revealed()).toBe(1);
  });

  it("answers ready with the records of the library", async () => {
    const { manager, page } = await setup([record("demo", { mode: "watch" })]);
    await manager.open();

    await page.send({ type: "ready" });

    expect(page.posted).toEqual([
      {
        type: "snapshot",
        records: [expect.objectContaining({ slug: "demo" })],
        connection: "connected",
        sort: "name-asc",
      },
    ]);
  });

  it("runs watch, down and implode in the item directory", async () => {
    const foo = record("foo", { worktree: "/work/_v-foo" });
    const fake = fakeClient([foo]);
    const directories: Array<string | undefined> = [];
    const loadClient = async (cwd?: string) => {
      directories.push(cwd);
      return fake.client;
    };
    const store = createVariantsStore({ loadClient, hasConfig: () => true });
    await store.start();
    const actions = createActions({ loadClient, records: store.records });
    const page = fakePanel();
    createWebviewPanel.mockImplementation((() => page.panel) as never);
    const manager = createPanelManager({
      extensionUri: vscode.Uri.file("/ext"),
      loadClient,
      actions,
      store,
      readIndex: () => INDEX,
      nonce: () => "n0nce",
    });
    await manager.open();

    await page.send({ type: "action", id: 1, action: "watch", slug: "foo" });
    await page.send({ type: "action", id: 2, action: "down", slug: "foo" });
    await page.send({ type: "action", id: 3, action: "implode", slug: "foo", confirm: true });

    expect(fake.calls.map((call) => [call.name, call.slug])).toEqual([
      ["watch", "foo"],
      ["down", "foo"],
      ["implode", "foo"],
    ]);
    expect(directories.filter((cwd) => cwd !== undefined)).toEqual(["/work/_v-foo", "/work/_v-foo", "/work/_v-foo"]);
  });

  it("starts a watch on a terminal when an enabled extension describes ANSI logs", async () => {
    const previous = vscode.extensions.all;
    mockHost.extensions.all = [{ id: "ansi.logs", packageJSON: { description: "View ANSI logs in the editor" } }];
    try {
      const { manager, page, fake } = await setup();
      await manager.open();

      await page.send({ type: "action", id: 7, action: "watch", slug: "demo" });

      expect(fake.calls).toEqual([
        { name: "watch", slug: "demo", options: expect.objectContaining({ detach: true, outputMode: "tty" }) },
      ]);
    } finally {
      mockHost.extensions.all = previous;
    }
  });

  it("keeps pipes when no enabled extension description has both log and ansi", async () => {
    const previous = vscode.extensions.all;
    mockHost.extensions.all = [
      { id: "log.ultra", packageJSON: { description: "Log viewer Ultra" } },
      { id: "ansi.paint", packageJSON: { description: "ANSI colors for the terminal" } },
    ];
    try {
      const { manager, page, fake } = await setup();
      await manager.open();

      await page.send({ type: "action", id: 7, action: "watch", slug: "demo" });

      expect(fake.calls).toEqual([
        { name: "watch", slug: "demo", options: expect.objectContaining({ detach: true, outputMode: "no-tty" }) },
      ]);
    } finally {
      mockHost.extensions.all = previous;
    }
  });

  it("records play with @ui on the start line, a reported line, and the finish line", async () => {
    const entries: string[] = [];
    const fake = fakeClient([record("demo")]);
    const store = createVariantsStore({ loadClient: async () => fake.client, hasConfig: () => true });
    await store.start();
    const log = {
      info: (message: string, fields?: Record<string, unknown>) =>
        entries.push(`${message} ${JSON.stringify(fields ?? {})}`),
      error: () => entries.push("error"),
    };
    const page = fakePanel();
    createWebviewPanel.mockImplementation((() => page.panel) as never);
    const manager = createPanelManager({
      extensionUri: vscode.Uri.file("/ext"),
      loadClient: async () => fake.client,
      actions: createActions({ loadClient: async () => fake.client, records: store.records, log }),
      store,
      log,
      nonce: () => "n0nce",
      readIndex: () => INDEX,
    });
    await manager.open();

    await page.send({ type: "action", id: 7, action: "watch", slug: "demo" });
    const reported = fake.calls[0]?.options as { log?: (line: string) => void } | undefined;
    reported?.log?.("nothing was started");

    expect(entries).toEqual([
      'watch @ui {"slug":"demo"}',
      'watch finished @ui {"slug":"demo"}',
      "nothing was started @ui {}",
    ]);
    expect(entries.join("")).not.toContain(" [ui]");
  });

  it("runs play of the page as a detached watch and shows the result", async () => {
    const { manager, page, fake } = await setup();
    await manager.open();

    await page.send({ type: "action", id: 7, action: "watch", slug: "demo" });

    expect(fake.calls).toEqual([{ name: "watch", slug: "demo", options: expect.objectContaining({ detach: true }) }]);
    expect(page.posted).toContainEqual({ type: "result", id: 7 });
  });

  it("shows the Variants view as busy while an action of the page runs", async () => {
    const { manager, page, store } = await setup();
    await manager.open();
    const seen: string[][] = [];
    store.onDidChange(() => seen.push([...store.pending()]));

    await page.send({ type: "action", id: 1, action: "down", slug: "demo" });

    expect(seen).toContainEqual(["demo"]);
    expect([...store.pending()]).toEqual([]);
  });

  it("reports a failing action to the page, not as a notification", async () => {
    const { manager, page, fake } = await setup();
    await manager.open();
    fake.failNext("Variant demo is not merged into main");

    await page.send({ type: "action", id: 3, action: "implode", slug: "demo", confirm: true });

    expect(page.posted).toContainEqual({ type: "result", id: 3, error: "Variant demo is not merged into main" });
    expect(showErrorMessage).not.toHaveBeenCalled();
  });

  it("refuses an implode the page did not confirm", async () => {
    const { manager, page, fake } = await setup();
    await manager.open();

    await page.send({ type: "action", id: 4, action: "implode", slug: "demo", confirm: false });

    expect(fake.calls).toEqual([]);
    expect(page.posted).toContainEqual({ type: "result", id: 4, error: "implode needs a confirmation" });
  });

  it("stops the UI server for the variant-ui row", async () => {
    const kills: number[] = [];
    const fake = fakeClient([record("main", { watches: { "variant-ui": { alive: true, pid: 99 } } })]);
    const store = createVariantsStore({ loadClient: async () => fake.client, hasConfig: () => true });
    await store.start();
    const page = fakePanel();
    createWebviewPanel.mockImplementation((() => page.panel) as never);
    const manager = createPanelManager({
      extensionUri: vscode.Uri.file("/ext"),
      loadClient: async () => fake.client,
      actions: createActions({
        loadClient: async () => fake.client,
        records: store.records,
        kill: (pid) => kills.push(pid),
      }),
      store,
      nonce: () => "n",
      readIndex: () => INDEX,
    });
    await manager.open();

    await page.send({ type: "action", id: 5, action: "down", slug: "variant-ui" });

    expect(kills).toEqual([99]);
    expect(fake.calls).toEqual([]);
  });

  it("ends its state subscription when the panel is closed", async () => {
    const { manager, page, fake } = await setup();
    await manager.open();
    await page.send({ type: "ready" });
    // The tree's own subscription plus the panel's.
    expect(fake.listeners.size).toBe(2);

    page.panel.dispose();

    expect(fake.listeners.size).toBe(1);
  });

  it("opens a new panel after the old one was closed", async () => {
    const { manager, page } = await setup();
    await manager.open();
    page.panel.dispose();

    await manager.open();

    expect(createWebviewPanel).toHaveBeenCalledTimes(2);
  });

  it("shows an error notification when the app was not built", async () => {
    const { manager } = await setup([record("demo")], () => {
      throw new Error("ENOENT: no such file dist/webview/index.html");
    });
    createWebviewPanel.mockClear();

    await manager.open();

    expect(createWebviewPanel).not.toHaveBeenCalled();
    expect(showErrorMessage.mock.calls[0]?.[0]).toContain("variants app");
  });

  it("posts the current watch log tail when the webview follows demo", async () => {
    const logPath = writeWatchLog("listening\n");
    const channels = openWatchLogs();
    channels.sync([{ slug: "demo", log: logPath }]);
    const { manager, page } = await setup([record("demo", { log: logPath })], () => INDEX, channels);
    await manager.open();

    await page.send({ type: "follow", slug: "demo" });

    expect(page.posted).toContainEqual({ type: "log", text: "listening\n" });
  });

  it("posts a later watch log line with its ANSI sequences intact", async () => {
    const logPath = writeWatchLog("listening\n");
    const channels = openWatchLogs();
    channels.sync([{ slug: "demo", log: logPath }]);
    const { manager, page } = await setup([record("demo", { log: logPath })], () => INDEX, channels);
    await manager.open();
    await page.send({ type: "follow", slug: "demo" });
    const line = "\u001b[32mready\u001b[0m\n";

    appendFileSync(logPath, line);

    await waitUntil(() => logTexts(page.posted).includes(line));
    expect(page.posted).toContainEqual({ type: "log", text: line });
    expect(liveOutput("Variant Worktrees - demo")[0]?.text).toContain(line);
  });

  it("posts no log text and raises no error when the variant has no log", async () => {
    const channels = openWatchLogs();
    channels.sync([{ slug: "demo" }]);
    const { manager, page } = await setup([record("demo")], () => INDEX, channels);
    await manager.open();

    await page.send({ type: "follow", slug: "demo" });

    expect(logTexts(page.posted)).toEqual([]);
    expect(showErrorMessage).not.toHaveBeenCalled();
    expect(liveOutput("Variant Worktrees - demo")).toEqual([]);
  });

  it("stops delivering the first slug when the webview follows another and keeps that channel", async () => {
    const demoLog = writeWatchLog("demo-line\n");
    const otherLog = writeWatchLog("other-line\n");
    const channels = openWatchLogs();
    channels.sync([
      { slug: "demo", log: demoLog },
      { slug: "other", log: otherLog },
    ]);
    const { manager, page } = await setup(
      [record("demo", { log: demoLog }), record("other", { log: otherLog })],
      () => INDEX,
      channels,
    );
    await manager.open();
    await page.send({ type: "follow", slug: "demo" });
    await page.send({ type: "follow", slug: "other" });
    const delivered = page.posted.length;

    appendFileSync(demoLog, "later-demo\n");

    const demoChannel = liveOutput("Variant Worktrees - demo")[0];
    await waitUntil(() => demoChannel?.text.includes("later-demo") ?? false);
    expect(demoChannel?.disposed).toBe(false);
    expect(demoChannel?.text).toContain("later-demo");
    expect(logTexts(page.posted.slice(delivered))).not.toContain("later-demo\n");
    expect(page.posted).toContainEqual({ type: "log", text: "other-line\n" });
  });

  it("stops log delivery when the panel closes and leaves the output channel", async () => {
    const logPath = writeWatchLog("listening\n");
    const channels = openWatchLogs();
    channels.sync([{ slug: "demo", log: logPath }]);
    const { manager, page } = await setup([record("demo", { log: logPath })], () => INDEX, channels);
    await manager.open();
    await page.send({ type: "follow", slug: "demo" });
    const delivered = page.posted.length;

    page.panel.dispose();
    appendFileSync(logPath, "after-close\n");

    const demoChannel = liveOutput("Variant Worktrees - demo")[0];
    await waitUntil(() => demoChannel?.text.includes("after-close") ?? false);
    expect(demoChannel?.disposed).toBe(false);
    expect(demoChannel?.text).toContain("after-close");
    expect(logTexts(page.posted.slice(delivered))).not.toContain("after-close\n");
  });

  it("posts the replacement tail when the watch log shrinks", async () => {
    const logPath = writeWatchLog("previous line that is long\n");
    const channels = openWatchLogs();
    channels.sync([{ slug: "demo", log: logPath }]);
    const { manager, page } = await setup([record("demo", { log: logPath })], () => INDEX, channels);
    await manager.open();
    await page.send({ type: "follow", slug: "demo" });

    writeFileSync(logPath, "next\n");

    await waitUntil(() => logTexts(page.posted).includes("next\n"));
    expect(page.posted).toContainEqual({ type: "log", text: "next\n" });
    expect(liveOutput("Variant Worktrees - demo")[0]?.text).toBe("next\n");
  });
});
