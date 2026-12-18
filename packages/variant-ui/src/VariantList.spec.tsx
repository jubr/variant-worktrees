import { afterEach, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { act } from "react";
import { App } from "./App.js";
import { createMemoryTransport } from "./memory-transport.js";
import type { Variant } from "./model.js";
import { TransportProvider } from "./transport-context.js";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const appVersion = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const renderList = (records: Variant[]) => {
  const transport = createMemoryTransport(records);
  render(
    <TransportProvider transport={transport}>
      <App />
    </TransportProvider>,
  );
  return transport;
};

const row = (slug: string): HTMLElement => screen.getByRole("listitem", { name: slug });
const iconOf = (element: HTMLElement): string[] =>
  [...element.querySelectorAll(".codicon")].flatMap((icon) => [...icon.classList].filter((name) => name !== "codicon"));

describe("variant rows", () => {
  it("shows a watching row with icon, label, URL and uptime", () => {
    renderList([
      {
        slug: "demo",
        mode: "watch",
        url: "http://demo.vw.localhost:62060",
        uptimeSeconds: 125,
        watches: { fe: { alive: true, url: "http://demo.vw.localhost:62060" } },
      },
    ]);

    const demo = row("demo");
    expect(within(demo).getByText("watching")).toBeTruthy();
    expect(iconOf(demo)).toContain("codicon-circle-filled");
    expect(within(demo).getByText("http://demo.vw.localhost:62060")).toBeTruthy();
    expect(within(demo).queryByRole("link")).toBeNull();
    expect(within(demo).getByText("2m 5s")).toBeTruthy();
  });

  it("shows an up row", () => {
    renderList([{ slug: "demo", mode: "up", watches: { fe: { alive: true } } }]);

    expect(within(row("demo")).getByText("up")).toBeTruthy();
    expect(iconOf(row("demo"))).toContain("codicon-arrow-up");
  });

  describe("the phase emoji", () => {
    it("begins the text of the row, followed by one space and the slug", () => {
      renderList([{ slug: "demo", phase: "iterate-done", phaseEmoji: "🧪" }]);

      expect(row("demo").textContent?.startsWith("🧪 demo")).toBe(true);
    });

    it("has the phase as its tooltip and is hidden from assistive technology", () => {
      renderList([{ slug: "demo", phase: "iterate-done", phaseEmoji: "🧪" }]);

      const emoji = within(row("demo")).getByText("🧪");

      expect(emoji.getAttribute("title")).toBe("iterate-done");
      expect(emoji.getAttribute("aria-hidden")).toBe("true");
    });

    it("leaves the accessible name of the row at the slug", () => {
      renderList([{ slug: "demo", phase: "iterate-done", phaseEmoji: "🧪" }]);

      expect(screen.getByRole("listitem", { name: "demo" })).toBeTruthy();
    });

    it("shows the slug alone for a variant without a phase", () => {
      renderList([{ slug: "demo" }]);

      expect(row("demo").textContent?.startsWith("demo")).toBe(true);
      expect(row("demo").querySelector(".phase")).toBeNull();
    });

    it("shows the new emoji when the host delivers a new set", () => {
      const transport = renderList([{ slug: "demo", phase: "start", phaseEmoji: "▶️" }]);

      act(() => transport.host.publish([{ slug: "demo", phase: "iterate", phaseEmoji: "🔨" }]));

      expect(row("demo").textContent?.startsWith("🔨 demo")).toBe(true);
      expect(within(row("demo")).queryByText("▶️")).toBeNull();
    });

    it("leaves the order of the rows to the slugs", () => {
      renderList([
        { slug: "zeta", phase: "pipeline-done", phaseEmoji: "🟢" },
        { slug: "alpha", phase: "iterate", phaseEmoji: "🔨" },
      ]);

      expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("data-slug"))).toEqual(["alpha", "zeta"]);
    });
  });

  it("shows the schemas of a multi variant on its row", () => {
    renderList([{ slug: "demo", schemas: ["v_demo-east", "v_demo-west"] }]);

    expect(within(row("demo")).getByText("v_demo-east, v_demo-west")).toBeTruthy();
  });

  it("lays the row out as name, state, buttons, then url", () => {
    renderList([
      {
        slug: "demo",
        mode: "watch",
        url: "http://demo.vw.localhost:62061",
        uptimeSeconds: 125,
        schemas: ["v_demo"],
        watches: {
          be: { alive: false, url: "http://demo.vw.localhost:62061" },
          fe: { alive: true, url: "http://demo.vw.localhost:62060" },
        },
      },
      { slug: "main", watches: { fe: { alive: false, url: "http://dead.example" } } },
    ]);

    const demo = row("demo");
    expect([...demo.children].map((child) => child.className.split(" ")[0])).toEqual([
      "name",
      "state",
      "controls",
      "url",
    ]);
    expect(demo.querySelector(".url")?.textContent).toBe("http://demo.vw.localhost:62060");
    expect(demo.querySelector(".state .uptime")?.textContent).toBe("2m 5s");
    expect(demo.querySelector(".name .schemas")?.textContent).toBe("v_demo");
    expect(within(demo).queryByRole("link")).toBeNull();

    const main = row("main");
    expect(main.querySelector(".url")?.textContent).toBe("‒");
    expect(main.querySelector(".implode-slot")).toBeTruthy();
    expect(within(main).queryByRole("button", { name: /Implode/ })).toBeNull();
    expect(within(demo).getByRole("button", { name: /Implode demo/ })).toBeTruthy();
  });

  it("shows a down row without a URL", () => {
    renderList([{ slug: "demo" }]);

    expect(within(row("demo")).getByText("down")).toBeTruthy();
    expect(iconOf(row("demo"))).toContain("codicon-circle-outline");
    expect(within(row("demo")).queryByRole("link")).toBeNull();
  });

  it("shows a record whose processes are all dead as down and stale", () => {
    renderList([{ slug: "demo", mode: "watch", watches: { fe: { alive: false } } }]);

    expect(within(row("demo")).getByText("down")).toBeTruthy();
    expect(within(row("demo")).getByText(/stale/)).toBeTruthy();
  });

  it("tells the three states apart by icon and label, not by colour alone", () => {
    renderList([
      { slug: "a", mode: "watch", watches: { fe: { alive: true } } },
      { slug: "b", mode: "up", watches: { fe: { alive: true } } },
      { slug: "c" },
    ]);

    const icons = ["a", "b", "c"].map((slug) => iconOf(row(slug)).join(" "));
    expect(new Set(icons).size).toBe(3);
    expect(["a", "b", "c"].map((slug) => within(row(slug)).getByTestId("state").textContent)).toEqual([
      "watching",
      "up",
      "down",
    ]);
  });

  it("lists variants by slug ascending when the host reports no other sort", () => {
    renderList([{ slug: "zeta" }, { slug: "main" }, { slug: "alpha" }]);

    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("data-slug"))).toEqual([
      "main",
      "alpha",
      "zeta",
    ]);
  });

  it("reorders when the host changes the sort and keeps the UI server first", () => {
    const transport = renderList([
      { slug: "old", changedMs: 1 },
      {
        slug: "main",
        changedMs: 3,
        watches: { "variant-ui": { alive: true, url: "http://ui.vw.localhost:62100" } },
      },
      { slug: "new", changedMs: 5 },
    ]);

    act(() => transport.host.setSort("changed-desc"));

    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("data-slug") ?? "ui-server")).toEqual([
      "ui-server",
      "main",
      "new",
      "old",
    ]);
  });

  it("does not invent a main row", () => {
    renderList([{ slug: "zeta" }, { slug: "alpha" }]);

    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("data-slug"))).toEqual(["alpha", "zeta"]);
    expect(screen.queryByRole("listitem", { name: "main" })).toBeNull();
  });

  it("shows initials for a collapsed row", () => {
    renderList([{ slug: "vscode-tree-settings" }, { slug: "main" }, { slug: "moreStuff" }, { slug: "___" }]);

    fireEvent.click(screen.getByRole("button", { name: "Collapse variants" }));

    const initials = (slug: string): string => row(slug).querySelector(".slug")?.textContent ?? "";
    expect(initials("vscode-tree-settings")).toBe("vts");
    expect(initials("main")).toBe("m");
    expect(initials("moreStuff")).toBe("ms");
    expect(initials("___")).toBe("app");
  });

  it("shows the product icon and collapses to the mini icon at the minimum width", () => {
    renderList([{ slug: "demo" }]);

    const pane = screen.getByRole("region", { name: "Variants" });
    expect(pane.querySelector("img")?.getAttribute("src")).toContain("favicon-32");
    expect(pane.textContent).toContain(appVersion);
    fireEvent.click(screen.getByRole("button", { name: "Collapse variants" }));
    expect(screen.getByRole("button", { name: "Expand variants" })).toBeTruthy();
    const mini = pane.querySelector("svg.mini-icon");
    expect(mini?.innerHTML).toContain("currentColor");
    expect(pane.querySelector("img")).toBeNull();
    expect(pane.textContent).not.toContain(appVersion);
    expect(pane.style.width).toBe("min-content");

    fireEvent.click(screen.getByRole("button", { name: "Expand variants" }));
    expect(screen.getByRole("region", { name: "Variants" }).textContent).toContain(appVersion);
    expect([...row("demo").children].map((child) => child.className.split(" ")[0])).toEqual([
      "name",
      "state",
      "controls",
      "url",
    ]);
  });

  it("keeps the phase emoji and shows initials when collapsed", () => {
    renderList([{ slug: "vscode-tree-settings", phase: "iterate", phaseEmoji: "🧪" }]);

    fireEvent.click(screen.getByRole("button", { name: "Collapse variants" }));

    const item = row("vscode-tree-settings");
    expect(item.textContent).toContain("🧪");
    expect(item.textContent).toContain("vts");
    expect(item.textContent).not.toContain("vscode-tree-settings");
  });

  it("opens the frame from a collapsed running row and not from a down row", () => {
    const transport = renderList([
      {
        slug: "demo",
        mode: "watch",
        watches: { fe: { alive: true, url: "http://demo.vw.localhost:62060" } },
      },
      {
        slug: "other",
        mode: "up",
        watches: { fe: { alive: true, url: "http://other.vw.localhost:62061" } },
      },
      { slug: "idle" },
    ]);
    const href = window.location.href;

    fireEvent.click(screen.getByRole("button", { name: "Collapse variants" }));

    expect((row("demo").querySelector(".slug") as HTMLElement | null)?.style.textDecoration).toContain("underline");
    expect((row("other").querySelector(".slug") as HTMLElement | null)?.style.textDecoration).toContain("underline");
    expect((row("idle").querySelector(".slug") as HTMLElement | null)?.style.textDecoration ?? "").not.toContain(
      "underline",
    );
    fireEvent.click(row("idle"));
    expect(document.querySelector("iframe")).toBeNull();

    fireEvent.click(row("demo"));
    expect(document.querySelector("iframe")?.getAttribute("src")).toBe("http://demo.vw.localhost:62060");
    expect(document.querySelector("iframe")?.getAttribute("title")).toContain("demo");
    expect(window.location.href).toBe(href);
    act(() => transport.host.appendLog("demo", "ready\n"));
    expect(screen.getByRole("log").textContent).toContain("ready");
  });

  it("loads an expanded url in the frame without leaving the page", () => {
    const transport = renderList([
      {
        slug: "demo",
        mode: "watch",
        watches: { fe: { alive: true, url: "http://demo.vw.localhost:62060" } },
      },
      {
        slug: "other",
        mode: "watch",
        watches: { fe: { alive: true, url: "http://other.vw.localhost:62061" } },
      },
    ]);
    const href = window.location.href;

    expect(document.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "http://demo.vw.localhost:62060" }));
    expect(document.querySelector("iframe")?.getAttribute("src")).toBe("http://demo.vw.localhost:62060");
    expect(window.location.href).toBe(href);

    fireEvent.click(screen.getByRole("button", { name: "http://other.vw.localhost:62061" }));
    const frame = document.querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe("http://other.vw.localhost:62061");
    expect(frame?.getAttribute("title")).toContain("other");
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
    act(() => transport.host.appendLog("other", "\u001b[32mready\u001b[0m\n"));
    const ready = screen.getByText("ready");
    expect(ready.style.color).toBe("green");
    expect(screen.getByRole("log").textContent).not.toContain("\u001b");
  });

  it("filters the log without stopping the follow, and keeps a scroll position away from the end", async () => {
    const transport = renderList([
      {
        slug: "demo",
        log: "/work/_v-demo/variants.watch.log",
        mode: "watch",
        watches: { fe: { alive: true, url: "http://demo.vw.localhost:62060" } },
      },
    ]);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Show output of demo" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(transport.host.received).toEqual([{ action: "showOutput", slug: "demo" }]);
    act(() => transport.host.appendLog("demo", "listening\nerror: port\n"));

    const log = screen.getByRole("log");
    fireEvent.change(screen.getByRole("textbox", { name: "Filter log" }), { target: { value: "ERR" } });
    expect(log.textContent).toContain("error: port");
    expect(log.textContent).not.toContain("listening");
    fireEvent.change(screen.getByRole("textbox", { name: "Filter log" }), { target: { value: "" } });
    expect(log.textContent).toContain("listening");
    expect(log.textContent).toContain("error: port");

    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 500 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 100 });
    log.scrollTop = 0;
    fireEvent.scroll(log);
    act(() => transport.host.appendLog("demo", "later\n"));
    expect(log.scrollTop).toBe(0);
    expect(log.textContent).toContain("later");
  });

  it("moves the grippers by pointer and by keyboard", () => {
    renderList([{ slug: "demo" }]);

    const pane = screen.getByRole("region", { name: "Variants" });
    const listGrip = screen.getByRole("separator", { name: "Resize variants list" });
    const splitGrip = screen.getByRole("separator", { name: "Resize content and log" });
    const start = Number.parseFloat(pane.style.width);
    fireEvent.pointerDown(listGrip, { clientX: 0 });
    fireEvent.pointerMove(listGrip, { clientX: 40 });
    fireEvent.pointerUp(listGrip);
    expect(Number.parseFloat(pane.style.width)).toBe(start + 40);
    fireEvent.keyDown(listGrip, { key: "ArrowLeft" });
    expect(Number.parseFloat(pane.style.width)).toBe(start + 40 - 16);

    const stack = document.querySelector(".stack") as HTMLElement;
    Object.defineProperty(stack, "clientHeight", { configurable: true, value: 200 });
    const content = document.querySelector(".content") as HTMLElement;
    fireEvent.pointerDown(splitGrip, { clientY: 0 });
    fireEvent.pointerMove(splitGrip, { clientY: 20 });
    fireEvent.pointerUp(splitGrip);
    expect(content.style.flexBasis).toBe("60%");
    fireEvent.keyDown(splitGrip, { key: "ArrowDown" });
    expect(content.style.flexBasis).toBe("65%");
  });

  it("keeps resizing after the pointer leaves the gripper until release", () => {
    renderList([{ slug: "demo" }]);

    const pane = screen.getByRole("region", { name: "Variants" });
    const listGrip = screen.getByRole("separator", { name: "Resize variants list" });
    const start = Number.parseFloat(pane.style.width);
    let captured: number | undefined;
    listGrip.setPointerCapture = (id: number) => {
      captured = id;
    };
    fireEvent.pointerDown(listGrip, { clientX: 10, pointerId: 4 });
    expect(captured).toBe(4);
    fireEvent.pointerMove(document.body, { clientX: 50, pointerId: 4 });
    expect(Number.parseFloat(pane.style.width)).toBe(start + 40);
    expect(document.querySelector(".drag-cover")).not.toBeNull();
    fireEvent.pointerUp(document.body, { pointerId: 4 });
    fireEvent.pointerMove(document.body, { clientX: 90, pointerId: 4 });
    expect(Number.parseFloat(pane.style.width)).toBe(start + 40);
    expect(document.querySelector(".drag-cover")).toBeNull();

    const stack = document.querySelector(".stack") as HTMLElement;
    Object.defineProperty(stack, "clientHeight", { configurable: true, value: 200 });
    const content = document.querySelector(".content") as HTMLElement;
    const splitGrip = screen.getByRole("separator", { name: "Resize content and log" });
    fireEvent.pointerDown(splitGrip, { clientY: 0, pointerId: 5 });
    fireEvent.pointerMove(document.body, { clientY: 20, pointerId: 5 });
    expect(content.style.flexBasis).toBe("60%");
    expect(document.querySelector(".drag-cover")?.getAttribute("data-kind")).toBe("split");
    fireEvent.pointerUp(document.body, { pointerId: 5 });
  });

  it("restores the list width, collapse and split, and uses 90/10 for one filled pane", async () => {
    localStorage.setItem("variant-ui.leftWidth", "420");
    localStorage.setItem("variant-ui.leftCollapsed", "yes");
    localStorage.setItem("variant-ui.split", "0.4");
    const transport = renderList([
      {
        slug: "demo",
        log: "/work/_v-demo/variants.watch.log",
        mode: "watch",
        watches: { fe: { alive: true, url: "http://demo.vw.localhost:62060" } },
      },
    ]);

    expect(screen.getByRole("button", { name: "Expand variants" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expand variants" }));
    const pane = screen.getByRole("region", { name: "Variants" });
    expect(pane.style.width).toBe("420px");
    expect((document.querySelector(".content") as HTMLElement).style.flexBasis).toBe("40%");

    fireEvent.click(screen.getByRole("button", { name: "http://demo.vw.localhost:62060" }));
    expect((document.querySelector(".content") as HTMLElement).style.flexBasis).toBe("90%");
    expect((document.querySelector(".log-pane") as HTMLElement).style.flexBasis).toBe("10%");
    expect(localStorage.getItem("variant-ui.split")).toBe("0.4");

    act(() => transport.host.appendLog("demo", "listening\n"));
    expect((document.querySelector(".content") as HTMLElement).style.flexBasis).toBe("40%");

    cleanup();
    localStorage.setItem("variant-ui.split", "0.4");
    const logOnly = renderList([{ slug: "demo", log: "/work/_v-demo/variants.watch.log" }]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Show output of demo" }));
    });
    act(() => logOnly.host.appendLog("demo", "listening\n"));
    expect((document.querySelector(".content") as HTMLElement).style.flexBasis).toBe("10%");
    expect((document.querySelector(".log-pane") as HTMLElement).style.flexBasis).toBe("90%");
  });

  it("keeps the expanded width when the list collapses", () => {
    renderList([{ slug: "demo" }]);

    const pane = screen.getByRole("region", { name: "Variants" });
    const listGrip = screen.getByRole("separator", { name: "Resize variants list" });
    fireEvent.pointerDown(listGrip, { clientX: 0 });
    fireEvent.pointerMove(listGrip, { clientX: 80 });
    fireEvent.pointerUp(listGrip);
    const widened = pane.style.width;
    fireEvent.click(screen.getByRole("button", { name: "Collapse variants" }));
    expect(pane.style.width).toBe("min-content");
    expect(localStorage.getItem("variant-ui.leftWidth")).toBe(String(Number.parseFloat(widened)));
    expect(localStorage.getItem("variant-ui.leftCollapsed")).toBe("yes");

    cleanup();
    renderList([{ slug: "demo" }]);
    expect(screen.getByRole("button", { name: "Expand variants" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expand variants" }));
    expect(screen.getByRole("region", { name: "Variants" }).style.width).toBe(widened);
  });

  it("keeps the defaults when storage throws", () => {
    const storage = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem() {
          throw new Error("denied");
        },
        setItem() {
          throw new Error("denied");
        },
        removeItem() {},
        clear() {},
        key() {
          return null;
        },
        length: 0,
      },
    });
    try {
      renderList([{ slug: "demo" }]);
      expect(screen.getByRole("button", { name: "Collapse variants" })).toBeTruthy();
      expect((document.querySelector(".content") as HTMLElement).style.flexBasis).toBe("50%");
      const listGrip = screen.getByRole("separator", { name: "Resize variants list" });
      fireEvent.pointerDown(listGrip, { clientX: 0 });
      fireEvent.pointerMove(listGrip, { clientX: 24 });
      expect(screen.getByRole("region", { name: "Variants" })).toBeTruthy();
    } finally {
      Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
    }
  });

  it("shows an empty state naming variant create when there are no records", () => {
    renderList([]);

    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText(/variant create/)).toBeTruthy();
  });
});
