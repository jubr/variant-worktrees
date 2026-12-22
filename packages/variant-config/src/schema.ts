import { isAbsolute } from "node:path";
import { ChatRenamerConfigSchema } from "chat-renamer-config/schema";
import { z } from "zod/v4";
import { isSingleEmoji, SPEC_PHASES, type SpecPhaseEmojiTable } from "./spec-phase.js";
import { parseLocalStamp } from "./stamp.js";

export const DbTypeSchema = z.enum(["postgres", "mysql", "sqlite"]);
export type DbType = z.infer<typeof DbTypeSchema>;

/** A TCP port: shared by the database settings and the runtime state of watches. */
export const PortSchema = z.number().int().positive();

/** One schema per tenant. Exactly one of `tenants` and `tenantsCmd`. */
export const DbMultiSchema = z
  .strictObject({
    /** Start of every tenant schema. `${slug}` is filled in later. Default `v_${slug}-`. */
    schemaPrefix: z.string().min(1).default("v_${slug}-"),
    /** Literal tenant list, commas or whitespace. Not together with `tenantsCmd`. */
    tenants: z.string().min(1).optional(),
    /** Shell command whose output is the tenant list. Not together with `tenants`. */
    tenantsCmd: z.string().min(1).optional(),
  })
  .superRefine((multi, context) => {
    const listed = multi.tenants !== undefined;
    const commanded = multi.tenantsCmd !== undefined;
    if (listed && commanded) {
      context.addIssue({ code: "custom", message: "db.multi accepts tenants or tenantsCmd, not both" });
    }
    if (!listed && !commanded) {
      context.addIssue({
        code: "custom",
        path: ["tenants"],
        message: "db.multi.tenants or db.multi.tenantsCmd is required",
      });
    }
  });
export type DbMulti = z.infer<typeof DbMultiSchema>;

/** A port in `variants.yaml`: a positive integer, a digit string, or one `${NAME}` template. */
const configPortSchema = z.union([PortSchema, z.string().regex(/^(\d+|\$\{[A-Za-z_][A-Za-z0-9_]*\})$/)]);

export const DbConfigSchema = z.strictObject({
  type: DbTypeSchema.optional(),
  url: z.string().min(1).optional(),
  host: z.string().min(1).optional(),
  port: configPortSchema.optional(),
  user: z.string().min(1).optional(),
  password: z.string().optional(),
  database: z.string().min(1).optional(),
  schema: z.string().min(1).optional(),
  ssl: z.boolean().optional(),
  multi: DbMultiSchema.optional(),
});
export type DbConfig = z.infer<typeof DbConfigSchema>;

/** The SQLite file when `db.database` is not set: one file per slug, relative to that slug's worktree. */
export const DEFAULT_SQLITE_DATABASE = ".cache/variants/${slug}.sqlite";

/** Template of the URL of a Vite watch. `${slug}`, `${abbr}` and `${port}` are placeholders. */
export const DEFAULT_URL = "http://${slug}.${abbr}.localhost:${port}";

/** A relative path that stays below its base directory: not absolute, never `..`. */
const insideDirectory = (value: string): boolean => !isAbsolute(value) && !value.split(/[\\/]/).includes("..");
const relativeDirectory = z.string().min(1).refine(insideDirectory, "must be relative and stay inside the worktree");

/** A file or directory name: no path separator, not `.` or `..`. */
const plainName = z
  .string()
  .min(1)
  .refine((value) => !/[\\/]/.test(value) && value !== "." && value !== "..", "must be a plain name");

/** A map of environment variable names to templated values. */
const envMapSchema = z.record(z.string().min(1), z.string());

/** The environment of a watch: the file copied for a variant, and the values for commands and that copy. */
export const WatchEnvSchema = z.strictObject({
  /** Environment file relative to the watch directory, copied for a variant to `<worktree>/<dir>/<sourceFile>`. */
  sourceFile: relativeDirectory.optional(),
  /** Templated values for the watch's commands and, when it is created, the copy of `sourceFile`. */
  overrides: envMapSchema.optional(),
});
export type WatchEnv = z.infer<typeof WatchEnvSchema>;

