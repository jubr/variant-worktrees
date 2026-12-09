const ALIASES = new Set(["yes", "no", "true", "false", "1", "0"]);

const REPLACEMENT = { file: "variants-yaml", mise: "mise-variant" } as const;

type OldName = keyof typeof REPLACEMENT;

/** `true`/`1`/`yes` and `false`/`0`/`no` compare as the same choice. Other tokens stay as written. */
const canonical = (value: string): string => {
  if (value === "yes" || value === "true" || value === "1") {
    return "yes";
  }
  if (value === "no" || value === "false" || value === "0") {
    return "no";
  }
  return value;
};

const given = (args: readonly string[], name: string): string | undefined => {
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === `--${name}`) {
      return args[index + 1];
    }
    const prefix = `--${name}=`;
    if (arg?.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }
  }
  return undefined;
};

/**
 * Rewrites the deprecated `init` and `bootstrap` flags `--file` and `--mise` to `--variants-yaml` and
 * `--mise-variant`. `--help` is left alone. A different value on the old and new flag is an error.
 */
export const rewriteDeprecatedInitFlags = (args: string[]): { args: string[]; warnings: string[] } => {
  if (!args.includes("init") && !args.includes("bootstrap")) {
    return { args, warnings: [] };
  }
  if (args.includes("--help") || args.includes("-h")) {
    return { args, warnings: [] };
  }

  const warnings: string[] = [];
  const warned = new Set<string>();
  const old = new Map<string, string>();
  const out: string[] = [];

  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? "";
    const negated = /^--no-(file|mise)$/.exec(arg);
    const exact = /^--(file|mise)$/.exec(arg);
    const assigned = /^--(file|mise)=(.*)$/.exec(arg);
    const name = (negated?.[1] ?? exact?.[1] ?? assigned?.[1]) as OldName | undefined;
    if (name === undefined) {
      out.push(arg);
      continue;
    }
    const replacement = REPLACEMENT[name];
    let value: string;
    if (negated) {
      value = "no";
    } else if (assigned) {
      value = assigned[2] ?? "";
    } else {
      const next = args[index + 1];
      if (next !== undefined && ALIASES.has(next)) {
        value = next;
        index += 1;
      } else {
        value = "yes";
      }
    }
    if (!warned.has(name)) {
      warned.add(name);
      warnings.push(`--${name} is deprecated; use --${replacement}`);
    }
    const previous = old.get(replacement);
    if (previous !== undefined && canonical(previous) !== canonical(value)) {
      throw new Error(`--${name} and --${replacement} disagree.`);
    }
    old.set(replacement, value);
  }

  for (const [replacement, value] of old) {
    const current = given(out, replacement);
    if (current !== undefined && canonical(current) !== canonical(value)) {
      const name = replacement === "variants-yaml" ? "file" : "mise";
      throw new Error(`--${name} and --${replacement} disagree.`);
    }
    if (current === undefined) {
      out.push(`--${replacement}=${value}`);
    }
  }
  return { args: out, warnings };
};
