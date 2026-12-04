import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "variant-config";
import { createVariantClient } from "../index.js";

const withProject = async (
  run: (
    directory: string,
    put: (path: string, content: string) => void,
    list: () => ReturnType<ReturnType<typeof createVariantClient>["list"]>,
  ) => Promise<void>,
): Promise<void> => {
  const directory = realpathSync(mkdtempSync(join("/tmp", "variant-list-")));
  const put = (path: string, content: string): void => {
    mkdirSync(join(directory, path, ".."), { recursive: true });
    writeFileSync(join(directory, path), content);
  };
  try {
    put("variants.yaml", "db:\n  type: sqlite\n");
    const list = () =>
      createVariantClient({
        config: loadConfig({ cwd: directory, env: {} }),
        cwd: directory,
        stateDir: join(directory, ".cache", "variants"),
        worktree: false,
      }).list();
    await run(directory, put, list);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const deadPid = (): number => spawnSync("true").pid;

describe("list with runtime facts", () => {
  it("merges the runtime file of a worktree into the record of its slug", () =>
    withProject(async (directory, put, list) => {
      put(
        "_v-demo/variants.local.yaml",
        [
          "runtime:",
          "  slug: demo",
          "  mode: watch",
          "  watches:",
          "    be: { port: 62061 }",
          "    fe: { port: 62060, url: 'http://demo.vw.localhost:62060' }",
          "",
        ].join("\n"),
      );

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record).toMatchObject({
        slug: "demo",
        worktree: join(directory, "_v-demo"),
        mode: "watch",
        url: "http://demo.vw.localhost:62060",
        watches: { be: { port: 62061 }, fe: { port: 62060, url: "http://demo.vw.localhost:62060" } },
      });
    }));

  it("does not take the url or uptime of main from the variant-ui server recorded in its runtime", () =>
    withProject(async (_directory, put, list) => {
      put(
        "variants.local.yaml",
        `runtime:\n  slug: main\n  watches:\n    variant-ui: { port: 62100, pid: ${process.pid}, url: 'http://ui.vw.localhost:62100' }\n`,
      );

      const main = (await list()).find((variant) => variant.slug === "main");

      expect(main?.watches?.["variant-ui"]).toMatchObject({
        port: 62100,
        url: "http://ui.vw.localhost:62100",
        alive: true,
      });
      expect(main?.url).toBeUndefined();
      expect(main?.uptimeSeconds).toBeUndefined();
    }));

  it("reports whether each recorded pid is alive", () =>
    withProject(async (_directory, put, list) => {
      put(
        "_v-demo/variants.local.yaml",
        `runtime:\n  slug: demo\n  watches:\n    fe: { pid: ${process.pid} }\n    be: { pid: ${deadPid()} }\n`,
      );

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record?.watches?.fe).toEqual({ pid: process.pid, alive: true, uptimeSeconds: expect.any(Number) });
      expect(record?.watches?.be?.alive).toBe(false);
    }));

  it("takes values from the state file before the runtime file", () =>
    withProject(async (directory, put, list) => {
      put(
        ".cache/variants/demo.yaml",
        `slug: demo\ntarget: ${join(directory, ".cache", "variants", "demo.sqlite")}\ntype: sqlite\nstatePath: ""\nworktree: /from/state\ncreatedAt: now\n`,
      );
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n  mode: up\n");

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record).toMatchObject({ worktree: "/from/state", mode: "up" });
    }));

  it("lists the main checkout's runtime under its own slug", () =>
    withProject(async (_directory, put, list) => {
      put("variants.local.yaml", "runtime:\n  slug: main\n  mode: watch\n");

      expect((await list()).find((variant) => variant.slug === "main")?.mode).toBe("watch");
    }));

  it("lists a database-only variant without directory, mode or URL", () =>
    withProject(async (directory, put, list) => {
      put(".cache/variants/orphan.sqlite", "");

      const record = (await list()).find((variant) => variant.slug === "orphan");

      expect(record).toBeDefined();
      expect(record?.target).toBe(join(directory, ".cache", "variants", "orphan.sqlite"));
      expect(record?.worktree).toBeUndefined();
      expect(record?.mode).toBeUndefined();
      expect(record?.url).toBeUndefined();
    }));

  it("lists a variant whose runtime file has an unknown key and warns", () =>
    withProject(async (directory, put) => {
      put("_v-bad/variants.local.yaml", "runtime:\n  nope: 1\n");
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n");
      const config = loadConfig({ cwd: directory, env: {} });
      const slugs = (
        await createVariantClient({
          config,
          cwd: directory,
          stateDir: join(directory, ".cache", "variants"),
          worktree: false,
        }).list()
      ).map((variant) => variant.slug);

      expect(slugs).toEqual(["bad", "demo"]);
      expect(config.warnings).toEqual([
        `${join(directory, "_v-bad", "variants.local.yaml")}: unknown key runtime.nope`,
      ]);
    }));

  it("reads createdMs from runtime.createdAt and changedMs from the later modification time", () =>
    withProject(async (directory, put, list) => {
      const variantDir = join(directory, "_v-demo");
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n  createdAt: 2026-03-01_09:30:00\n");
      const yaml = join(variantDir, "variants.local.yaml");
      const later = statSync(variantDir).mtimeMs + 60_000;
      utimesSync(yaml, later / 1000, later / 1000);

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record?.createdMs).toBe(new Date(2026, 2, 1, 9, 30, 0).getTime());
      expect(record?.changedMs).toBe(statSync(yaml).mtimeMs);
      expect(record?.changedMs).toBeGreaterThan(statSync(variantDir).mtimeMs);
    }));

  it("does not invent a main record when the library has none", () =>
    withProject(async (_directory, put, list) => {
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n");

      expect((await list()).map((variant) => variant.slug)).toEqual(["demo"]);
    }));

  it("uses the directory creation time when createdAt is missing", () =>
    withProject(async (directory, put, list) => {
      const variantDir = join(directory, "_v-demo");
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n");
      const yaml = join(variantDir, "variants.local.yaml");
      const later = statSync(variantDir).mtimeMs + 60_000;
      utimesSync(yaml, later / 1000, later / 1000);

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record?.createdMs).toBe(statSync(variantDir).birthtimeMs);
      expect(record?.changedMs).toBe(statSync(yaml).mtimeMs);
    }));

  it("uses the directory creation time when createdAt is ill-formed", () =>
    withProject(async (directory, put, list) => {
      const variantDir = join(directory, "_v-demo");
      mkdirSync(variantDir);
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n  createdAt: yesterday\n");
      put(
        ".cache/variants/demo.yaml",
        `slug: demo\ntarget: ${join(directory, ".cache", "variants", "demo.sqlite")}\ntype: sqlite\nstatePath: ""\nworktree: ${variantDir}\ncreatedAt: now\n`,
      );

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record).toBeDefined();
      expect(record?.createdMs).toBe(statSync(variantDir).birthtimeMs);
    }));

  it("reports changed as the directory modification time when that is the later of the two", () =>
    withProject(async (directory, put, list) => {
      const variantDir = join(directory, "_v-demo");
      put("_v-demo/variants.local.yaml", "runtime:\n  slug: demo\n");
      const later = statSync(join(variantDir, "variants.local.yaml")).mtimeMs + 60_000;
      utimesSync(variantDir, later / 1000, later / 1000);

      const record = (await list()).find((variant) => variant.slug === "demo");

      expect(record?.changedMs).toBe(statSync(variantDir).mtimeMs);
    }));

  it("uses the directory alone when variants.local.yaml is absent", () =>
    withProject(async (directory, put, list) => {
      const variantDir = join(directory, "_v-solo");
      mkdirSync(variantDir);
      put(
        ".cache/variants/solo.yaml",
        `slug: solo\ntarget: ${join(directory, ".cache", "variants", "solo.sqlite")}\ntype: sqlite\nstatePath: ""\nworktree: ${variantDir}\ncreatedAt: now\n`,
      );
      const dirStat = statSync(variantDir);

      const record = (await list()).find((variant) => variant.slug === "solo");

      expect(record?.createdMs).toBe(dirStat.birthtimeMs);
      expect(record?.changedMs).toBe(dirStat.mtimeMs);
    }));
});
