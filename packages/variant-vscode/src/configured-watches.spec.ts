import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { directoryHasWatches } from "./configured-watches.ts";

const project = (): { dir: string; put: (name: string, text: string) => void } => {
  const dir = mkdtempSync(join(tmpdir(), "vw-watches-"));
  return {
    dir,
    put: (name, text) => writeFileSync(join(dir, name), text),
  };
};

describe("directoryHasWatches", () => {
  it("is false when variants.yaml lists no watches and the project has none", () => {
    const folder = project();
    folder.put("variants.yaml", "variant: {}\n");
    try {
      expect(directoryHasWatches(folder.dir)).toBe(false);
    } finally {
      rmSync(folder.dir, { recursive: true, force: true });
    }
  });

  it("is true when variants.yaml lists a watch", () => {
    const folder = project();
    folder.put("variants.yaml", "variant:\n  watches:\n    app:\n      dir: .\n");
    try {
      expect(directoryHasWatches(folder.dir)).toBe(true);
    } finally {
      rmSync(folder.dir, { recursive: true, force: true });
    }
  });

  it("is true when a Vite app would be started and the file lists no watches", () => {
    const folder = project();
    folder.put("variants.yaml", "variant: {}\n");
    mkdirSync(join(folder.dir, "web"));
    folder.put("web/vite.config.ts", "export default {}\n");
    try {
      expect(directoryHasWatches(folder.dir)).toBe(true);
    } finally {
      rmSync(folder.dir, { recursive: true, force: true });
    }
  });

  it("is false for a package script watch that runtime detection does not start", () => {
    const folder = project();
    folder.put("variants.yaml", "variant: {}\n");
    folder.put("package.json", JSON.stringify({ scripts: { watch: "echo app", "test:watch": "echo test" } }));
    try {
      expect(directoryHasWatches(folder.dir)).toBe(false);
    } finally {
      rmSync(folder.dir, { recursive: true, force: true });
    }
  });

  it("reads a watch added to variants.yaml after the first check", () => {
    const folder = project();
    folder.put("variants.yaml", "variant: {}\n");
    try {
      expect(directoryHasWatches(folder.dir)).toBe(false);
      folder.put("variants.yaml", "variant:\n  watches:\n    app:\n      dir: .\n");
      expect(directoryHasWatches(folder.dir)).toBe(true);
    } finally {
      rmSync(folder.dir, { recursive: true, force: true });
    }
  });
});
