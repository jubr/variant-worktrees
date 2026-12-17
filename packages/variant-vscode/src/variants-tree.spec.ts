import { describe, expect, it } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as vscode from "vscode";
import { type TreeIconTheme, treeIconSvg } from "./tree-icon.ts";
import { createVariantsStore } from "./variants-store.ts";
import { fakeClient, record } from "./variants-test-support.ts";
import { dbOnlySuffix, type TreeIconSources, type VariantNode, VariantsTreeProvider } from "./variants-tree.ts";

const iconSources: TreeIconSources = {
  storagePath: mkdtempSync(join(tmpdir(), "vw-tree-icons-")),
  markPath: fileURLToPath(new URL("../media/vw-mini-icon.svg", import.meta.url)),
};

const started = async (records = [record("demo")], hasConfig = true, icons: TreeIconSources = iconSources) => {
  const fake = fakeClient(records);
  const store = createVariantsStore({ loadClient: async () => fake.client, hasConfig: () => hasConfig });
  const provider = new VariantsTreeProvider(store, () => "name-asc", icons);
  await store.start();
  return { fake, store, provider };
};

const iconSvg = (iconPath: vscode.TreeItem["iconPath"]): string => {
  if (iconPath === undefined || typeof iconPath === "string" || !("fsPath" in iconPath)) {
    return "";
  }
  return readFileSync(iconPath.fsPath, "utf8");
};

const items = (provider: VariantsTreeProvider): Array<{ node: VariantNode; item: vscode.TreeItem }> =>
  (provider.getChildren() as VariantNode[]).map((node) => ({
    node,
    item: provider.getTreeItem(node) as vscode.TreeItem,
  }));

const watching = { mode: "watch" as const, watches: { fe: { alive: true } } };
const up = { mode: "up" as const, watches: { fe: { alive: true } } };

const dot = (provider: VariantsTreeProvider, slug: string): vscode.FileDecoration | undefined => {
  const uri = items(provider).find((entry) => entry.node.kind === "variant" && entry.node.record.slug === slug)?.item
    .resourceUri;
  return uri === undefined ? undefined : provider.provideFileDecoration(uri);
};

