import { describe, expect, it } from "bun:test";
import {
  highestPhase,
  isSingleEmoji,
  resolveSpecPhaseEmoji,
  SPEC_PHASE_EMOJI,
  SPEC_PHASES,
  specPhaseEmoji,
  specPhaseOfEmoji,
  specPhaseRank,
} from "./spec-phase.js";

describe("spec phases", () => {
  it("lists the eight phases from lowest to highest", () => {
    expect([...SPEC_PHASES]).toEqual([
      "start",
      "start-done",
      "iterate",
      "iterate-done",
      "pipeline",
      "pipeline-done",
      "wrapup",
      "wrapup-done",
    ]);
  });

  it("gives each phase its emoji", () => {
    expect(SPEC_PHASE_EMOJI).toEqual({
      start: "▶️",
      "start-done": "⏯️",
      iterate: "🔨",
      "iterate-done": "🧪",
      pipeline: "🚦",
      "pipeline-done": "🟢",
      wrapup: "📦",
      "wrapup-done": "🎁",
    });
    expect(specPhaseEmoji("pipeline")).toBe("🚦");
  });

  it("ranks a phase by its place in the order", () => {
    expect(specPhaseRank("start")).toBe(0);
    expect(specPhaseRank("wrapup-done")).toBe(7);
  });

  it("picks the later of two phases", () => {
    expect(highestPhase("iterate", "start-done")).toBe("iterate");
    expect(highestPhase("start-done", "iterate")).toBe("iterate");
    expect(highestPhase("pipeline", "pipeline")).toBe("pipeline");
  });

  it("looks an emoji up in a given table", () => {
    const table = resolveSpecPhaseEmoji({ iterate: "🛠️" });

    expect(specPhaseEmoji("iterate", table)).toBe("🛠️");
    expect(specPhaseEmoji("pipeline", table)).toBe("🚦");
  });

  it("resolves overrides over the default table without changing it", () => {
    expect(resolveSpecPhaseEmoji(undefined)).toEqual({ ...SPEC_PHASE_EMOJI, final: "✔️" });
    expect(resolveSpecPhaseEmoji({ start: "🏁" }).start).toBe("🏁");
    expect(SPEC_PHASE_EMOJI.start).toBe("▶️");
  });

  it("knows exactly one emoji from anything else", () => {
    for (const value of ["🔨", "▶️", "🇳🇱", "👍🏽", "👩‍💻"]) {
      expect(isSingleEmoji(value)).toBe(true);
    }
    for (const value of ["", "a", "7", "ok", "🔨🧪", "🔨 ", "#"]) {
      expect(isSingleEmoji(value)).toBe(false);
    }
  });

  it("treats an absent phase as the lowest", () => {
    expect(highestPhase(undefined, "start")).toBe("start");
    expect(highestPhase("start", undefined)).toBe("start");
    expect(highestPhase(undefined, undefined)).toBeUndefined();
  });
});

describe("specPhaseOfEmoji", () => {
  it("finds the phase an emoji belongs to in the default table", () => {
    expect(specPhaseOfEmoji(SPEC_PHASE_EMOJI.iterate)).toBe("iterate");
    expect(specPhaseOfEmoji(SPEC_PHASE_EMOJI["wrapup-done"])).toBe("wrapup-done");
  });

  it("reads the table it is given", () => {
    const table = resolveSpecPhaseEmoji({ iterate: "🛠️" });

    expect(specPhaseOfEmoji("🛠️", table)).toBe("iterate");
    expect(specPhaseOfEmoji(SPEC_PHASE_EMOJI.iterate, table)).toBeUndefined();
  });

  it("is undefined for an emoji no phase uses", () => {
    expect(specPhaseOfEmoji("🎉")).toBeUndefined();
    expect(specPhaseOfEmoji("")).toBeUndefined();
  });
});
