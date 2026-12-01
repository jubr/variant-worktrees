import { describe, expect, it } from "bun:test";
import { highestPhase, SPEC_PHASE_EMOJI, SPEC_PHASES, specPhaseEmoji, specPhaseRank } from "./spec-phase.js";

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

  it("treats an absent phase as the lowest", () => {
    expect(highestPhase(undefined, "start")).toBe("start");
    expect(highestPhase("start", undefined)).toBe("start");
    expect(highestPhase(undefined, undefined)).toBeUndefined();
  });
});
