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

/** The default quiet mark of earlier chats after `wrapup-done`. Not a spec phase. */
export const DEFAULT_FINAL_EMOJI = "✔️";

/** The emoji of every phase, plus the quiet mark `final`, as configured through `variant.phase.emoji`. */
export type SpecPhaseEmojiTable = Readonly<Record<SpecPhase, string> & { final: string }>;

/** The emoji of a phase in `table`, the default table when none is given. */
export const specPhaseEmoji = (
  phase: SpecPhase,
  table: Readonly<Record<SpecPhase, string>> = SPEC_PHASE_EMOJI,
): string => table[phase];

/** The default table with the phases of `overrides` replaced: always all eight phases. */
/** The phase whose emoji in `table` is `emoji`, or none when no phase uses it. */
export const specPhaseOfEmoji = (
  emoji: string,
  table: Readonly<Record<SpecPhase, string>> = SPEC_PHASE_EMOJI,
): SpecPhase | undefined => SPEC_PHASES.find((phase) => table[phase] === emoji);

export const resolveSpecPhaseEmoji = (
  overrides: Readonly<Partial<Record<SpecPhase | "final", string>>> | undefined,
): SpecPhaseEmojiTable => ({
  ...SPEC_PHASE_EMOJI,
  final: DEFAULT_FINAL_EMOJI,
  ...overrides,
});

const PICTOGRAPHIC = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;

/**
 * Whether `value` is exactly one emoji: one grapheme that starts with a pictographic character or a flag. The same rule
 * as `withLeadingEmoji` in chat-renamer-api, which cannot be imported here; digits and ASCII symbols are no emoji.
 */
export const isSingleEmoji = (value: string): boolean => {
  const graphemes = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value));
  return graphemes.length === 1 && PICTOGRAPHIC.test(value);
};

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
