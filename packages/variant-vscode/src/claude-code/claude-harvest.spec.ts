import { describe, expect, it } from "bun:test";
import { SPEC_PHASE_EMOJI } from "variant-config";

import {
  createChatPhaseTracker,
  createWriteQueue,
  type HarvestClient,
  type HarvestHost,
  phaseOfPrompt,
} from "../cursor/chat-phase-harvest.ts";

type Line = { category: string; level: string; message: string; fields?: Record<string, unknown> };

const harness = (
  options: {
    records?: Array<{ slug: string }>;
    prompts?: Record<string, string[]>;
    firstPrompts?: Record<string, number>;
    titleEmoji?: "update" | "ignore";
    editor?: "cursor" | "claudeCode";
    queue?: ReturnType<typeof createWriteQueue>;
    onChatPhase?: () => Promise<void>;
  } = {},
) => {
  const calls: Array<{ slug: string | undefined; options: Record<string, unknown> }> = [];
  const reads: string[] = [];
  const logs: Line[] = [];
  const client = {
    list: async () =>
      (options.records ?? [{ slug: "demo" }]).map((record) => ({ exists: true, database: "", ...record })),
    config: () => ({
      variant: { phase: { titleEmoji: options.titleEmoji ?? "update", emoji: { ...SPEC_PHASE_EMOJI } } },
    }),
    chatPhase: async (slug: string | undefined, chatPhaseOptions: Record<string, unknown>) => {
      await options.onChatPhase?.();
      calls.push({ slug, options: chatPhaseOptions });
      return {};
    },
  } as unknown as HarvestClient;
  const logger = (category: string): unknown => {
    const at =
      (level: string) =>
      (message: string, ...rest: unknown[]) => {
        const fields = rest.find((item) => typeof item === "object" && item !== null && !(item instanceof Error));
        logs.push({ category, level, message, ...(fields === undefined ? {} : { fields: fields as never }) });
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
    editor: options.editor ?? "claudeCode",
    ...(options.queue === undefined ? {} : { queue: options.queue }),
    client: async () => client,
    readPrompts: async (sessionId) => {
      reads.push(sessionId);
      return options.prompts?.[sessionId] ?? [];
    },
    firstPromptAt: async (sessionId) => options.firstPrompts?.[sessionId],
    setEmoji: async () => ({}),
    log: { child: (category) => logger(category) as never },
  };
  const tracker = createChatPhaseTracker(host);
  return { ...tracker, calls, reads, logs };
};

const stored = (command: string, args = "") =>
  `<command-name>/${command}</command-name><command-args>${args}</command-args>`;
const NOW = Date.parse("2026-12-14T12:00:00Z");
const DAY = 86_400_000;

describe("phaseOfPrompt for a Claude Code prompt", () => {
  it("reads the stored command form", () => {
    expect(phaseOfPrompt(stored("vw-spec-start", "demo"))).toBe("start");
    expect(phaseOfPrompt(stored("vw-spec-archive"))).toBe("wrapup");
    expect(phaseOfPrompt(stored("chat-rename", "x"))).toBeUndefined();
  });
});

describe("the tracker with editor claudeCode", () => {
  it("records the highest phase in the Claude Code list through chatPhase, with the editor", async () => {
    const { harvest, calls } = harness({
      prompts: { s1: [stored("vw-spec-start", "demo"), "talk", stored("vw-spec-iterate")] },
    });

    await harvest({ sessionId: "s1", title: "demo2" });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.slug).toBe("demo");
    expect(calls[0]?.options).toMatchObject({
      phase: "iterate",
      chatId: "s1",
      title: "demo2",
      backfill: true,
      editor: "claudeCode",
    });
    expect(typeof calls[0]?.options.setEmoji).toBe("function");
  });

  it("leaves a title with an emoji, a title with no active variant and a session with no skill alone", async () => {
    const { harvest, calls, reads } = harness({ prompts: { s1: [stored("vw-spec-start")], s3: ["hello"] } });

    await harvest({ sessionId: "s1", title: "🧪 demo" });
    await harvest({ sessionId: "s2", title: "notes" });
    await harvest({ sessionId: "s3", title: "demo" });

    expect(calls).toEqual([]);
    expect(reads).toEqual(["s3"]);
  });

  it("reads the prompts of a session once", async () => {
    const { harvest, reads } = harness({ prompts: { s1: ["hello"] } });

    await harvest({ sessionId: "s1", title: "demo" });
    await harvest({ sessionId: "s1", title: "demo" });

    expect(reads).toEqual(["s1"]);
  });

  it("touches nothing when variant.phase.titleEmoji is ignore", async () => {
    const { harvest, calls, reads } = harness({
      titleEmoji: "ignore",
      prompts: { s1: [stored("vw-spec-start")] },
    });

    await harvest({ sessionId: "s1", title: "demo" });

    expect(calls).toEqual([]);
    expect(reads).toEqual([]);
  });

  it("harvests the sessions of the window by the time of their first prompt and a wider window later", async () => {
    const { harvestWithin, calls, logs } = harness({
      prompts: { s9: [stored("vw-spec-start"), stored("vw-spec-iterate")] },
      firstPrompts: { s9: NOW - 5 * DAY },
    });
    const chat = { sessionId: "s9", title: "demo" };

    await harvestWithin([chat], { notBeforeMs: NOW - 3 * DAY, days: 3, trigger: "startup" });
    expect(calls).toEqual([]);

    await harvestWithin([chat], { notBeforeMs: NOW - 7 * DAY, days: 7, trigger: "setting changed" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options).toMatchObject({ phase: "iterate", chatId: "s9", editor: "claudeCode" });
    const done = logs.filter((line) => line.message === "done");
    expect(done[0]?.fields).toMatchObject({ editor: "claudeCode", days: 3, outside: 1 });
    expect(done[1]?.fields).toMatchObject({ editor: "claudeCode", days: 7, recorded: 1 });
  });

  it("carries the editor and the session id in the harvest and the phase lines", async () => {
    const { harvest, record, logs } = harness({
      prompts: { s1: [stored("vw-spec-start"), stored("vw-spec-iterate")] },
    });

    await harvest({ sessionId: "s1", title: "demo2" });
    await record({ chatId: "s2", emoji: "not-an-emoji", title: "demo" });

    const harvested = logs.find((line) => line.message === "harvested");
    expect(harvested?.category).toBe("harvest");
    expect(harvested?.fields).toEqual({
      title: "demo2",
      chatId: "s1",
      editor: "claudeCode",
      skillRefs: 2,
      highestSkill: "vw-spec-iterate",
      phase: "iterate",
    });
    const skipped = logs.find((line) => line.category === "phase");
    expect(skipped?.fields).toMatchObject({ chatId: "s2", editor: "claudeCode" });
  });

  it("leaves the lines of a Cursor tracker without an editor field", async () => {
    const { harvest, calls, logs } = harness({ editor: "cursor", prompts: { c1: ["/vw-spec-start demo"] } });

    await harvest({ sessionId: "c1", title: "demo" });

    expect(calls[0]?.options.editor).toBeUndefined();
    expect(logs.find((line) => line.message === "harvested")?.fields).not.toHaveProperty("editor");
  });

  it("never overlaps a write with the write of another tracker on the same queue", async () => {
    const queue = createWriteQueue();
    let running = 0;
    let overlapped = false;
    const slow = async () => {
      running += 1;
      overlapped ||= running > 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
      running -= 1;
    };
    const claude = harness({ queue, onChatPhase: slow, prompts: { s1: [stored("vw-spec-start")] } });
    const cursor = harness({ queue, editor: "cursor", onChatPhase: slow, prompts: { c1: ["/vw-spec-start"] } });

    await Promise.all([
      claude.harvest({ sessionId: "s1", title: "demo" }),
      cursor.harvest({ sessionId: "c1", title: "demo" }),
    ]);

    expect(claude.calls).toHaveLength(1);
    expect(cursor.calls).toHaveLength(1);
    expect(overlapped).toBe(false);
  });
});