/** Key of a watch: starts with a letter, then letters, digits, `-` and `_`. */
export const WATCH_KEY = /^[A-Za-z][A-Za-z0-9_-]*$/;

/** Key of the watch that `variant ui` records for itself in the runtime state of `main`; no project may define it. */
export const UI_WATCH_KEY = "variant-ui";

/** The segment of environment variables derived from a watch key: `my-api` becomes `MY_API`. */
export const envSegment = (key: string): string => key.toUpperCase().replace(/[^A-Z0-9]/g, "_");

/** The environment segment of the `variant.ui` settings: `VARIANT_UI_PORT` is `variant.ui.port`. No watch key may use it. */
export const UI_ENV_SEGMENT = "UI";

/** The environment override of `variant.ui.port`. */
export const UI_PORT_ENV = `VARIANT_${UI_ENV_SEGMENT}_PORT`;

/**
 * How a watch runs under `up`. Everything else about the container (base image, build, files, web server) is the
 * business of the Dockerfile.
 */
export const WatchContainerSchema = z.strictObject({
  /** Relative to the worktree, built with the worktree as context. */
  dockerfile: z.string().min(1),
  /** Port inside the container; 80 when absent. */
  internalPort: PortSchema.optional(),
});
export type WatchContainer = z.infer<typeof WatchContainerSchema>;

/** Whether a watch's process is given a terminal. `tty` so it prints color; `no-tty` keeps pipes. */
export const WatchOutputModeSchema = z.enum(["tty", "no-tty"]);
export type WatchOutputMode = z.infer<typeof WatchOutputModeSchema>;

export const WatchOutputSchema = z.strictObject({
  mode: WatchOutputModeSchema.optional(),
});
export type WatchOutput = z.infer<typeof WatchOutputSchema>;

export const VariantWatchSchema = z.strictObject({
  /** What the watch runs; only a label (autodetection sets it and names a root-level watch after it). */
  kind: z.enum(["vite", "nestjs"]).optional(),
  /** Relative to the worktree; the key of the watch when absent. */
  dir: z.string().min(1).optional(),
  up: z.string().min(1).optional(),
  watch: z.string().min(1).optional(),
  /** URL template of the watch; `${slug}`, `${abbr}` and `${port}` are placeholders. */
  url: z.string().min(1).optional(),
  env: WatchEnvSchema.optional(),
  /** Shell command that runs in `dir` when `dir` has no `node_modules`. */
  install: z.string().min(1).optional(),
  /** URL path that answers with a success status when the watch serves. */
  ready: z.string().startsWith("/").optional(),
  /** `tty` gives the process a terminal so it prints color. `no-tty` keeps pipes. Absent: the caller chooses. */
  output: WatchOutputSchema.optional(),
  container: WatchContainerSchema.optional(),
});
/** A watch as written in `variants.yaml`: `dir` may be absent. */
export type VariantWatchConfig = z.infer<typeof VariantWatchSchema>;
/** A watch as resolved: `dir` is always set. */
export type VariantWatch = Omit<VariantWatchConfig, "dir"> & { dir: string };

/**
 * Prefix of every name derived from a variant slug: `<prefix><slug>`. It carries its own leading character and
 * connector, so worktree directories (and later database schemas and the like) are `_v-<slug>` by default.
 */
export const DEFAULT_PREFIX = "_v-";

/** A prefix: non-empty, without a path separator. */
const prefixSchema = z
  .string()
  .min(1)
  .refine((value) => !/[\\/]/.test(value), "prefix must not contain a path separator");

const seconds = z.number().int().nonnegative();

/** A step name: letters, digits, `-` and `_`, 2 to 20 characters, so `VARIANT_STEP_<NAME>` can skip the step. */
export const STEP_NAME = /^[A-Za-z0-9_-]{2,20}$/;

/** Builtin steps in flow order. A user step of the same name overlays that step. */
export const BUILTIN_STEPS = ["create", "provision", "seed", "watch", "down", "deprovision", "implode"] as const;
export type BuiltinStepName = (typeof BUILTIN_STEPS)[number];
const BUILTIN_STEP_NAMES = new Set<string>(BUILTIN_STEPS);

