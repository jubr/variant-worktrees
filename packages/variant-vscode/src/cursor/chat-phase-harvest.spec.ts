import { describe, expect, it } from "bun:test";
import { SPEC_PHASE_EMOJI, type SpecPhase } from "variant-config";

import {
  createChatPhaseTracker,
  type HarvestClient,
  type HarvestHost,
  phaseOfPrompt,
  phaseOfPrompts,
  skillsOfPrompts,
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

describe("skillsOfPrompts", () => {
  it("counts the skill prompts and names the command of the highest", () => {
    expect(skillsOfPrompts(["/vw-spec-start a", "hi", "/vw-spec-iterate", "/x-spec-iterate"])).toEqual({
      refs: 3,
      highest: { command: "vw-spec-iterate", phase: "iterate" },
    });
  });

  it("has no highest without a skill prompt", () => {
    expect(skillsOfPrompts(["a"])).toEqual({ refs: 0 });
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

const DEFAULT_EMOJI: Record<string, string> = { ...SPEC_PHASE_EMOJI };

type Call = { slug: string | undefined; options: Record<string, unknown> };

const harness = (
  options: {
    records?: Array<{ slug: string; exists?: boolean; dbOnly?: boolean }>;
    prompts?: Record<string, string[]>;
    titleEmoji?: "update" | "ignore";
    failChatPhase?: boolean;
    emoji?: Record<string, string>;
    /** When the first prompt of a chat was sent; a chat missing here is unreadable. */
    firstPrompts?: Record<string, number>;
  } = {},
) => {
  const calls: Call[] = [];
  const listCount = { n: 0 };
  const reads: string[] = [];
  const firstReads: string[] = [];
  const hooks: Array<{ chatId: string; emoji: string }> = [];
  const logs: Array<{ category: string; level: string; message: string; fields?: Record<string, unknown> }> = [];
  const client = {
    list: async () => {
      listCount.n += 1;
      return (options.records ?? [{ slug: "demo" }]).map((record) => ({
        exists: true,
        database: "",
        implodeClean: false,
        ...record,
      }));
    },
    config: () => ({
      variant: { phase: { titleEmoji: options.titleEmoji ?? "update", emoji: { ...DEFAULT_EMOJI, ...options.emoji } } },
    }),
    chatPhase: async (slug: string | undefined, chatPhaseOptions: Record<string, unknown>) => {
      calls.push({ slug, options: chatPhaseOptions });
      if (options.failChatPhase) {
        throw new Error("state write failed");
      }
      return {};
    },
  } as unknown as HarvestClient;
  const logger = (category: string) => {
    const at =
      (level: string) =>
      (message: string, ...rest: unknown[]) => {
        const fields = rest.find((item) => typeof item === "object" && item !== null && !(item instanceof Error));
        logs.push({
          category,
          level,
          message,
          ...(fields === undefined ? {} : { fields: fields as Record<string, unknown> }),
        });
      };
    return {
      trace: at("trace"),
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      child: logger,
    };
  };
  const host: HarvestHost = {
    client: async () => client,
    readPrompts: async (sessionId) => {
      reads.push(sessionId);
      return options.prompts?.[sessionId] ?? [];
    },
    firstPromptAt: async (sessionId) => {
      firstReads.push(sessionId);
      return options.firstPrompts?.[sessionId];
    },
    setEmoji: async (chatId, emoji) => {
      hooks.push({ chatId, emoji });
      return {};
    },
    log: { child: (category) => logger(category) as never },
  };
  const tracker = createChatPhaseTracker(host);
  return {
    harvest: tracker.harvest,
    harvestWithin: tracker.harvestWithin,
    record: tracker.record,
    listCount,
    calls,
    reads,
    firstReads,
    hooks,
    logs,
  };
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
    expect(logs.every((entry) => entry.category === "harvest")).toBe(true);
  });

  it("runs the chats of overlapping events one after the other", async () => {
    const order: string[] = [];
    const base = harness({ prompts: { c1: ["/vw-spec-start"], c2: ["/vw-spec-iterate"] } });
    const slow: HarvestHost = {
      client: async () =>
        ({
          list: async () => [{ slug: "demo", exists: true }],
          config: () => ({ variant: { phase: { titleEmoji: "update", emoji: DEFAULT_EMOJI } } }),
          chatPhase: async (_slug: string | undefined, options: { chatId?: string }) => {
            order.push(`begin ${options.chatId}`);
            await new Promise((resolve) => setTimeout(resolve, 5));
            order.push(`end ${options.chatId}`);
            return {};
          },
        }) as unknown as HarvestClient,
      readPrompts: async (id) => (id === "c1" ? ["/vw-spec-start"] : ["/vw-spec-iterate"]),
      firstPromptAt: async () => undefined,
      setEmoji: async () => ({}),
      log: { child: () => ({ trace() {}, debug() {}, info() {}, warn() {}, error() {} }) as never },
    };
    const { harvest } = createChatPhaseTracker(slow);

    await Promise.all([harvest({ sessionId: "c1", title: "demo" }), harvest({ sessionId: "c2", title: "demo" })]);

    expect(order).toEqual(["begin c1", "end c1", "begin c2", "end c2"]);
    expect(base.calls).toEqual([]);
  });

  describe("the [harvest] log", () => {
    const lines = (logs: ReturnType<typeof harness>["logs"], message: string) =>
      logs.filter((entry) => entry.message === message);

    it("logs what was harvested, then the backfill decision, at trace", async () => {
      const { harvest, logs } = harness({
        prompts: { c1: ["/vw-spec-start demo", "talk", "/vw-spec-iterate"] },
      });

      await harvest({ sessionId: "c1", title: "demo2" });

      expect(lines(logs, "harvested")).toEqual([
        {
          category: "harvest",
          level: "trace",
          message: "harvested",
          fields: { title: "demo2", chatId: "c1", skillRefs: 2, highestSkill: "vw-spec-iterate", phase: "iterate" },
        },
      ]);
      expect(lines(logs, "chatBackfill")).toEqual([
        {
          category: "harvest",
          level: "trace",
          message: "chatBackfill",
          fields: {
            title: "demo2",
            chatId: "c1",
            phase: "iterate",
            titlePhase: "none",
            action: "updateTitle",
            setTitleEmoji: SPEC_PHASE_EMOJI.iterate,
          },
        },
      ]);
      expect(logs.indexOf(lines(logs, "harvested")[0] as never)).toBeLessThan(
        logs.indexOf(lines(logs, "chatBackfill")[0] as never),
      );
    });

    it("logs none for what does not exist and no backfill line when no skill was found", async () => {
      const { harvest, logs } = harness({ prompts: { c1: ["hello"] } });

      await harvest({ sessionId: "c1", title: "demo" });

      expect(lines(logs, "harvested")[0]?.fields).toEqual({
        title: "demo",
        chatId: "c1",
        skillRefs: 0,
        highestSkill: "none",
        phase: "none",
      });
      expect(lines(logs, "chatBackfill")).toEqual([]);
    });

    it("uses the emoji of the setting in setTitleEmoji", async () => {
      const { harvest, logs } = harness({ emoji: { iterate: "🛠️" }, prompts: { c1: ["/vw-spec-iterate"] } });

      await harvest({ sessionId: "c1", title: "demo" });

      expect(lines(logs, "chatBackfill")[0]?.fields?.setTitleEmoji).toBe("🛠️");
    });

    it("logs the recording under harvest and stays quiet for an emoji or a title that is no variant", async () => {
      const { harvest, logs } = harness({ prompts: { c1: ["/vw-spec-start"] } });

      await harvest({ sessionId: "c0", title: "🧪 demo" });
      await harvest({ sessionId: "c9", title: "notes" });
      await harvest({ sessionId: "c1", title: "demo" });

      expect(logs.some((entry) => JSON.stringify(entry).includes("c0") || JSON.stringify(entry).includes("c9"))).toBe(
        false,
      );
      expect(logs.some((entry) => entry.message.includes("no title"))).toBe(false);
      expect(logs.length).toBeGreaterThanOrEqual(2);
      expect(logs.every((entry) => entry.category === "harvest")).toBe(true);
      expect(logs.every((entry) => entry.level === "trace")).toBe(true);
    });
  });

  describe("record, after a setChatEmoji", () => {
    it("upserts the chat with the phase of the emoji, without a title edit", async () => {
      const { record, calls, logs } = harness();

      await record({ chatId: "c1", emoji: SPEC_PHASE_EMOJI.iterate, title: `${SPEC_PHASE_EMOJI.iterate} demo2` });

      expect(calls).toHaveLength(1);
      expect(calls[0]?.slug).toBe("demo");
      expect(calls[0]?.options).toMatchObject({ phase: "iterate", chatId: "c1", backfill: true });
      expect(calls[0]?.options).not.toHaveProperty("setEmoji");
      expect(logs.find((entry) => entry.message === "chatBackfill")?.fields).toEqual({
        title: `${SPEC_PHASE_EMOJI.iterate} demo2`,
        chatId: "c1",
        phase: "iterate",
        titlePhase: "iterate",
        action: "none",
      });
    });

    it("records nothing for an emoji that no phase uses", async () => {
      const { record, calls } = harness();

      await record({ chatId: "c1", emoji: "🎉", title: "🎉 demo" });

      expect(calls).toEqual([]);
    });

    it("records nothing for a title that names no active variant", async () => {
      const { record, calls } = harness();

      await record({ chatId: "c1", emoji: SPEC_PHASE_EMOJI.start, title: `${SPEC_PHASE_EMOJI.start} notes` });

      expect(calls).toEqual([]);
    });

    it("logs a failure and does not throw", async () => {
      const { record, logs } = harness({ failChatPhase: true });

      await record({ chatId: "c1", emoji: SPEC_PHASE_EMOJI.start, title: `${SPEC_PHASE_EMOJI.start} demo` });

      expect(logs.filter((entry) => entry.level === "error")).toHaveLength(1);
    });
  });

  describe("harvestWithin", () => {
    const DAY = 86_400_000;
    const STARTED = Date.UTC(2026, 11, 3, 12);
    const window = (days: number, trigger = "startup") => ({
      notBeforeMs: STARTED - days * DAY,
      startedAtMs: STARTED,
      days,
      trigger,
    });

    it("records a chat whose first prompt is inside the window", async () => {
      const { harvestWithin, calls, hooks } = harness({
        prompts: { c9: ["/vw-spec-start demo", "talk", "/vw-spec-iterate"] },
        firstPrompts: { c9: STARTED - 2 * DAY },
      });

      await harvestWithin([{ sessionId: "c9", title: "demo" }], window(3));

      expect(calls).toHaveLength(1);
      expect(calls[0]?.slug).toBe("demo");
      expect(calls[0]?.options).toMatchObject({ phase: "iterate", chatId: "c9", title: "demo", backfill: true });
      const setEmoji = calls[0]?.options.setEmoji as (chatId: string, emoji: string) => Promise<unknown>;
      await setEmoji("c9", "🔨");
      expect(hooks).toEqual([{ chatId: "c9", emoji: "🔨" }]);
    });

    it("skips a chat older than the window without reading its prompts, and finds it for a wider window", async () => {
      const { harvestWithin, calls, reads } = harness({
        prompts: { c9: ["/vw-spec-start demo"] },
        firstPrompts: { c9: STARTED - 5 * DAY },
      });

      await harvestWithin([{ sessionId: "c9", title: "demo" }], window(3));
      expect(reads).toEqual([]);
      expect(calls).toEqual([]);

      await harvestWithin([{ sessionId: "c9", title: "demo" }], window(7, "setting changed"));
      expect(reads).toEqual(["c9"]);
      expect(calls).toHaveLength(1);
    });

    it("skips a chat whose first prompt is unreadable", async () => {
      const { harvestWithin, calls, reads } = harness({ prompts: { c9: ["/vw-spec-start demo"] } });

      await harvestWithin([{ sessionId: "c9", title: "demo" }], window(3));

      expect(reads).toEqual([]);
      expect(calls).toEqual([]);
    });

    it("checks the cheap filters before the first prompt: emoji, no variant, titleEmoji ignore", async () => {
      const chats = [{ sessionId: "a", title: "🧪 demo" }, { sessionId: "b", title: "notes" }, { sessionId: "c" }];
      const first = harness({ firstPrompts: { a: STARTED, b: STARTED, c: STARTED } });
      await first.harvestWithin(chats, window(3));
      expect(first.firstReads).toEqual([]);

      const ignoring = harness({ titleEmoji: "ignore", firstPrompts: { d: STARTED } });
      await ignoring.harvestWithin([{ sessionId: "d", title: "demo" }], window(3));
      expect(ignoring.firstReads).toEqual([]);
    });

    it("reads a chat once per session, whether a title event or an earlier window got it first", async () => {
      const { harvest, harvestWithin, calls, reads } = harness({
        prompts: { c1: ["/vw-spec-start"], c2: ["/vw-spec-start"] },
        firstPrompts: { c1: STARTED, c2: STARTED },
      });

      await harvest({ sessionId: "c1", title: "demo" });
      await harvestWithin(
        [
          { sessionId: "c1", title: "demo" },
          { sessionId: "c2", title: "demo" },
        ],
        window(3),
      );
      await harvestWithin([{ sessionId: "c2", title: "demo" }], window(7, "setting changed"));

      expect(reads).toEqual(["c1", "c2"]);
      expect(calls).toHaveLength(2);
    });

    it("logs the window at trace and a done line at debug, both under harvest", async () => {
      const { harvestWithin, logs } = harness();

      await harvestWithin([{ sessionId: "a" }, { sessionId: "b" }], window(3));

      expect(logs.find((entry) => entry.message === "window")).toMatchObject({
        category: "harvest",
        level: "trace",
        fields: { trigger: "startup", days: 3, notBefore: new Date(STARTED - 3 * DAY).toISOString(), chats: 2 },
      });
      expect(logs.find((entry) => entry.message === "done")).toMatchObject({
        category: "harvest",
        level: "debug",
        fields: { trigger: "startup", days: 3, chats: 2, emoji: 2, unmatched: 0, recorded: 0, failed: 0 },
      });
    });

    it("lists the variants once for the whole window", async () => {
      const { harvestWithin, listCount, reads } = harness({
        prompts: { c1: ["/vw-spec-start"] },
        firstPrompts: { c1: STARTED },
      });

      await harvestWithin(
        [
          { sessionId: "a", title: "🧪 demo" },
          { sessionId: "b", title: "notes" },
          { sessionId: "c" },
          { sessionId: "c1", title: "demo" },
        ],
        window(3),
      );

      expect(listCount.n).toBe(1);
      expect(reads).toEqual(["c1"]);
    });

    it("logs a failure and goes on with the next chat", async () => {
      const { harvestWithin, calls, logs } = harness({
        failChatPhase: true,
        prompts: { c1: ["/vw-spec-start"], c2: ["/vw-spec-start"] },
        firstPrompts: { c1: STARTED, c2: STARTED },
      });

      await harvestWithin(
        [
          { sessionId: "c1", title: "demo" },
          { sessionId: "c2", title: "demo" },
        ],
        window(3),
      );

      expect(calls).toHaveLength(2);
      expect(logs.filter((entry) => entry.level === "error")).toHaveLength(2);
    });
  });
});
