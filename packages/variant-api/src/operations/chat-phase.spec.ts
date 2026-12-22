import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig, readRuntime } from "variant-config";
import { createVariantClient } from "../index.js";

type Client = ReturnType<typeof createVariantClient>;

interface Project {
  directory: string;
  client: (options?: { worktree?: boolean }) => Client;
  stateFile: string;
}

const withProject = async (run: (project: Project) => Promise<void>, yaml = "db:\n  type: sqlite\n"): Promise<void> => {
  const directory = realpathSync(mkdtempSync(join("/tmp", "variant-chat-phase-")));
  try {
    writeFileSync(join(directory, "variants.yaml"), yaml);
    await run({
      directory,
      stateFile: join(directory, ".cache", "variant", "state.yaml"),
      client: ({ worktree = false } = {}) =>
        createVariantClient({
          config: loadConfig({ cwd: directory, env: {} }),
          cwd: directory,
          stateDir: join(directory, ".cache", "variants"),
          worktree,
        }),
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

describe("client.chatPhase", () => {
  it("records the first phase of a variant and the chat that reported it", () =>
    withProject(async ({ client, directory }) => {
      const result = await client().chatPhase("demo", { phase: "start", chatId: "c1" });

      expect(readRuntime(directory, {})).toMatchObject({
        slug: "demo",
        phase: "start",
        chats: { cursor: [{ id: "c1", phase: "start" }] },
      });
      expect(result).toMatchObject({
        slug: "demo",
        reported: "start",
        phase: "start",
        phaseEmoji: "▶️",
        changed: true,
        chat: { id: "c1" },
      });
      expect(result.previous).toBeUndefined();
    }));

  it("keeps the highest phase when a lower one is reported, and still moves the chat to the front", () =>
    withProject(async ({ client, directory }) => {
      await client().chatPhase("demo", { phase: "iterate-done", chatId: "c1" });

      const result = await client().chatPhase("demo", { phase: "start", chatId: "c2" });

      expect(readRuntime(directory, {})).toMatchObject({
        phase: "iterate-done",
        chats: {
          cursor: [
            { id: "c2", phase: "start" },
            { id: "c1", phase: "iterate-done" },
          ],
        },
      });
      expect(result).toMatchObject({ previous: "iterate-done", phase: "iterate-done", changed: false });
    }));

  it("lists the most recently reporting chat first and each chat once, with its own highest phase", () =>
    withProject(async ({ client, directory }) => {
      await client().chatPhase("demo", { phase: "start", chatId: "c1" });
      await client().chatPhase("demo", { phase: "start", chatId: "c2" });
      await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
      await client().chatPhase("demo", { phase: "start-done", chatId: "c1" });

      expect(readRuntime(directory, {})?.chats?.cursor).toEqual([
        { id: "c1", phase: "iterate" },
        { id: "c2", phase: "start" },
      ]);
    }));

  it("falls back to the chat at the front of the list when no chat id is given", () =>
    withProject(async ({ client, directory }) => {
      await client().chatPhase("demo", { phase: "start", chatId: "c1" });
      await client().chatPhase("demo", { phase: "start", chatId: "c2" });

      const result = await client().chatPhase("demo", { phase: "iterate" });

      expect(readRuntime(directory, {})?.chats?.cursor).toEqual([
        { id: "c2", phase: "iterate" },
        { id: "c1", phase: "start" },
      ]);
      expect(result.chat).toEqual({ id: "c2" });
    }));

  it("treats an empty chat id as no chat id", () =>
    withProject(async ({ client, directory }) => {
      await client().chatPhase("demo", { phase: "start", chatId: "c1" });

      await client().chatPhase("demo", { phase: "iterate", chatId: "" });

      expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c1", phase: "iterate" }]);
    }));

  it("changes only the phase when no chat id is given and no chat reported before", () =>
    withProject(async ({ client, directory }) => {
      const result = await client().chatPhase("demo", { phase: "start" });

      const runtime = readRuntime(directory, {});
      expect(runtime?.phase).toBe("start");
      expect(runtime?.chats).toBeUndefined();
      expect(result.chat).toBeUndefined();
    }));

  it("fails naming an unknown phase and writes nothing", () =>
    withProject(async ({ client, directory }) => {
      await expect(client().chatPhase("demo", { phase: "finished" as never, chatId: "c1" })).rejects.toThrow(
        /finished.*start-done/s,
      );

      expect(readRuntime(directory, {})).toBeUndefined();
    }));

  it("fails naming the slug when the variant has no worktree and writes nothing", () =>
    withProject(async ({ client, directory }) => {
      await expect(client({ worktree: true }).chatPhase("ghost", { phase: "start", chatId: "c1" })).rejects.toThrow(
        /ghost/,
      );

      expect(readRuntime(directory, {})).toBeUndefined();
    }));

  it("leaves the modification time of state.yaml alone when a repeat changes nothing", () =>
    withProject(async ({ client, stateFile }) => {
      await client().chatPhase("demo", { phase: "start", chatId: "c1" });
      const first = statSync(stateFile).mtimeMs;
      await new Promise((resolve) => setTimeout(resolve, 20));

      await client().chatPhase("demo", { phase: "start", chatId: "c1" });

      expect(statSync(stateFile).mtimeMs).toBe(first);
    }));

  describe("the editor hook", () => {
    const hook = () => {
      const calls: { chatId: string; emoji: string }[] = [];
      return {
        calls,
        answering:
          (title?: string) =>
          async (chatId: string, emoji: string): Promise<{ title?: string }> => {
            calls.push({ chatId, emoji });
            return title === undefined ? {} : { title };
          },
      };
    };

    it("is asked once with the chat and the emoji when the phase raises the state, and its title is stored", () =>
      withProject(async ({ client, directory }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        const result = await client().chatPhase("demo", {
          phase: "start-done",
          chatId: "c1",
          setEmoji: answering("⏯️ demo"),
        });

        expect(calls).toEqual([{ chatId: "c1", emoji: "⏯️" }]);
        expect(result.emoji).toEqual({ status: "set" });
        expect(result.chat).toEqual({ id: "c1", title: "⏯️ demo" });
        expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c1", title: "⏯️ demo", phase: "start-done" }]);
      }));

    it("is not asked when the reported phase is below the chat's phase", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });

        const result = await client().chatPhase("demo", { phase: "start", chatId: "c1", setEmoji: answering() });

        expect(calls).toEqual([]);
        expect(result.emoji).toEqual({ status: "skipped" });
      }));

    it("asks for the chat's emoji when the reported phase lands and the variant phase does not rise", () =>
      withProject(async ({ client, directory }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "pipeline", chatId: "c1" });
        await client().chatPhase("demo", { phase: "iterate", chatId: "c2", title: "🔨 variant-bootstrap" });

        const result = await client().chatPhase("demo", {
          phase: "pipeline",
          chatId: "c2",
          setEmoji: answering("🚦 variant-bootstrap"),
        });

        expect(calls).toEqual([{ chatId: "c2", emoji: "🚦" }]);
        expect(result.changed).toBe(false);
        expect(result.emoji).toEqual({ status: "set" });
        expect(readRuntime(directory, {})?.chats?.cursor?.find((chat) => chat.id === "c2")).toEqual({
          id: "c2",
          title: "🚦 variant-bootstrap",
          phase: "pipeline",
        });
      }));

    it("is not asked without a chat", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();

        const result = await client().chatPhase("demo", { phase: "start", setEmoji: answering() });

        expect(calls).toEqual([]);
        expect(result.emoji).toEqual({ status: "skipped" });
      }));

    it("is asked for the fallback chat when no chat id is given", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        await client().chatPhase("demo", { phase: "iterate", setEmoji: answering() });

        expect(calls).toEqual([{ chatId: "c1", emoji: "🔨" }]);
      }));

    it("leaves the phase recorded and reports the reason when the hook rejects", () =>
      withProject(async ({ client, directory }) => {
        const result = await client().chatPhase("demo", {
          phase: "start",
          chatId: "c1",
          setEmoji: async () => {
            throw new Error("no editor");
          },
        });

        expect(result.emoji).toEqual({ status: "failed", reason: "no editor" });
        expect(result.changed).toBe(true);
        expect(readRuntime(directory, {})).toMatchObject({ phase: "start", chats: { cursor: [{ id: "c1" }] } });
      }));

    it("stores the title of the caller when the hook gives none", () =>
      withProject(async ({ client, directory }) => {
        const { answering } = hook();

        await client().chatPhase("demo", { phase: "start", chatId: "c1", title: "demo", setEmoji: answering() });

        expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c1", title: "demo", phase: "start" }]);
      }));

    it("prefers the title of the hook over the one of the caller", () =>
      withProject(async ({ client, directory }) => {
        const { answering } = hook();

        await client().chatPhase("demo", {
          phase: "start",
          chatId: "c1",
          title: "demo",
          setEmoji: answering("▶️ demo"),
        });

        expect(readRuntime(directory, {})?.chats?.cursor).toEqual([{ id: "c1", title: "▶️ demo", phase: "start" }]);
      }));

    it("asks the hook for the quiet mark on the earlier Cursor chat after wrapup-done", () =>
      withProject(async ({ client, directory }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1", title: "🔨 demo" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2", title: "📦 demo2" });

        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c2", setEmoji: answering() });

        expect(calls).toEqual([
          { chatId: "c2", emoji: "🎁" },
          { chatId: "c1", emoji: "✔️" },
        ]);
        expect(readRuntime(directory, {})?.phase).toBe("wrapup-done");
        expect(readRuntime(directory, {})?.chats?.cursor?.find((chat) => chat.id === "c1")?.phase).toBe("iterate");
        expect((await client().list())[0]?.phaseEmoji).toBe("🎁");
      }));

    it("asks the hook for the quiet mark on a listed Claude Code session after wrapup-done", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "s1", editor: "claudeCode" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c1" });

        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c1", setEmoji: answering() });

        expect(calls).toEqual([
          { chatId: "c1", emoji: "🎁" },
          { chatId: "s1", emoji: "✔️" },
        ]);
      }));

    it("does not quiet the only chat of wrapup-done", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();

        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c1", setEmoji: answering() });

        expect(calls).toEqual([{ chatId: "c1", emoji: "🎁" }]);
      }));

    it("keeps the fallback chat as the present and quiets the others", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        await client().chatPhase("demo", { phase: "wrapup-done", setEmoji: answering() });

        expect(calls).toEqual([
          { chatId: "c2", emoji: "🎁" },
          { chatId: "c1", emoji: "✔️" },
        ]);
      }));

    it("does not quiet earlier chats when titleEmoji is ignore", () =>
      withProject(async ({ client, directory }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        const result = await client().chatPhase("demo", {
          phase: "wrapup-done",
          chatId: "c2",
          setEmoji: answering(),
        });

        expect(calls).toEqual([]);
        expect(result.emoji).toEqual({ status: "skipped" });
        expect(readRuntime(directory, {})?.phase).toBe("wrapup-done");
        expect(readRuntime(directory, {})?.chats?.cursor?.map((chat) => chat.id)).toEqual(["c2", "c1"]);
      }, "db:\n  type: sqlite\nvariant:\n  phase:\n    titleEmoji: ignore\n"));

    it("still marks the reporting chat and leaves earlier titles when finalEmoji is ignore", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c2", setEmoji: answering() });

        expect(calls).toEqual([{ chatId: "c2", emoji: "🎁" }]);
      }, "db:\n  type: sqlite\nvariant:\n  phase:\n    finalEmoji: ignore\n"));

    it("quiets earlier chats with the configured emoji.final", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c2", setEmoji: answering() });

        expect(calls).toEqual([
          { chatId: "c2", emoji: "🎁" },
          { chatId: "c1", emoji: "☑️" },
        ]);
      }, 'db:\n  type: sqlite\nvariant:\n  phase:\n    emoji:\n      final: "☑️"\n'));

    it("stores the title the hook answers for a quieted chat", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1", title: "🔨 demo" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        await client().chatPhase("demo", {
          phase: "wrapup-done",
          chatId: "c2",
          setEmoji: async (chatId, emoji) => ({ title: `${emoji} ${chatId === "c1" ? "demo" : "demo2"}` }),
        });

        expect(readRuntime(directory, {})?.chats?.cursor?.find((chat) => chat.id === "c1")).toEqual({
          id: "c1",
          title: "✔️ demo",
          phase: "iterate",
        });
      }));

    it("keeps wrapup-done and the reporting title when quieting an earlier chat fails", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        const result = await client().chatPhase("demo", {
          phase: "wrapup-done",
          chatId: "c2",
          setEmoji: async (chatId, emoji) => {
            if (chatId === "c1") {
              throw new Error("no editor");
            }
            return { title: `${emoji} demo2` };
          },
        });

        expect(result.emoji).toEqual({ status: "set" });
        expect(readRuntime(directory, {})?.phase).toBe("wrapup-done");
        expect(readRuntime(directory, {})?.chats?.cursor?.find((chat) => chat.id === "c2")?.title).toBe("🎁 demo2");
      }));

    it("does not quiet earlier chats for a phase other than wrapup-done", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "pipeline", chatId: "c2" });

        await client().chatPhase("demo", { phase: "pipeline-done", chatId: "c2", setEmoji: answering() });

        expect(calls).toEqual([{ chatId: "c2", emoji: "🟢" }]);
      }));

    it("quiets the previous wrapup-done chat when a later chat reports wrapup-done", () =>
      withProject(async ({ client }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c2", title: "🎁 demo2" });

        await client().chatPhase("demo", { phase: "wrapup-done", chatId: "c3", setEmoji: answering() });

        expect(calls).toEqual([
          { chatId: "c3", emoji: "🎁" },
          { chatId: "c2", emoji: "✔️" },
        ]);
      }));

    it("quiets the other listed chats when wrapup-done is backfilled", () =>
      withProject(async ({ client, directory }) => {
        const { calls, answering } = hook();
        await client().chatPhase("demo", { phase: "iterate", chatId: "c1" });
        await client().chatPhase("demo", { phase: "wrapup", chatId: "c2" });

        await client().chatPhase("demo", {
          phase: "wrapup-done",
          chatId: "c2",
          backfill: true,
          setEmoji: answering(),
        });

        expect(calls).toEqual([
          { chatId: "c2", emoji: "🎁" },
          { chatId: "c1", emoji: "✔️" },
        ]);
        expect(readRuntime(directory, {})?.chats?.cursor?.map((chat) => chat.id)).toEqual(["c2", "c1"]);
      }));
  });

  describe("records", () => {
    it("carry the phase and its emoji in list and status, and the chats in status", () =>
      withProject(async ({ client }) => {
        await client().chatPhase("demo", { phase: "iterate-done", chatId: "c1" });

        const [listed] = await client().list();
        const status = await client().status("demo");

        expect(listed).toMatchObject({ slug: "demo", phase: "iterate-done", phaseEmoji: "🧪" });
        expect(listed?.runtime).toBeUndefined();
        expect(status).toMatchObject({ slug: "demo", phase: "iterate-done", phaseEmoji: "🧪" });
        expect(status.runtime).toMatchObject({
          phase: "iterate-done",
          chats: { cursor: [{ id: "c1", phase: "iterate-done" }] },
        });
        expect((await client().list({ verbose: true }))[0]?.runtime?.chats).toEqual(status.runtime?.chats);
      }));

    it("have neither phase nor phaseEmoji when none was recorded", () =>
      withProject(async ({ client, directory }) => {
        mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
        writeFileSync(join(directory, ".cache", "variant", "state.yaml"), "slug: demo\nmode: up\n");

        const [record] = await client().list();

        expect(record?.slug).toBe("demo");
        expect(record).not.toHaveProperty("phase");
        expect(record).not.toHaveProperty("phaseEmoji");
      }));
  });

  describe("with variant.phase.emoji", () => {
    const configured =
      'db:\n  type: sqlite\nvariant:\n  phase:\n    emoji:\n      iterate: "🛠️"\n      iterate-done: "✅"\n';

    it("gives the hook and the result the emoji of the setting", () =>
      withProject(async ({ client }) => {
        const calls: { chatId: string; emoji: string }[] = [];

        const result = await client().chatPhase("demo", {
          phase: "iterate",
          chatId: "c1",
          setEmoji: async (chatId, emoji) => {
            calls.push({ chatId, emoji });
            return {};
          },
        });

        expect(calls).toEqual([{ chatId: "c1", emoji: "🛠️" }]);
        expect(result.phaseEmoji).toBe("🛠️");
      }, configured));

    it("puts the emoji of the setting on the records of list and status", () =>
      withProject(async ({ client }) => {
        await client().chatPhase("demo", { phase: "iterate-done", chatId: "c1" });

        const [listed] = await client().list();
        const status = await client().status("demo");

        expect(listed?.phaseEmoji).toBe("✅");
        expect(status.phaseEmoji).toBe("✅");
      }, configured));

    it("keeps the default emoji of a phase the setting does not name", () =>
      withProject(async ({ client }) => {
        const result = await client().chatPhase("demo", { phase: "pipeline", chatId: "c1" });
        const [listed] = await client().list();

        expect(result.phaseEmoji).toBe("🚦");
        expect(listed?.phaseEmoji).toBe("🚦");
      }, configured));
  });

  describe("with variant.phase.treeEmoji hide", () => {
    it("keeps phase on the records and drops phaseEmoji", () =>
      withProject(async ({ client }) => {
        await client().chatPhase("demo", { phase: "iterate-done", chatId: "c1" });

        const [listed] = await client().list();
        const status = await client().status("demo");

        expect(listed).toMatchObject({ slug: "demo", phase: "iterate-done" });
        expect(listed).not.toHaveProperty("phaseEmoji");
        expect(status).toMatchObject({ phase: "iterate-done" });
        expect(status).not.toHaveProperty("phaseEmoji");
      }, "db:\n  type: sqlite\nvariant:\n  phase:\n    treeEmoji: hide\n"));
  });

  describe("with variant.phase.titleEmoji ignore", () => {
    it("records the phase and the chat without calling the hook", () =>
      withProject(async ({ client, directory }) => {
        const calls: string[] = [];

        const result = await client().chatPhase("demo", {
          phase: "iterate",
          chatId: "c1",
          setEmoji: async (chatId) => {
            calls.push(chatId);
            return {};
          },
        });

        expect(calls).toEqual([]);
        expect(result.emoji).toEqual({ status: "skipped" });
        expect(readRuntime(directory, {})).toMatchObject({
          phase: "iterate",
          chats: { cursor: [{ id: "c1", phase: "iterate" }] },
        });
      }, "db:\n  type: sqlite\nvariant:\n  phase:\n    titleEmoji: ignore\n"));
  });

  describe("with backfill", () => {
    const ids = (directory: string): (string | undefined)[] =>
      readRuntime(directory, {})?.chats?.cursor?.map((chat) => chat.id) ?? [];

    it("appends a chat that is not listed after the others", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });
        await client().chatPhase("demo", { phase: "iterate", chatId: "c2" });

        await client().chatPhase("demo", { phase: "start", chatId: "c3", backfill: true });

        expect(ids(directory)).toEqual(["c2", "c1", "c3"]);
      }));

    it("keeps the position of a chat that is listed and raises its phase", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });
        await client().chatPhase("demo", { phase: "iterate", chatId: "c2" });

        await client().chatPhase("demo", { phase: "iterate", chatId: "c1", backfill: true });

        expect(ids(directory)).toEqual(["c2", "c1"]);
        expect(readRuntime(directory, {})?.chats?.cursor?.[1]).toMatchObject({ id: "c1", phase: "iterate" });
      }));

    it("asks for the emoji of the chat's own phase when runtime.phase does not change, and keeps runtime.phase", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "pipeline", chatId: "c1" });
        const calls: { chatId: string; emoji: string }[] = [];

        const result = await client().chatPhase("demo", {
          phase: "start",
          chatId: "c3",
          backfill: true,
          setEmoji: async (chatId, emoji) => {
            calls.push({ chatId, emoji });
            return {};
          },
        });

        expect(calls).toEqual([{ chatId: "c3", emoji: "▶️" }]);
        expect(result).toMatchObject({ changed: false, phase: "pipeline", emoji: { status: "set" } });
        expect(readRuntime(directory, {})?.phase).toBe("pipeline");
      }));

    it("raises runtime.phase when the chat is ahead of it", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        await client().chatPhase("demo", { phase: "iterate", chatId: "c3", backfill: true });

        expect(readRuntime(directory, {})?.phase).toBe("iterate");
      }));

    it("does not call the hook when titleEmoji is ignore", () =>
      withProject(async ({ client, directory }) => {
        const calls: string[] = [];

        const result = await client().chatPhase("demo", {
          phase: "start",
          chatId: "c3",
          backfill: true,
          setEmoji: async (chatId) => {
            calls.push(chatId);
            return {};
          },
        });

        expect(calls).toEqual([]);
        expect(result.emoji).toEqual({ status: "skipped" });
        expect(ids(directory)).toEqual(["c3"]);
      }, "db:\n  type: sqlite\nvariant:\n  phase:\n    titleEmoji: ignore\n"));
  });

  it("keeps the other facts of the runtime state", () =>
    withProject(async ({ client, directory, stateFile }) => {
      mkdirSync(join(directory, ".cache", "variant"), { recursive: true });
      writeFileSync(stateFile, "slug: demo\nmode: watch\nwatches:\n  fe:\n    port: 62060\n");

      await client().chatPhase("demo", { phase: "start", chatId: "c1" });

      expect(readRuntime(directory, {})).toMatchObject({
        slug: "demo",
        mode: "watch",
        watches: { fe: { port: 62060 } },
        phase: "start",
      });
    }));

  describe("without an editor", () => {
    const withHome = async (run: (home: string, project: Project) => Promise<void>): Promise<void> => {
      const home = realpathSync(mkdtempSync(join("/tmp", "variant-claude-home-")));
      try {
        await withProject((project) => run(home, project));
      } finally {
        rmSync(home, { recursive: true, force: true });
      }
    };
    const transcript = (home: string, id: string): void => {
      mkdirSync(join(home, "projects", "-work"), { recursive: true });
      writeFileSync(join(home, "projects", "-work", `${id}.jsonl`), "{}\n");
    };

    it("keeps an id in the list that holds it", () =>
      withHome(async (home, { client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });

        await client().chatPhase("demo", { phase: "iterate", chatId: "s1", claudeConfigHome: home });

        expect(readRuntime(directory, {})?.chats).toEqual({ claudeCode: [{ id: "s1", phase: "iterate" }] });
      }));

    it("records an id with a transcript in the Claude Code list", () =>
      withHome(async (home, { client, directory }) => {
        transcript(home, "s1");

        await client().chatPhase("demo", { phase: "start", chatId: "s1", claudeConfigHome: home });

        expect(readRuntime(directory, {})?.chats).toEqual({ claudeCode: [{ id: "s1", phase: "start" }] });
      }));

    it("records an id that is listed nowhere and has no transcript in the Cursor list", () =>
      withHome(async (home, { client, directory }) => {
        transcript(home, "s1");

        await client().chatPhase("demo", { phase: "start", chatId: "c1", claudeConfigHome: home });

        expect(readRuntime(directory, {})?.chats).toEqual({ cursor: [{ id: "c1", phase: "start" }] });
      }));

    it("takes the config home from CLAUDE_CONFIG_DIR when the option is absent", () =>
      withHome(async (home, { client, directory }) => {
        transcript(home, "s1");
        const before = process.env.CLAUDE_CONFIG_DIR;
        process.env.CLAUDE_CONFIG_DIR = home;
        try {
          await client().chatPhase("demo", { phase: "start", chatId: "s1" });
        } finally {
          if (before === undefined) {
            delete process.env.CLAUDE_CONFIG_DIR;
          } else {
            process.env.CLAUDE_CONFIG_DIR = before;
          }
        }

        expect(readRuntime(directory, {})?.chats).toEqual({ claudeCode: [{ id: "s1", phase: "start" }] });
      }));

    it("reads no transcript for an id with a path separator", () =>
      withHome(async (home, { client, directory }) => {
        mkdirSync(join(home, "sessions"), { recursive: true });
        writeFileSync(join(home, "sessions", "x.jsonl"), "{}\n");

        await client().chatPhase("demo", { phase: "start", chatId: "../sessions/x", claudeConfigHome: home });

        expect(readRuntime(directory, {})?.chats?.cursor?.map((chat) => chat.id)).toEqual(["../sessions/x"]);
        expect(readRuntime(directory, {})?.chats?.claudeCode).toBeUndefined();
      }));

    it("falls back to the Claude Code list when it is the only one with chats", () =>
      withHome(async (home, { client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });
        await client().chatPhase("demo", { phase: "start", chatId: "s2", editor: "claudeCode" });

        const result = await client().chatPhase("demo", { phase: "iterate", claudeConfigHome: home });

        expect(result.chat?.id).toBe("s2");
        expect(readRuntime(directory, {})?.chats?.cursor).toBeUndefined();
      }));

    it("falls back to the Cursor list first when both have chats", () =>
      withHome(async (home, { client }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        const result = await client().chatPhase("demo", { phase: "iterate", claudeConfigHome: home });

        expect(result.chat?.id).toBe("c1");
      }));

    it("lets an explicit editor win over the lists", () =>
      withHome(async (home, { client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        await client().chatPhase("demo", {
          phase: "start",
          chatId: "c1",
          editor: "claudeCode",
          claudeConfigHome: home,
        });

        expect(readRuntime(directory, {})?.chats?.claudeCode?.map((chat) => chat.id)).toEqual(["c1"]);
      }));
  });

  describe("with editor claudeCode", () => {
    it("records the first session in its own list and leaves the cursor list absent", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });

        const runtime = readRuntime(directory, {});
        expect(runtime?.phase).toBe("start");
        expect(runtime?.chats).toEqual({ claudeCode: [{ id: "s1", phase: "start" }] });
      }));

    it("keeps the lists apart and shares runtime.phase", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        await client().chatPhase("demo", { phase: "iterate", chatId: "s1", editor: "claudeCode" });

        const runtime = readRuntime(directory, {});
        expect(runtime?.phase).toBe("iterate");
        expect(runtime?.chats).toEqual({
          cursor: [{ id: "c1", phase: "start" }],
          claudeCode: [{ id: "s1", phase: "iterate" }],
        });
      }));

    it("falls back to the front session of the editor's own list when no chat id is given", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });
        await client().chatPhase("demo", { phase: "start", chatId: "s2", editor: "claudeCode" });
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        const result = await client().chatPhase("demo", { phase: "iterate", editor: "claudeCode" });

        expect(result.chat?.id).toBe("s2");
        expect(readRuntime(directory, {})?.chats?.claudeCode?.map((chat) => chat.id)).toEqual(["s2", "s1"]);
      }));

    it("appends a backfilled session after the others", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });
        await client().chatPhase("demo", { phase: "start", chatId: "s2", editor: "claudeCode" });

        await client().chatPhase("demo", { phase: "start", chatId: "s3", editor: "claudeCode", backfill: true });

        expect(readRuntime(directory, {})?.chats?.claudeCode?.map((chat) => chat.id)).toEqual(["s2", "s1", "s3"]);
      }));

    it("asks the hook for the emoji with the session id", () =>
      withProject(async ({ client }) => {
        const asked: Array<[string, string]> = [];

        await client().chatPhase("demo", {
          phase: "start",
          chatId: "s1",
          editor: "claudeCode",
          setEmoji: async (id, emoji) => {
            asked.push([id, emoji]);
            return { title: `${emoji} demo` };
          },
        });

        expect(asked).toEqual([["s1", "▶️"]]);
      }));

    it("records into the cursor list when no editor is given", () =>
      withProject(async ({ client, directory }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });

        expect(readRuntime(directory, {})?.chats).toEqual({ cursor: [{ id: "c1", phase: "start" }] });
      }));

    it("reports both lists in the meta information of list", () =>
      withProject(async ({ client }) => {
        await client().chatPhase("demo", { phase: "start", chatId: "c1" });
        await client().chatPhase("demo", { phase: "start", chatId: "s1", editor: "claudeCode" });

        const records = await client({ worktree: true }).list({ verbose: true });

        const chats = records.flatMap((record) => (record.runtime?.chats ? [record.runtime.chats] : []));
        expect(chats[0]).toEqual({
          cursor: [{ id: "c1", phase: "start" }],
          claudeCode: [{ id: "s1", phase: "start" }],
        });
      }));
  });
});