/** The command `variant config` prints for a builtin step the project did not replace. */
export const builtinStepCommand = (name: string): string => `\${builtin.step.${name}}`;
/** A project abbreviation: lowercase letters and digits, optionally separated by single hyphens. */
export const ABBR_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const filterLinesRegexSchema = z
  .string()
  .min(1)
  .refine((value) => {
    try {
      new RegExp(value);
      return true;
    } catch {
      return false;
    }
  }, "must be a valid regular expression");

/** Copies a former `run` onto `cmd` when `cmd` is absent. `run` stays, so the loader warns and drops it. */
const adoptRun = (value: unknown): unknown => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  const step = value as Record<string, unknown>;
  if (step.cmd === undefined && typeof step.run === "string") {
    step.cmd = step.run;
  }
  return step;
};

export const VariantStepSchema = z.preprocess(
  adoptRun,
  z.strictObject({
    cmd: z.string().min(1).optional(),
    /** Relative to the worktree. */
    dir: relativeDirectory.optional(),
    env: envMapSchema.optional(),
    /** Regular expression: only matching output lines are printed. */
    filterLinesRegex: filterLinesRegexSchema.optional(),
    runBefore: z.string().regex(STEP_NAME).optional(),
    runAfter: z.string().regex(STEP_NAME).optional(),
  }),
);
export type VariantStep = z.infer<typeof VariantStepSchema>;

/** A step as `variant config` prints it: every builtin is present and custom steps sit at their placement. */
export interface ResolvedStep {
  cmd: string;
  dir?: string;
  env?: Record<string, string>;
  filterLinesRegex?: string;
  runBefore?: string;
  runAfter?: string;
}

const stepFields = (step: VariantStep, cmd: string): ResolvedStep => ({
  cmd,
  ...(step.dir !== undefined ? { dir: step.dir } : {}),
  ...(step.env !== undefined ? { env: step.env } : {}),
  ...(step.filterLinesRegex !== undefined ? { filterLinesRegex: step.filterLinesRegex } : {}),
  ...(step.runBefore !== undefined ? { runBefore: step.runBefore } : {}),
  ...(step.runAfter !== undefined ? { runAfter: step.runAfter } : {}),
});

/**
 * Merges `variant.steps` onto the builtin steps.
 * AIDEV-NOTE: `runAfter` siblings keep file order, earliest closest to the anchor. `runBefore` siblings keep file
 * order, latest closest to the anchor.
 */
export const resolveSteps = (steps: Record<string, VariantStep> | undefined): Record<string, ResolvedStep> => {
  const user = steps ?? {};
  const builtins: Record<string, ResolvedStep> = {};
  for (const name of BUILTIN_STEPS) {
    const overlay = user[name];
    builtins[name] = overlay
      ? stepFields(overlay, overlay.cmd ?? builtinStepCommand(name))
      : { cmd: builtinStepCommand(name) };
  }
  const order: string[] = [...BUILTIN_STEPS];
  const pending = Object.keys(user).filter((name) => !BUILTIN_STEP_NAMES.has(name));
  const placed = new Set<string>(BUILTIN_STEPS);
  let spins = pending.length * pending.length + 1;
  while (pending.length > 0 && spins > 0) {
    const name = pending[0] as string;
    const step = user[name] as VariantStep;
    const anchor = (step.runAfter ?? step.runBefore) as string;
    if (!placed.has(anchor)) {
      pending.push(pending.shift() as string);
      spins -= 1;
      continue;
    }
    pending.shift();
    if (step.runAfter !== undefined) {
      let index = order.indexOf(anchor);
      while (index + 1 < order.length && user[order[index + 1] as string]?.runAfter === anchor) {
        index += 1;
      }
      order.splice(index + 1, 0, name);
    } else {
      order.splice(order.indexOf(anchor), 0, name);
    }
    placed.add(name);
  }
  const resolved: Record<string, ResolvedStep> = {};
  for (const name of order) {
    const builtin = builtins[name];
    const step = user[name];
    resolved[name] = builtin ?? stepFields(step as VariantStep, (step as VariantStep).cmd ?? builtinStepCommand(name));
  }
  return resolved;
};

