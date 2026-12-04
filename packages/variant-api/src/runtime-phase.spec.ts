import { describe, expect, it } from "bun:test";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig, readRuntime } from "variant-config";
import { createVariantClient } from "./index.js";
import { runtimeOf } from "./operations/up.js";
import type { VariantRun } from "./run-context.js";

const withProject = async (run: (directory: string) => Promise<void>): Promise<void> => {
  const directory = realpathSync(mkdtempSync(join("/tmp", "variant-runtime-phase-")));
  try {
    writeFileSync(join(directory, "variants.yaml"), "db:\n  type: sqlite\n");
    await run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const clientOf = (directory: string) =>
  createVariantClient({
    config: loadConfig({ cwd: directory, env: {} }),
    cwd: directory,
    stateDir: join(directory, ".cache", "variants"),
    worktree: false,
  });

describe("the spec phase and the runtime state", () => {
  it("down keeps the phase and the chats while it clears the watches", () =>
    withProject(async (directory) => {
      const client = clientOf(directory);
      await client.chatPhase("demo", { phase: "pipeline", chatId: "c1" });

      await client.down("demo");

      expect(readRuntime(directory, {})).toMatchObject({
        slug: "demo",
        phase: "pipeline",
        chats: { cursor: [{ id: "c1", phase: "pipeline" }] },
      });
    }));

  it("the runtime that watch and up write carries the phase and the chats of the one before", () =>
    withProject(async (directory) => {
      const client = clientOf(directory);
      await client.chatPhase("demo", { phase: "iterate", chatId: "c1" });
      const run = {
        slug: "demo",
        worktree: directory,
        target: "demo",
        ports: {},
        urls: {},
      } as unknown as VariantRun;

      const runtime = runtimeOf(client.config(), run, "watch");

      expect(runtime).toMatchObject({ slug: "demo", mode: "watch", phase: "iterate" });
      expect(runtime.chats).toEqual({ cursor: [{ id: "c1", phase: "iterate" }] });
    }));
});
