import { SPEC_PHASES, type SpecPhase } from "variant-config";

/** The global option, as help and the completion scripts name it. */
export const CHAT_PHASE_FLAG = {
  name: "chat-phase",
  placeholder: "<phase>",
  description: `Report a spec phase of the chat as soon as the variant exists: ${SPEC_PHASES.join(", ")}`,
} as const;

/**
 * Specification: openspec/specs/variant-cli/global-options/spec.md
 *
 * Takes the global chat phase option (`--chat-phase <phase>`, `--chat-phase=<phase>`) out of the arguments, wherever it
 * stands, so no command definition lists it. The last one given wins. A missing, empty, flag-like or unknown phase
 * fails and names the eight phases.
 */
export const takeChatPhase = (argv: string[]): { args: string[]; phase?: SpecPhase } => {
  const args: string[] = [];
  let phase: SpecPhase | undefined;
  const phases = SPEC_PHASES.join(", ");
  const known = (value: string): SpecPhase => {
    const found = SPEC_PHASES.find((candidate) => candidate === value);
    if (found === undefined) {
      throw new Error(`Unknown phase: ${value}. Use one of ${phases}.`);
    }
    return found;
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (arg.startsWith("--chat-phase=")) {
      const value = arg.slice("--chat-phase=".length);
      if (value === "") {
        throw new Error(`--chat-phase requires a phase. Use one of ${phases}.`);
      }
      phase = known(value);
      continue;
    }
    if (arg !== "--chat-phase") {
      args.push(arg);
      continue;
    }
    const value = argv[index + 1];
    if (value === undefined || value === "" || value.startsWith("-")) {
      throw new Error(`--chat-phase requires a phase. Use one of ${phases}.`);
    }
    phase = known(value);
    index += 1;
  }
  return phase === undefined ? { args } : { args, phase };
};