describe("variants tree", () => {
  it("returns the same variant node while the record is unchanged", async () => {
    const { provider } = await started([record("demo", { worktree: "/work/_v-demo" })]);
    const slug = (nodes: VariantNode[]): VariantNode | undefined =>
      nodes.find((node) => node.kind === "variant" && node.record.slug === "demo");

    expect(slug(provider.getChildren())).toBe(slug(provider.getChildren()));
  });

  it("returns a new variant node when the record changes", async () => {
    const demo = record("demo", { worktree: "/work/_v-demo" });
    const { provider, fake } = await started([demo]);
    const node = (): VariantNode | undefined =>
      provider.getChildren().find((entry) => entry.kind === "variant" && entry.record.slug === "demo");
    const first = node();
    fake.publish([record("demo", { worktree: "/work/_v-demo", url: "http://demo.vw.localhost:62100" })]);
    const next = node();

    expect(next).not.toBe(first);
    expect(next).toMatchObject({ kind: "variant", record: { url: "http://demo.vw.localhost:62100" } });
  });

  it("has no parent, so reveal can address a root row", async () => {
    const { provider } = await started([record("demo", { worktree: "/work/_v-demo" })]);
    const node = provider.getChildren().find((entry) => entry.kind === "variant");

    expect(provider.getParent()).toBeUndefined();
    expect(node).toBeDefined();
  });

  it("marks a database-only variant with a space and a superscript d", async () => {
    const { provider } = await started([record("demo", { dbOnly: true }), record("kept", { worktree: "/work/kept" })]);

    expect(items(provider).map(({ item }) => item.label)).toEqual(["main", `demo${dbOnlySuffix()}`, "kept"]);
  });

  it("uses a superscript 2 when a superscript d cannot be shown", () => {
    expect(dbOnlySuffix(() => false)).toBe(" \u00b2");
    expect(dbOnlySuffix()).toBe(" \u1d48");
  });

  describe("the phase emoji", () => {
    const labels = (provider: VariantsTreeProvider): unknown[] => items(provider).map(({ item }) => item.label);

    it("uses the quarter-saturated emoji as the icon of a down row", async () => {
      const { provider } = await started([record("demo", { phase: "iterate", phaseEmoji: "🔨" })]);
      const item = items(provider).find(
        (entry) => entry.node.kind === "variant" && entry.node.record.slug === "demo",
      )?.item;

      expect(iconSvg(item?.iconPath)).toBe(treeIconSvg({ emoji: "🔨" }));
      expect(item?.resourceUri).toBeUndefined();
    });

    it("adds the running dot to a watching or up phase icon", async () => {
      const { provider } = await started([
        record("demo", { phase: "iterate", phaseEmoji: "🔨", ...watching }),
        record("other", { phase: "iterate", phaseEmoji: "🔨", ...up }),
      ]);
      const svg = (slug: string): string =>
        iconSvg(
          items(provider).find((entry) => entry.node.kind === "variant" && entry.node.record.slug === slug)?.item
            .iconPath,
        );

      expect(svg("demo")).toBe(treeIconSvg({ emoji: "🔨" }));
      expect(svg("other")).toBe(treeIconSvg({ emoji: "🔨" }));
      expect(dot(provider, "demo")?.badge).toBe("🟢");
      expect(dot(provider, "demo")?.color).toBeUndefined();
      expect(dot(provider, "other")?.badge).toBe("🟢");
      expect(dot(provider, "other")?.color).toBeUndefined();
      expect(labels(provider)).toEqual(["main", "demo", "other"]);
    });

    it("uses the slug as the label", async () => {
      const { provider } = await started([record("demo", { phase: "iterate", phaseEmoji: "🔨" })]);

      expect(labels(provider)).toEqual(["main", "demo"]);
    });

    it("uses the slug as the label of main, too", async () => {
      const { provider } = await started([record("main", { phase: "wrapup-done", phaseEmoji: "🎁" })]);

      expect(labels(provider)).toEqual(["main"]);
    });

    it("leaves the label at the slug for a record without a phase emoji", async () => {
      const { provider } = await started([record("demo")]);

      expect(labels(provider)).toEqual(["main", "demo"]);
    });

    it("paints the square for the active theme", async () => {
      let theme: TreeIconTheme = "dark";
      const { provider } = await started([record("demo", { phaseEmoji: "🔨" })], true, {
        ...iconSources,
        theme: () => theme,
      });
      const svg = (): string =>
        iconSvg(
          items(provider).find((entry) => entry.node.kind === "variant" && entry.node.record.slug === "demo")?.item
            .iconPath,
        );

      expect(svg()).toBe(treeIconSvg({ emoji: "🔨", theme: "dark" }));
      theme = "light";
      expect(svg()).toBe(treeIconSvg({ emoji: "🔨", theme: "light" }));
      expect(svg()).toContain('fill="#D4D4D4"');
    });

    it("draws a down row with no emoji as the framed mark", async () => {
      const mark = readFileSync(iconSources.markPath, "utf8");
      const { provider } = await started([record("demo")]);

      expect(iconSvg(items(provider).find((entry) => entry.item.label === "demo")?.item.iconPath)).toBe(
        treeIconSvg({ mark }),
      );
    });

    it("draws a running row with no emoji as the mark plus the dot", async () => {
      const mark = readFileSync(iconSources.markPath, "utf8");
      const { provider } = await started([record("demo", watching), record("other", up)]);
      const svg = (slug: string): string =>
        iconSvg(
          items(provider).find((entry) => entry.node.kind === "variant" && entry.node.record.slug === slug)?.item
            .iconPath,
        );

      expect(svg("demo")).toBe(treeIconSvg({ mark }));
      expect(svg("other")).toBe(treeIconSvg({ mark }));
      expect(dot(provider, "demo")?.badge).toBe("🟢");
      expect(dot(provider, "other")?.color).toBeUndefined();
    });

    it("keeps the database-only suffix after the slug", async () => {
      const { provider } = await started([record("demo", { dbOnly: true, phase: "start", phaseEmoji: "▶️" })]);

      expect(labels(provider)).toContain(`demo${dbOnlySuffix()}`);
    });

    it("names the phase in the tooltip", async () => {
      const { provider } = await started([record("demo", { phase: "iterate-done", phaseEmoji: "🧪" })]);

      const tip = String(
        items(provider).find((entry) => entry.node.kind === "variant" && entry.node.record.slug === "demo")?.item
          .tooltip,
      );

      expect(tip).toContain("Phase: iterate-done");
    });

    it("leaves the phase out of the tooltip of a record without one", async () => {
      const { provider } = await started([record("demo")]);

      const tip = String(
        items(provider).find((entry) => entry.node.kind === "variant" && entry.node.record.slug === "demo")?.item
          .tooltip,
      );

      expect(tip).not.toContain("Phase");
    });

    it("sorts by the slug, and keeps main first", async () => {
      const { provider } = await started([
        record("zeta", { phase: "pipeline-done", phaseEmoji: "🟢" }),
        record("alpha", { phase: "iterate", phaseEmoji: "🔨" }),
      ]);

      expect(labels(provider)).toEqual(["main", "alpha", "zeta"]);
    });

    it("keeps the slug as the label when a phase is recorded while the view is open", async () => {
      const { provider, fake } = await started([record("demo", { phase: "start", phaseEmoji: "▶️" })]);

      fake.publish([record("demo", { phase: "iterate", phaseEmoji: "🔨" })]);

      const item = items(provider).find(
        (entry) => entry.node.kind === "variant" && entry.node.record.slug === "demo",
      )?.item;

      expect(labels(provider)).toContain("demo");
      expect(labels(provider).some((label) => String(label).includes("🔨") || String(label).includes("▶️"))).toBe(false);
      expect(iconSvg(item?.iconPath)).toBe(treeIconSvg({ emoji: "🔨" }));
    });
  });

  it("lists variants by slug ascending by default, with the slug as label", async () => {
    const { provider } = await started([record("zeta"), record("main"), record("alpha")]);

    expect(items(provider).map(({ item }) => item.label)).toEqual(["main", "alpha", "zeta"]);
  });

  it("keeps main first when the sort is name descending", async () => {
    const fake = fakeClient([record("zeta"), record("main"), record("alpha")]);
    const store = createVariantsStore({ loadClient: async () => fake.client, hasConfig: () => true });
    const provider = new VariantsTreeProvider(store, () => "name-desc");
    await store.start();

    expect(items(provider).map(({ item }) => item.label)).toEqual(["main", "zeta", "alpha"]);
  });

  it("orders by the given sort and keeps the UI server above the variants", async () => {
    const fake = fakeClient([
      record("old", { changedMs: 1 }),
      record("new", { changedMs: 5 }),
      record("main", {
        changedMs: 3,
        watches: { "variant-ui": { alive: true, url: "http://ui.vw.localhost:62100" } },
      }),
    ]);
    const store = createVariantsStore({ loadClient: async () => fake.client, hasConfig: () => true });
    const provider = new VariantsTreeProvider(store, () => "changed-desc");
    await store.start();

    expect(items(provider).map(({ item }) => item.label)).toEqual(["UI server", "main", "new", "old"]);
  });

  it("shows the mark with a dot while running and the mark alone when down", async () => {
    const mark = readFileSync(iconSources.markPath, "utf8");
    const { provider } = await started([record("a-watching", watching), record("b-up", up), record("c-down")]);
    const row = (label: string): vscode.TreeItem | undefined =>
      items(provider).find((entry) => entry.item.label === label)?.item;

    expect(iconSvg(row("a-watching")?.iconPath)).toBe(treeIconSvg({ mark }));
    expect(iconSvg(row("b-up")?.iconPath)).toBe(treeIconSvg({ mark }));
    expect(iconSvg(row("c-down")?.iconPath)).toBe(treeIconSvg({ mark }));
    expect(row("a-watching")?.label).toBe("a-watching");
    expect(dot(provider, "a-watching")?.badge).toBe("🟢");
    expect(dot(provider, "a-watching")?.color).toBeUndefined();
    expect(dot(provider, "b-up")?.badge).toBe("🟢");
    expect(dot(provider, "b-up")?.color).toBeUndefined();
    expect(row("c-down")?.resourceUri).toBeUndefined();
    expect(provider.provideFileDecoration(vscode.Uri.from({ scheme: "file", path: "/work" }))).toBeUndefined();
  });

  it("names the state in words in the tooltip, with mode, URL and worktree", async () => {
    const { provider } = await started([
      record("a-watching", {
        ...watching,
        url: "http://dead.example",
        worktree: "/work/_v-a-watching",
        watches: { fe: { alive: true, url: "http://a.vw.localhost:62100" } },
      }),
      record("b-up", up),
      record("c-down"),
      record("d-dirty", { implodeClean: false }),
    ]);

    const tip = (label: string): string =>
      String(items(provider).find((entry) => entry.item.label === label)?.item.tooltip);

    expect(tip("a-watching")).toContain("watching");
    expect(tip("a-watching")).toContain("Mode: watch");
    expect(tip("a-watching")).toContain("URL: http://a.vw.localhost:62100");
    expect(tip("a-watching")).toContain("Worktree: /work/_v-a-watching");
    expect(tip("a-watching")).toContain("Implode would succeed");
    expect(tip("b-up")).toContain("up");
    expect(tip("c-down")).toContain("down");
    expect(tip("d-dirty")).toContain("Implode would fail");
  });

  it("notes a stale record in the tooltip of a down variant", async () => {
    const { provider } = await started([record("demo", { mode: "watch", watches: { fe: { alive: false } } })]);

    expect(String(items(provider).find((entry) => entry.item.label === "demo")?.item.tooltip)).toContain("stale");
  });

  it("shows the uptime as description", async () => {
    const { provider } = await started([record("demo", { ...watching, uptimeSeconds: 3700 }), record("idle")]);

    const rows = items(provider);
    const demo = rows.find((entry) => entry.item.label === "demo");
    const idle = rows.find((entry) => entry.item.label === "idle");

    expect(demo?.item.description).toBe("1h 1m");
    expect(idle?.item.description).toBeUndefined();
  });

  it("shows a UI server item above the variants when main records a live variant-ui watch", async () => {
    const { provider } = await started([
      record("main", { watches: { "variant-ui": { alive: true, url: "http://ui.vw.localhost:62100", pid: 42 } } }),
      record("demo"),
    ]);

    const [server, main, demo] = items(provider);

    expect(server?.item.label).toBe("UI server");
    expect(server?.item.description).toBe("http://ui.vw.localhost:62100");
    expect(server?.item.contextValue).toBe("ui-server");
    expect(main?.item.label).toBe("main");
    expect(demo?.item.label).toBe("demo");
  });

  it("shows no UI server item without a live watch", async () => {
    const { provider } = await started([
      record("main", { watches: { "variant-ui": { alive: false, url: "http://ui.vw.localhost:62100" } } }),
    ]);

    expect(items(provider).map(({ item }) => item.label)).toEqual(["main"]);
  });

  it("does not count the UI server as a run of main", async () => {
    const { provider } = await started([
      record("main", { mode: "watch", watches: { "variant-ui": { alive: true, url: "http://ui" } } }),
    ]);

    const main = items(provider).find(({ item }) => item.label === "main");

    expect(String(main?.item.tooltip)).toContain("down");
  });

  it("lists nothing without a variants.yaml", async () => {
    const { provider, store } = await started([record("demo")], false);

    expect(items(provider)).toEqual([]);
    expect(store.status()).toBe("no-config");
  });

  it("shows a down main that cannot be imploded when the library returns no main", async () => {
    const { provider, store } = await started([record("demo")]);
    const labels = items(provider).map(({ item }) => item.label);
    const main = items(provider).find((entry) => entry.item.label === "main");

    expect(labels).toEqual(["main", "demo"]);
    expect(store.status()).toBe("ready");
    expect(String(main?.item.tooltip)).toContain("down");
    expect(String(main?.item.contextValue)).toContain("main");
    expect(String(main?.item.contextValue)).not.toContain("removable");
  });

  it("shows why the library failed to load, as the only item", async () => {
    const store = createVariantsStore({
      loadClient: async () => {
        throw new Error("The variant library could not be loaded: no node:sqlite");
      },
      hasConfig: () => true,
    });
    const provider = new VariantsTreeProvider(store);
    await store.start();

    const [only] = items(provider);

    expect(store.status()).toBe("error");
    expect(only?.item.label).toContain("no node:sqlite");
  });

  it("follows the state subscription without polling", async () => {
    const { provider, fake } = await started([record("demo")]);
    let fired = 0;
    provider.onDidChangeTreeData(() => {
      fired += 1;
    });

    fake.publish([record("demo", watching)]);

    expect(fired).toBe(1);
    expect(String(items(provider).find((entry) => entry.item.label === "demo")?.item.tooltip)).toContain("watching");
  });

  it("ends its subscription when disposed", async () => {
    const { fake, store } = await started();
    expect(fake.listeners.size).toBe(1);

    store.dispose();

    expect(fake.listeners.size).toBe(0);
  });

  it("marks an item that has an action running with a progress icon and no actions", async () => {
    const { provider, store } = await started([record("demo")]);
    let release: () => void = () => {};
    const running = store.run("demo", () => new Promise<void>((resolve) => (release = resolve)));

    const row = (): vscode.TreeItem | undefined => items(provider).find((entry) => entry.item.label === "demo")?.item;
    const during = row();
    release();
    await running;
    const after = row();

    expect((during?.iconPath as vscode.ThemeIcon).id).toBe("loading~spin");
    expect(during?.contextValue).toBe("variant pending");
    expect(after?.contextValue).not.toBe("variant pending");
  });

  it("shows a spinner and writes no icon file while confirming or busy", async () => {
    const storagePath = mkdtempSync(join(tmpdir(), "vw-tree-icons-"));
    const { provider, store } = await started([record("demo", { phase: "iterate", phaseEmoji: "🔨" })], true, {
      ...iconSources,
      storagePath,
    });
    const icon = (): vscode.TreeItem["iconPath"] =>
      items(provider).find((entry) => entry.item.label === "demo")?.item.iconPath;

    provider.hold("demo");
    expect((icon() as vscode.ThemeIcon).id).toBe("loading~spin");
    const duringHold = readdirSync(join(storagePath, "tree-icons")).map((name) =>
      readFileSync(join(storagePath, "tree-icons", name), "utf8"),
    );
    expect(duringHold.some((svg) => svg.includes("🔨"))).toBe(false);

    provider.release("demo");
    expect(iconSvg(icon())).toContain("🔨");
    const written = readdirSync(join(storagePath, "tree-icons"));

    let release: () => void = () => {};
    const running = store.run("demo", () => new Promise<void>((resolve) => (release = resolve)));
    expect((icon() as vscode.ThemeIcon).id).toBe("loading~spin");
    expect(readdirSync(join(storagePath, "tree-icons"))).toEqual(written);
    release();
    await running;
  });

  it("hides the circle while the row is confirming or busy", async () => {
    const { provider, store } = await started([record("demo", { phase: "iterate", phaseEmoji: "🔨", ...watching })]);
    const uri = vscode.Uri.from({ scheme: "variant-row", path: "/demo" });

    expect(dot(provider, "demo")?.badge).toBe("🟢");
    provider.hold("demo");
    expect(dot(provider, "demo")).toBeUndefined();
    expect(provider.provideFileDecoration(uri)).toBeUndefined();

    provider.release("demo");
    expect(dot(provider, "demo")?.badge).toBe("🟢");
    expect(dot(provider, "demo")?.color).toBeUndefined();

    let release: () => void = () => {};
    const running = store.run("demo", () => new Promise<void>((resolve) => (release = resolve)));
    expect(dot(provider, "demo")).toBeUndefined();
    release();
    await running;
    expect(dot(provider, "demo")?.badge).toBe("🟢");
  });

  it("sets context values the menus select on", async () => {
    const { provider } = await started([
      record("main"),
      record("demo", {
        ...up,
        log: "/work/_v-demo/variants.watch.log",
        url: "http://dead.example",
        watches: { fe: { alive: true, url: "http://demo" } },
      }),
    ]);

    const rows = items(provider);
    const demo = rows.find((entry) => entry.item.label === "demo");
    const main = rows.find((entry) => entry.item.label === "main");

    expect(demo?.item.contextValue).toBe("variant up removable clean has-log has-url");
    expect(main?.item.contextValue).toBe("variant down main dirty");
  });

  it("adds has-watch on a down row whose directory has a watch, and omits it otherwise", async () => {
    const withWatch = mkdtempSync(join(tmpdir(), "vw-has-watch-"));
    const without = mkdtempSync(join(tmpdir(), "vw-no-watch-"));
    writeFileSync(join(withWatch, "variants.yaml"), "variant:\n  watches:\n    app:\n      dir: .\n");
    writeFileSync(join(without, "variants.yaml"), "variant: {}\n");
    try {
      const { provider } = await started([
        record("demo", { worktree: withWatch }),
        record("other", { worktree: without }),
      ]);
      const rows = items(provider);
      const demo = rows.find((entry) => entry.item.label === "demo");
      const other = rows.find((entry) => entry.item.label === "other");

      expect(demo?.item.contextValue).toBe("variant down removable clean has-watch");
      expect(other?.item.contextValue).toBe("variant down removable clean");
    } finally {
      rmSync(withWatch, { recursive: true, force: true });
      rmSync(without, { recursive: true, force: true });
    }
  });

  it("hides a url whose watch is not running", async () => {
    const dead = "http://demo.vw.localhost:62100";
    const alive = "http://demo.vw.localhost:62060";
    const { provider } = await started([
      record("dead", { url: dead, watches: { fe: { alive: false, url: dead } } }),
      record("demo", {
        mode: "watch",
        url: dead,
        watches: {
          be: { alive: false, url: dead },
          fe: { alive: true, url: alive },
        },
      }),
    ]);
    const row = (label: string): vscode.TreeItem | undefined =>
      items(provider).find((entry) => entry.item.label === label)?.item;

    expect(row("dead")?.contextValue).not.toContain("has-url");
    expect(String(row("dead")?.tooltip)).toContain("URL: none");
    expect(String(row("dead")?.tooltip)).not.toContain(dead);
    expect(row("demo")?.contextValue).toContain("watching");
    expect(row("demo")?.contextValue).toContain("has-url");
    expect(String(row("demo")?.tooltip)).toContain(`URL: ${alive}`);
    expect(String(row("demo")?.tooltip)).not.toContain(dead);
  });

  it("lists Database unreachable first and drops it when contact returns", async () => {
    const message = "Cannot contact postgres database app at 127.0.0.1:5432";
    const { fake, provider } = await started([record("demo"), record("main")]);
    fake.publish([record("demo"), record("main")], { warning: message });

    const down = items(provider);
    const first = down[0]?.item;
    expect(down.map(({ item }) => item.label)).toEqual(["Database unreachable", "main", "demo"]);
    expect(String(first?.description)).toContain("app");
    expect(String(first?.description)).toContain("127.0.0.1");
    expect(String(first?.tooltip)).toBe(message);
    expect(String(first?.tooltip)).not.toContain("SELECT");
    expect((first?.iconPath as vscode.ThemeIcon).id).toBe("warning");

    fake.publish([record("demo"), record("main"), record("orphan")]);
    expect(items(provider).map(({ item }) => item.label)).not.toContain("Database unreachable");
  });
});