const stepNameSchema = z.string().regex(STEP_NAME, "must hold only letters, digits, - and _ and be 2 to 20 characters");

const VariantStepsSchema = z.record(stepNameSchema, VariantStepSchema);

export const DEFAULT_BASE_BRANCH = "main";
export const DEFAULT_BRANCH_PREFIXES: readonly string[] = ["feat/", "fix/"];
/** The range of ports that free ports of watches and of the `variant ui` server are picked from. */
export const DEFAULT_PORT_RANGE = "42000-42999";
const PORT_RANGE = /^(\d+)-(\d+)$/;
const LOWEST_RANGE_PORT = 1024;
const HIGHEST_RANGE_PORT = 65535;

export interface PortRange {
  low: number;
  high: number;
}

/** `<low>-<high>` as numbers; nothing when it is not of that form or an end is outside 1024 to 65535 or low exceeds high. */
export const parsePortRange = (range: string): PortRange | undefined => {
  const match = PORT_RANGE.exec(range);
  if (!match) {
    return undefined;
  }
  const low = Number(match[1]);
  const high = Number(match[2]);
  const inside = (port: number): boolean => port >= LOWEST_RANGE_PORT && port <= HIGHEST_RANGE_PORT;
  return inside(low) && inside(high) && low <= high ? { low, high } : undefined;
};

export const VariantPortsSchema = z.strictObject({
  /** `<low>-<high>`, both ends from 1024 to 65535; default `42000-42999`. */
  range: z
    .string()
    .refine(
      (value) => parsePortRange(value) !== undefined,
      "must be <low>-<high>, both from 1024 to 65535, low not above high",
    )
    .optional(),
});
export const DEFAULT_STORAGE_DIR = ".storage";
export const DEFAULT_STORAGE_ENV_VAR = "STORAGE_ROOT";
export const DEFAULT_MAX_DIFF_LINES = 200;

export const VariantStorageSchema = z.strictObject({
  dir: relativeDirectory.optional(),
  /** Name of the variable that carries the absolute storage directory. */
  envVarName: z.string().min(1).optional(),
});

export const VariantSuperviseSchema = z.strictObject({
  startDelaySeconds: seconds.optional(),
  readyTimeoutSeconds: seconds.optional(),
  /** How often a watch, attached or detached, checks that its worktree is still there. 0 turns the check off. */
  checkoutPollSeconds: seconds.optional(),
});

/** Settings of the `variant ui` server. The environment override of `variant.ui.<name>` is `VARIANT_UI_<NAME>`. */
/** Settings of Mise, which supplies the environment and is augmented by `variant init`. */
export const VariantMiseSchema = z.strictObject({
  /** The Mise executable, when it is not on `PATH`; the editor setting `variant.mise.binPath` wins. */
  binPath: z.string().min(1).optional(),
});

export const VariantUiSchema = z.strictObject({
  /** Port the server listens on; `VARIANT_UI_PORT` wins. Absent: a free port of `variant.ports.range`. */
  port: PortSchema.optional(),
});

export const VariantImplodeSchema = z.strictObject({
  /**
   * Glob patterns of paths removed before the report: matched from the project directory and from each watch
   * directory; `${slug}` is replaced; tracked files stay.
   */
  preRm: z.array(relativeDirectory).optional(),
  /** Tracked files whose local modifications are discarded. */
  discard: z.array(plainName).optional(),
  requireMerged: z.boolean().optional(),
  maxDiffLines: z.number().int().nonnegative().optional(),
});

/** The emoji of some spec phases, and of the quiet mark `final`; the keys left out keep their default. */
const PHASE_EMOJI_KEYS = [...SPEC_PHASES, "final"] as const;
const PhaseEmojiSchema = z.partialRecord(
  z.enum(PHASE_EMOJI_KEYS),
  z.string().refine(isSingleEmoji, { message: "must be exactly one emoji" }),
);

/** Settings of the spec phases of `variant chat phase`. Strict: a later setting joins `emoji` here. */
const VariantPhaseSchema = z.strictObject({
  /** Replaces the emoji of the named phases. */
  emoji: PhaseEmojiSchema.optional(),
  /** Whether the views show the phase emoji. */
  treeEmoji: z.enum(["show", "hide"]).optional(),
  /** Whether a phase edits chat titles; `ignore` gates every such edit. */
  titleEmoji: z.enum(["update", "ignore"]).optional(),
  /** Whether `wrapup-done` quiets the other listed chats; `ignore` leaves those titles alone. */
  finalEmoji: z.enum(["update", "ignore"]).optional(),
});

