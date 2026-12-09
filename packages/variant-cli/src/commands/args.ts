import type { CommandDefinition } from "variant-api/commands";

/**
 * The arguments `execute()` receives for a command line: every flag the definition declares that was given, and the
 * global slug when the definition takes one. A command that takes no slug ignores it. A required argument that is
 * missing is an error that names its flag.
 */
const flagOf = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** `true`/`1` and `false`/`0` are `yes` and `no`. Anything else stays for the choice check. */
const yesNoToken = (value: unknown): string => {
  const token = String(value);
  if (token === "true" || token === "1") {
    return "yes";
  }
  if (token === "false" || token === "0") {
    return "no";
  }
  return token;
};

const isYesNo = (values: readonly string[] | undefined): boolean =>
  values?.length === 2 && values.includes("yes") && values.includes("no");

export const collectArgs = (
  definition: CommandDefinition,
  flags: Record<string, unknown>,
  slug?: string,
): Record<string, unknown> => {
  const args: Record<string, unknown> = {};
  for (const arg of definition.args) {
    const value = arg.name === "slug" ? slug : flags[arg.name];
    // AIDEV-NOTE: cleye has no required flags, so a mandatory one is checked here, before `execute()`; a blank value counts as missing.
    if (arg.required && (value === undefined || (typeof value === "string" && value.trim() === ""))) {
      throw new Error(`--${flagOf(arg.name)} is required.`);
    }
    if (value !== undefined) {
      const token = arg.type === "choice" && isYesNo(arg.values) ? yesNoToken(value) : value;
      if (arg.type === "choice" && !(arg.values ?? []).includes(String(token))) {
        throw new Error(`--${flagOf(arg.name)} must be one of ${(arg.values ?? []).join(", ")}.`);
      }
      args[arg.name] = token;
    }
  }
  return args;
};
