import { describe, expect, it } from "bun:test";
import type { SpecPhase } from "variant-config";

import {
  createChatPhaseHarvest,
  type HarvestClient,
  type HarvestHost,
  phaseOfPrompt,
  phaseOfPrompts,
} from "./chat-phase-harvest";

describe("phaseOfPrompt", () => {
  it("maps the spec skill commands to the phase they start", () => {
    expect(phaseOfPrompt("/vw-spec-start demo")).toBe("start");
    expect(phaseOfPrompt("/vw-spec-iterate @_v-demo\n\nmore")).toBe("iterate");
    expect(phaseOfPrompt("/x-spec-pipeline")).toBe("pipeline");
    expect(phaseOfPrompt("/vw-spec-wrapup")).toBe("wrapup");
    expect(phaseOfPrompt("/vw-spec-archive")).toBe("wrapup");
  });

  it("allows white space and a user_query tag before the command", () => {
    expect(phaseOfPrompt("  \n/vw-spec-start demo")).toBe("start");
    expect(phaseOfPrompt("<user_query>\n/vw-spec-iterate\n</user_query>")).toBe("iterate");
  });

  it("ignores other text, other commands and a command that is only mentioned", () => {
    expect(phaseOfPrompt("hello")).toBeUndefined();
    expect(phaseOfPrompt("/chat-rename abc")).toBeUndefined();
    expect(phaseOfPrompt("please run /vw-spec-start")).toBeUndefined();
    expect(phaseOfPrompt("/vw-spec-startling")).toBeUndefined();
    expect(phaseOfPrompt("/vw-spec-")).toBeUndefined();
  });
});

describe("phaseOfPrompts", () => {
  it("takes the highest phase", () => {
    expect(phaseOfPrompts(["/vw-spec-iterate", "words", "/vw-spec-start"])).toBe("iterate");
    expect(phaseOfPrompts(["/vw-spec-start", "/vw-spec-pipeline"])).toBe("pipeline");
  });

  it("is undefined without a spec command", () => {
    expect(phaseOfPrompts(["a", "b"])).toBeUndefined();
    expect(phaseOfPrompts([])).toBeUndefined();
  });
});

type Call = { slug: string | undefined; options: Record<string, unknown> };

const harness = (
  options: {
    records?: Array<{ slug: string; exists?: boolean; dbOnly?: boolean }>;
    prompts?: Record<string, string[]>;
    titleEmoji?: "update" | "ignore";
    failChatPhase?: boolean;
  } = {},
) => {
  const calls: Call[] = [];
  const reads: string[] = [];
  const hooks: Array<{ chatId: string; emoji: string }> = [];
  const logs: Array<{ level: string; message: string }> = [];
  const client = {
    list: async () =>
      (options.records ?? [{ slug: "demo" }]).map((record) => ({
        exists: true,
        database: "",
        implodeClean: false,
        ...record,
      })),
    config: () => ({ variant: { phase: { titleEmoji: options.titleEmoji ?? "update" } } }),
    chatPhase: async (slug: string | undefined, chatPhaseOptions: Record<string, unknown>) => {
      calls.push({ slug, options: chatPhaseOptions });
      if (options.failChatPhase) {
        throw new Error("state write failed");
      }
      return {};
    },
  } as unknown as HarvestClient;
  const record = (level: string) => (message: string) => {
    logs.push({ level, message });
  };
  const host: HarvestHost = {
    client: async () => client,
    readPrompts: async (sessionId) => {
      reads.push(sessionId);
      return options.prompts?.[sessionId] ?? [];
    },
    setEmoji: async (chatId, emoji) => {
      hooks.push({ chatId, emoji });
      return {};
    },
    log: { debug: record("debug"), info: record("info"), warn: record("warn"), error: record("error") },
  };
  return { harvest: createChatPhaseHarvest(host), calls, reads, hooks, logs };
};