export const VariantRuntimeSchema = z
  .strictObject({
    /** The main git checkout the worktrees are made from; default: detected. */
    main: z.string().min(1).optional(),
    /** The directory that holds the worktrees; default: the directory of a parent `AGENTS.md` symlink, else `main`. */
    root: z.string().min(1).optional(),
    /** Short project label for hostnames and `${abbr}` in `open` templates. Derived from the checkout name when absent. */
    abbr: z
      .string()
      .regex(ABBR_PATTERN, "must be lowercase letters and digits, optionally separated by single -")
      .optional(),
    prefix: prefixSchema.optional(),
    /** Branch that new variant branches start from, and that a variant is merged into before it is imploded. */
    baseBranch: z.string().min(1).optional(),
    /** The first prefixes a new branch; all of them are removed when a slug is derived from a branch. */
    branchPrefixes: z.array(z.string().min(2).endsWith("/")).min(1).optional(),
    /** The spec phases of `variant chat phase`. */
    phase: VariantPhaseSchema.optional(),
    containerEngine: z.enum(["docker", "podman"]).optional(),
    /** Whether URLs are opened in the browser. `VARIANT_OPEN=0` wins. */
    open: z.boolean().optional(),
    /** The range free ports are picked from; no port is reserved. */
    ports: VariantPortsSchema.optional(),
    storage: VariantStorageSchema.optional(),
    steps: VariantStepsSchema.optional(),
    supervise: VariantSuperviseSchema.optional(),
    implode: VariantImplodeSchema.optional(),
    ui: VariantUiSchema.optional(),
    mise: VariantMiseSchema.optional(),
    /** Keyed by watch name; the key is the name in runtime state, templates and environment variables. */
    watches: z
      .record(
        z.string().regex(WATCH_KEY, "must start with a letter and hold letters, digits, - and _"),
        VariantWatchSchema,
      )
      .optional(),
  })
  .superRefine((variant, context) => {
    const steps = variant.steps ?? {};
    const stepSegments = new Map<string, string>();
    for (const [name, step] of Object.entries(steps)) {
      const segment = envSegment(name);
      const other = stepSegments.get(segment);
      if (other !== undefined && other !== name) {
        context.addIssue({
          code: "custom",
          path: ["steps", name],
          message: `steps ${other} and ${name} share the environment variable segment ${segment}`,
        });
      }
      stepSegments.set(segment, name);
      const builtin = BUILTIN_STEP_NAMES.has(name);
      if (step.runBefore !== undefined && step.runAfter !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["steps", name],
          message: `step ${name} sets both runBefore and runAfter`,
        });
      }
      if (builtin && (step.runBefore !== undefined || step.runAfter !== undefined)) {
        context.addIssue({
          code: "custom",
          path: ["steps", name],
          message: `builtin step ${name} cannot set runBefore or runAfter`,
        });
      }
      if (!builtin && step.cmd === undefined) {
        context.addIssue({
          code: "custom",
          path: ["steps", name, "cmd"],
          message: `step ${name} requires cmd`,
        });
      }
      if (!builtin && step.runBefore === undefined && step.runAfter === undefined) {
        context.addIssue({
          code: "custom",
          path: ["steps", name],
          message: `step ${name} requires runBefore or runAfter`,
        });
      }
      const placement = step.runBefore ?? step.runAfter;
      if (placement === name) {
        context.addIssue({
          code: "custom",
          path: ["steps", name],
          message: `step ${name} cannot place itself`,
        });
      } else if (placement !== undefined && !BUILTIN_STEP_NAMES.has(placement) && steps[placement] === undefined) {
        context.addIssue({
          code: "custom",
          path: ["steps", name],
          message: placement,
        });
      }
    }
    const watches = variant.watches ?? {};
    if (UI_WATCH_KEY in watches) {
      context.addIssue({
        code: "custom",
        path: ["watches", UI_WATCH_KEY],
        message: `the watch key ${UI_WATCH_KEY} is reserved for the variant ui server`,
      });
    }
    const segments = new Map<string, string>();
    for (const key of Object.keys(watches)) {
      const segment = envSegment(key);
      if (segment === UI_ENV_SEGMENT) {
        context.addIssue({
          code: "custom",
          path: ["watches", key],
          message: `the watch key ${key} is reserved: its port variable ${UI_PORT_ENV} belongs to the variant ui server`,
        });
      }
      const other = segments.get(segment);
      if (other !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["watches", key],
          message: `watches ${other} and ${key} share the environment variable segment ${segment}`,
        });
      }
      segments.set(segment, key);
    }
  });
