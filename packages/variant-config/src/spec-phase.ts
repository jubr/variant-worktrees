/**
 * The phases of the spec workflow, lowest to highest, and the emoji of each. The order decides which phase of a variant
 * is the highest, so a phase never moves backwards.
 * Specification: openspec/specs/variant-api/chat-phase/spec.md
 */
export const SPEC_PHASES = [
  "start",
  "start-done",
  "iterate",
  "iterate-done",
  "pipeline",
  "pipeline-done",
  "wrapup",
  "wrapup-done",
] as const;

export type SpecPhase = (typeof SPEC_PHASES)[number];

export const SPEC_PHASE_EMOJI: Readonly<Record<SpecPhase, string>> = {
  start: "▶️",
  "start-done": "⏯️",
  iterate: "🔨",
  "iterate-done": "🧪",
  pipeline: "🚦",
  "pipeline-done": "🟢",
  wrapup: "📦",
  "wrapup-done": "🎁",
};

export const specPhaseEmoji = (phase: SpecPhase): string => SPEC_PHASE_EMOJI[phase];

/** The place of a phase in the order; `start` is 0. */
export const specPhaseRank = (phase: SpecPhase): number => SPEC_PHASES.indexOf(phase);

/** The later of two phases. An absent phase is lower than every phase. */
export const highestPhase = (a: SpecPhase | undefined, b: SpecPhase | undefined): SpecPhase | undefined => {
  if (a === undefined) {
    return b;
  }
  if (b === undefined) {
    return a;
  }
  return specPhaseRank(b) > specPhaseRank(a) ? b : a;
};