describe("createChatPhaseHarvest", () => {
  it("records the highest started phase of a chat titled with the slug, ignoring trailing digits", async () => {
    const { harvest, calls, hooks, reads } = harness({
      prompts: { c1: ["/vw-spec-start demo", "talk", "/vw-spec-iterate"] },
    });

    await harvest({ sessionId: "c1", title: "demo2" });

    expect(reads).toEqual(["c1"]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.slug).toBe("demo");
    expect(calls[0]?.options).toMatchObject({
      phase: "iterate" satisfies SpecPhase,
      chatId: "c1",
      title: "demo2",
      backfill: true,
    });
    const setEmoji = calls[0]?.options.setEmoji as (chatId: string, emoji: string) => Promise<unknown>;
    await setEmoji("c1", "🔨");
    expect(hooks).toEqual([{ chatId: "c1", emoji: "🔨" }]);
  });

  it("matches a slug that itself ends in digits", async () => {
    const { harvest, calls } = harness({
      records: [{ slug: "feature-42" }],
      prompts: { c1: ["/vw-spec-start"] },
    });

    await harvest({ sessionId: "c1", title: "feature-42" });

    expect(calls[0]?.slug).toBe("feature-42");
  });

  it("skips a title that starts with an emoji without reading anything", async () => {
    const { harvest, calls, reads } = harness({ prompts: { c1: ["/vw-spec-start"] } });

    await harvest({ sessionId: "c1", title: "🧪 demo" });

    expect(reads).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("skips a chat without a title", async () => {
    const { harvest, calls, reads } = harness({ prompts: { c1: ["/vw-spec-start"] } });

    await harvest({ sessionId: "c1" });

    expect(reads).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("skips a title that is no active variant: unknown, main, no worktree, database only", async () => {
    const { harvest, calls, reads } = harness({
      records: [{ slug: "demo" }, { slug: "main" }, { slug: "gone", exists: false }, { slug: "orphan", dbOnly: true }],
      prompts: { a: ["/vw-spec-start"], b: ["/vw-spec-start"], c: ["/vw-spec-start"], d: ["/vw-spec-start"] },
    });

    await harvest({ sessionId: "a", title: "notes" });
    await harvest({ sessionId: "b", title: "main" });
    await harvest({ sessionId: "c", title: "gone" });
    await harvest({ sessionId: "d", title: "orphan" });

    expect(reads).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("does nothing when the prompts hold no spec skill", async () => {
    const { harvest, calls, reads } = harness({ prompts: { c1: ["hello", "/chat-rename x"] } });

    await harvest({ sessionId: "c1", title: "demo" });

    expect(reads).toEqual(["c1"]);
    expect(calls).toEqual([]);
  });

  it("examines a chat once per session", async () => {
    const { harvest, calls, reads } = harness({ prompts: { c1: ["/vw-spec-start"] } });

    await harvest({ sessionId: "c1", title: "demo" });
    await harvest({ sessionId: "c1", title: "demo" });
    await harvest({ sessionId: "c1", title: "▶️ demo" });

    expect(reads).toEqual(["c1"]);
    expect(calls).toHaveLength(1);
  });

  it("reads nothing and edits nothing when titleEmoji is ignore", async () => {
    const { harvest, calls, reads } = harness({ titleEmoji: "ignore", prompts: { c1: ["/vw-spec-start"] } });

    await harvest({ sessionId: "c1", title: "demo" });

    expect(reads).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("logs a failure and goes on with the next chat", async () => {
    const { harvest, calls, logs } = harness({
      failChatPhase: true,
      prompts: { c1: ["/vw-spec-start"], c2: ["/vw-spec-start"] },
    });

    await harvest({ sessionId: "c1", title: "demo" });
    await harvest({ sessionId: "c2", title: "demo" });

    expect(calls).toHaveLength(2);
    expect(logs.filter((entry) => entry.level === "error")).toHaveLength(2);
  });

  it("runs the chats of overlapping events one after the other", async () => {
    const order: string[] = [];
    const base = harness({ prompts: { c1: ["/vw-spec-start"], c2: ["/vw-spec-iterate"] } });
    const slow: HarvestHost = {
      client: async () =>
        ({
          list: async () => [{ slug: "demo", exists: true }],
          config: () => ({ variant: { phase: { titleEmoji: "update" } } }),
          chatPhase: async (_slug: string | undefined, options: { chatId?: string }) => {
            order.push(`begin ${options.chatId}`);
            await new Promise((resolve) => setTimeout(resolve, 5));
            order.push(`end ${options.chatId}`);
            return {};
          },
        }) as unknown as HarvestClient,
      readPrompts: async (id) => (id === "c1" ? ["/vw-spec-start"] : ["/vw-spec-iterate"]),
      setEmoji: async () => ({}),
      log: { debug() {}, info() {}, warn() {}, error() {} },
    };
    const harvest = createChatPhaseHarvest(slow);

    await Promise.all([harvest({ sessionId: "c1", title: "demo" }), harvest({ sessionId: "c2", title: "demo" })]);

    expect(order).toEqual(["begin c1", "end c1", "begin c2", "end c2"]);
    expect(base.calls).toEqual([]);
  });
});