export type VariantRuntime = z.infer<typeof VariantRuntimeSchema>;

export const VariantsConfigSchema = z
  .strictObject({
    db: DbConfigSchema.optional(),
    variant: VariantRuntimeSchema.optional(),
    /** Options of the Cursor chat renamer. The full set and its validation are owned by chat-renamer-config. */
    chatRenamer: ChatRenamerConfigSchema.optional(),
  })
  .superRefine((config, context) => {
    if (config.db && !config.db.url && config.db.type !== "sqlite" && !config.db.host) {
      context.addIssue({
        code: "custom",
        path: ["db", "host"],
        message: "db.host is required when db.url is absent and type is not sqlite",
      });
    }
  });
export type VariantsConfig = z.infer<typeof VariantsConfigSchema>;

/** A port written literally, or as a `${NAME}` template that is replaced from the environment when the file is read. */
const portOrTemplateSchema = configPortSchema;

/** The database settings of a running variant: `db`, except that the port may be an environment template. */
export const RuntimeDbSchema = DbConfigSchema.omit({ multi: true }).extend({
  port: portOrTemplateSchema.optional(),
});

/** Local wall time `YYYY-MM-DD_HH:MM:SS`, zero-padded, 24-hour, no timezone suffix. */
const localStampSchema = z.string().refine((value): boolean => parseLocalStamp(value) !== undefined, {
  message: "expected YYYY-MM-DD_HH:MM:SS",
});

/** What is known about one running watch of a variant. */
export const RuntimeWatchSchema = z.strictObject({
  port: PortSchema.optional(),
  pid: z.number().int().positive().optional(),
  url: z.string().min(1).optional(),
  startedAt: localStampSchema.optional(),
});
export type RuntimeWatch = z.infer<typeof RuntimeWatchSchema>;

/** The spec phase a chat reported, with the title of the chat when it is known. */
export const RuntimeChatSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  phase: z.enum(SPEC_PHASES),
});
export type RuntimeChat = z.infer<typeof RuntimeChatSchema>;

/** The chats that reported a phase of a variant, by editor. */
export const RuntimeChatsSchema = z.strictObject({
  /** Cursor chats, most recently reported first. */
  cursor: z.array(RuntimeChatSchema).optional(),
  /** Claude Code sessions, most recently reported first. */
  claudeCode: z.array(RuntimeChatSchema).optional(),
});
export type RuntimeChats = z.infer<typeof RuntimeChatsSchema>;

/** Ephemeral state of one variant, written into the variant's own worktree. */
export const RuntimeSchema = z.strictObject({
  slug: z.string().min(1).optional(),
  mode: z.enum(["up", "watch"]).optional(),
  dir: z.string().min(1).optional(),
  /** The log file of a detached `watch`: the output of all its processes. */
  log: z.string().min(1).optional(),
  createdAt: localStampSchema.optional(),
  db: RuntimeDbSchema.optional(),
  /** Keyed by the key of the entry in `variant.watches`. */
  watches: z.record(z.string().min(1), RuntimeWatchSchema).optional(),
  /** The highest phase of the spec skills that ran on the variant. */
  phase: z.enum(SPEC_PHASES).optional(),
  chats: RuntimeChatsSchema.optional(),
});
export type Runtime = z.infer<typeof RuntimeSchema>;
/** The runtime state as resolved: environment templates replaced, so the database port is a number. */
export type ResolvedRuntime = Omit<Runtime, "db"> & { db?: DbConfig };

/**
 * `<variant>/.cache/variant/state.yaml`. Identity and watch facts only: no password and no watch command.
 * Specification: openspec/specs/variant-config/core/spec.md
 */
export const StateFileSchema = z.strictObject({
  slug: z.string().min(1).optional(),
  createdAt: localStampSchema.optional(),
  dir: z.string().min(1).optional(),
  type: DbTypeSchema.optional(),
  target: z.string().min(1).optional(),
  mode: z.enum(["up", "watch"]).optional(),
  log: z.string().min(1).optional(),
  watches: z.record(z.string().min(1), RuntimeWatchSchema).optional(),
  phase: z.enum(SPEC_PHASES).optional(),
  chats: RuntimeChatsSchema.optional(),
});
export type StateFile = z.infer<typeof StateFileSchema>;

/** Relative path of the operational state file inside a variant directory. */
export const STATE_FILE = ".cache/variant/state.yaml";
/** Relative path of the detection dump inside a variant directory. */
export const RUNTIME_FILE = ".cache/variant/runtime.yaml";

export const LOCAL_FILENAME = "variants.local.yaml";

/** `variants.local.yaml`, git-ignored, next to variants.yaml in each variant's worktree. Other top-level keys are kept. */
export const VariantsLocalSchema = z.looseObject({ runtime: RuntimeSchema.optional() });
export type VariantsLocal = z.infer<typeof VariantsLocalSchema>;

/** `variant` as resolved by `loadConfig`: defaults applied, watches always a record. */
export type ResolvedVariant = Omit<
  VariantRuntime,
  | "main"
  | "root"
  | "abbr"
  | "prefix"
  | "watches"
  | "baseBranch"
  | "branchPrefixes"
  | "phase"
  | "open"
  | "ports"
  | "storage"
  | "supervise"
  | "implode"
  | "steps"
> & {
  main: string;
  root: string;
  abbr: string;
  prefix: string;
  watches: Record<string, VariantWatch>;
  baseBranch: string;
  branchPrefixes: string[];
  phase: {
    /** The emoji of all eight spec phases and the quiet mark `final`: the defaults, with `variant.phase.emoji` applied. */
    emoji: SpecPhaseEmojiTable;
    /** `hide` takes the phase emoji out of the views. Default `show`. */
    treeEmoji: "show" | "hide";
    /** `ignore` stops every edit of a chat title for a phase. Default `update`. */
    titleEmoji: "update" | "ignore";
    /** `ignore` leaves the titles of earlier chats alone after `wrapup-done`. Default `update`. */
    finalEmoji: "update" | "ignore";
  };
  open: boolean;
  ports: { range: string; low: number; high: number };
  storage?: { dir: string; envVarName: string };
  supervise: { startDelaySeconds: number; readyTimeoutSeconds: number; checkoutPollSeconds: number };
  implode: {
    preRm: string[];
    discard: string[];
    requireMerged: boolean;
    maxDiffLines: number;
  };
  steps: Record<string, ResolvedStep>;
};

export type ResolvedConfig = Omit<VariantsConfig, "variant"> & {
  variant: ResolvedVariant;
  /** The database settings, detected and expanded when first read; fails when a reference cannot be resolved. */
  db: DbConfig;
  /** The environment of `${NAME}` references: from the provider given to `loadConfig`, read once on first call. */
  environment: () => NodeJS.ProcessEnv;
  configPath: string;
  configDir: string;
  runtime?: ResolvedRuntime;
  source: "env" | "config" | "default";
  /** One line per key of `variants.yaml` that the schema does not define; such keys are ignored. */
  warnings: string[];
  /** One line per name of an earlier version (`instances`, `reservedPorts`) that was read under the current one. */
  migrations: string[];
  /**
   * `<directory>/.cache/variants/${slug}.db` when the `.db` files of an earlier version are in use: loading resolved
   * `db.database` to it and the file migration writes it. Not enumerable.
   */
  formerDatabase?: string;
};

export const variantsJsonSchema = z.toJSONSchema(VariantsConfigSchema);
export const variantsLocalJsonSchema = z.toJSONSchema(VariantsLocalSchema);
