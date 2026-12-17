import { basename, join, relative } from "node:path";
import type {
  BootstrapProgress,
  ChatPhaseResult,
  DownResult,
  ImplodeResult,
  InitResult,
  UpResult,
  VariantRecord,
  WatchFacts,
  WatchReport,
  WatchResult,
} from "variant-api";
import { worktreeLayoutLines } from "variant-api";
import { stringify } from "yaml";
import { formatDuration } from "./duration.js";
import { formatTable } from "./table.js";

/** Where a text layout is rendered. */
export interface TextOptions {
  /** The variant root, for directories shown relative to it. */
  variantRoot: string;
  /** Print what `--verbose` asks for: a block per variant, as `status` shows it, instead of the list table. */
  verbose?: boolean;
  /** Color the config text. Other commands ignore it. */
  color?: boolean;
  /** The main checkout of the repository: `create`, `up` and `watch` show it under `worktree:`; other commands ignore it. */
  maintree?: string;
}

const isScalar = (value: unknown): boolean => value === null || typeof value !== "object";

const isEmpty = (value: unknown): boolean =>
  Array.isArray(value) ? value.length === 0 : typeof value === "object" && Object.keys(value as object).length === 0;

const scalarText = (value: unknown): string => {
  if (value == null) return "null";
  if (typeof value === "string") return stringify(value).trim();
  return String(value);
};

const scalarLines = (value: unknown, pad: string): string[] =>
  typeof value === "string" && value.includes("\n")
    ? value
        .trimEnd()
        .split("\n")
        .map((line) => `${pad}  ${line}`)
    : [];

const originsOf = (value: unknown): Readonly<Record<string, string>> =>
  (value as { origins?: Readonly<Record<string, string>> }).origins ?? {};

const ESC = "\u001b";

const paint = (text: string, code: string, color: boolean): string =>
  color ? `${ESC}[${code}m${text}${ESC}[0m` : text;

/** A scalar in its YAML role. Null stays plain. Strings include their quotes. */
const paintedScalar = (value: unknown, color: boolean): string => {
  const text = scalarText(value);
  if (typeof value === "string") {
    return paint(text, "32", color);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return paint(text, "95", color);
  }
  return text;
};

const commentOf = (origin: string | undefined, covering: string | undefined, color: boolean): string =>
  origin !== undefined && origin !== covering ? ` ${paint(origin, "90", color)}` : "";

/**
 * Config text: the outline, plus an origin comment on a key whose origin differs from its ancestor.
 * Descendants that share that origin stay uncommented. Undefined values are left out so the YAML
 * parses to the same document as `--json`. Color follows the value's type when `color` is set.
 */
export const outlineConfig = (value: unknown, color = false): string[] => {
  const origins = originsOf(value);
  const walk = (node: unknown, path: string, covering: string | undefined, indent: number): string[] => {
    const pad = "  ".repeat(indent);
    if (Array.isArray(node)) {
      return node.flatMap((item, index) => {
        const childPath = `${path}.${index}`;
        const origin = origins[childPath];
        const comment = commentOf(origin, covering, color);
        const next = origin ?? covering;
        if (item === undefined) {
          return [];
        }
        if (isScalar(item)) {
          return [`${pad}- ${paintedScalar(item, color)}${comment}`];
        }
        return isEmpty(item)
          ? [`${pad}- ${Array.isArray(item) ? "[]" : "{}"}${comment}`]
          : [`${pad}-${comment}`, ...walk(item, childPath, next, indent + 1)];
      });
    }
    return Object.entries(node as Record<string, unknown>).flatMap(([key, child]) => {
      if (child === undefined) {
        return [];
      }
      const childPath = path === "" ? key : `${path}.${key}`;
      const origin = origins[childPath];
      const comment = commentOf(origin, covering, color);
      const next = origin ?? covering;
      const keyText = paint(key, "36", color);
      if (isScalar(child)) {
        const multiline = scalarLines(child, pad);
        if (multiline.length > 0) {
          const colored = color
            ? multiline.map((line) => `${pad}  ${paint(line.slice(pad.length + 2), "32", true)}`)
            : multiline;
          return [`${pad}${keyText}:${comment}`, ...colored];
        }
        return [`${pad}${keyText}: ${paintedScalar(child, color)}${comment}`];
      }
      return isEmpty(child)
        ? [`${pad}${keyText}: ${Array.isArray(child) ? "[]" : "{}"}${comment}`]
        : [`${pad}${keyText}:${comment}`, ...walk(child, childPath, next, indent + 1)];
    });
  };
  return walk(value, "", undefined, 0);
};

/** Any value as indented `key: value` lines; arrays as `- item` lines. The text form of a result without a layout. */
export const outline = (value: unknown, indent = 0): string[] => {
  const pad = "  ".repeat(indent);
  if (isScalar(value)) {
    return [`${pad}${scalarText(value)}`];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) =>
      isScalar(item) ? [`${pad}- ${scalarText(item)}`] : [`${pad}-`, ...outline(item, indent + 1)],
    );
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
    if (isScalar(child)) {
      const multiline = scalarLines(child, pad);
      return multiline.length > 0 ? [`${pad}${key}:`, ...multiline] : [`${pad}${key}: ${scalarText(child)}`];
    }
    return isEmpty(child)
      ? [`${pad}${key}: ${Array.isArray(child) ? "[]" : "{}"}`]
      : [`${pad}${key}:`, ...outline(child, indent + 1)];
  });
};

const pad = (rows: readonly (readonly string[])[]): string[] => {
  const widths = rows.reduce<number[]>((all, row) => row.map((cell, i) => Math.max(all[i] ?? 0, cell.length)), []);
  return rows.map((row) =>
    row
      .map((cell, i) => cell.padEnd(widths[i] ?? 0))
      .join("  ")
      .trimEnd(),
  );
};

/** `label:  value` lines with the values aligned; a pair without a value is left out. */
const pairs = (rows: readonly (readonly [string, string | number | undefined])[]): string[] =>
  pad(
    rows
      .filter(([, value]) => value !== undefined && value !== "")
      .map(([label, value]) => [`${label}:`, String(value)]),
  );

const indented = (lines: readonly string[]): string[] => lines.map((line) => `  ${line}`);

const count = (n: number, singular: string, plural = `${singular}s`): string => `${n} ${n === 1 ? singular : plural}`;

const section = (title: string, lines: readonly string[]): string[] =>
  lines.length > 0 ? [`${title}:`, ...indented(lines)] : [];

const pidCell = (watch: WatchReport | WatchFacts): string => {
  if (watch.pid === undefined) {
    return "";
  }
  const alive = "alive" in watch && watch.alive !== undefined ? ` ${watch.alive ? "alive" : "dead"}` : "";
  return `pid ${watch.pid}${alive}`;
};

const watchRow = (key: string, watch: WatchReport | WatchFacts): string[] =>
  [
    key,
    watch.port === undefined ? "" : `port ${watch.port}`,
    pidCell(watch),
    "uptimeSeconds" in watch && watch.uptimeSeconds !== undefined ? `up ${formatDuration(watch.uptimeSeconds)}` : "",
    watch.url ?? "",
    "container" in watch && watch.container ? watch.container : "",
  ].filter((cell, index, row) => index === 0 || cell !== "" || row.slice(index).some((rest) => rest !== ""));

const watches = (all: Readonly<Record<string, WatchReport | WatchFacts>>): string[] =>
  section("watches", pad(Object.entries(all).map(([key, watch]) => watchRow(key, watch))));

const outputOf = (output: string): string[] => (output.trim() === "" ? [] : ["", ...output.trimEnd().split("\n")]);

/** The `maintree:` pair; left out when it is the worktree itself (the `main` variant) or unknown. */
const maintreePair = (worktree: string | undefined, maintree: string | undefined): [string, string | undefined] => [
  "maintree",
  maintree === worktree ? undefined : maintree,
];

/** The facts of one variant: the layout of `create`, and the base of the other record layouts. */
const recordPairs = (record: VariantRecord, maintree?: string): string[] => [
  ...pairs([
    ["worktree", record.worktree],
    ...(maintree === undefined ? [] : [maintreePair(record.worktree, maintree)]),
    ["database", record.database],
    // the schema line adds nothing when the database line already ends with it (a MySQL database per variant)
    ["schema", record.type === "sqlite" || record.database?.endsWith(record.target) ? undefined : record.target],
    ["mode", record.mode],
    ["uptime", record.uptimeSeconds === undefined ? undefined : formatDuration(record.uptimeSeconds)],
    ["url", record.url],
    ["log", record.log],
  ]),
  ...(record.schemas !== undefined && record.schemas.length > 0 ? section("schemas", record.schemas) : []),
  ...watches(record.watches ?? {}),
];

/** A variant as `status` shows it: its slug, its facts and, when it has a runtime state, all of that state. */
const statusBlock = (record: VariantRecord): string[] => {
  const { file, dir, db } = record.runtime ?? {};
  return [
    record.slug,
    ...recordPairs(record),
    ...(record.runtime
      ? ["runtime:", ...indented(outline({ file, ...(dir ? { dir } : {}), ...(db ? { db } : {}) }))]
      : []),
  ];
};

const started = (result: UpResult | WatchResult, maintree?: string): string[] => [
  `Started ${result.slug} (${result.mode})`,
  ...pairs([
    ["worktree", result.worktree],
    ...(maintree === undefined ? [] : [maintreePair(result.worktree, maintree)]),
    ["target", result.target],
  ]),
  ...watches(result.watches),
];

const emojiOutcome = (result: ChatPhaseResult): string =>
  result.emoji.status === "set"
    ? ", chat emoji set"
    : result.emoji.status === "failed"
      ? `, chat emoji not set (${result.emoji.reason})`
      : "";

/** What each init step did, one pair per step. */
const initDetails = (result: InitResult, directory?: string): string[] => [
  ...pairs([
    [
      "variants.yaml",
      result.file === null
        ? "skipped"
        : `written to ${directory === undefined ? result.file : shownPath(directory, result.file)}`,
    ],
    [".gitignore", result.gitignore.message],
    ["mise", result.mise.message],
    ...(result.detected
      ? ([
          [
            "detected",
            [
              `database ${result.detected.type}${result.detected.databaseSource === "default" ? " (default)" : ""}`,
              `abbr ${result.detected.abbr}`,
              ...(result.detected.baseBranch === null ? [] : [`branch ${result.detected.baseBranch}`]),
              `watches ${result.detected.watches.length === 0 ? "none" : result.detected.watches.join(", ")}`,
            ].join("; "),
          ],
        ] as [string, string][])
      : []),
    ["bun", result.bun.message],
  ]),
  ...indented(result.bun.hint),
];

/** The lines of `init`: the directory and one pair per step. A layout prefixes the move and the bootstrap steps. */
const initLines = (result: InitResult): string[] => {
  const root = result.layout?.root;
  const main = result.layout?.main;
  if (root === undefined || main === undefined) {
    return [`Initialized ${result.directory}`, ...initDetails(result)];
  }
  const layout = result.layout;
  return [
    `Keeping ${root} and moving the checkout into ${basename(main)}`,
    ...worktreeLayoutLines(layout?.worktrees ?? []),
    ...(layout?.symlinks ?? []).flatMap((link) =>
      renderBootstrapProgress(
        {
          step: "symlink",
          name: link.name,
          status: link.status,
          path: link.path,
          target: join(basename(main), link.name),
        },
        root,
      ),
    ),
    ...(layout?.miseLocal === undefined
      ? []
      : renderBootstrapProgress({ step: "mise-local", ...layout.miseLocal }, root)),
    ...(layout?.miseLocal?.status === "created"
      ? renderBootstrapProgress({ step: "mise-trust-file", file: layout.miseLocal.file }, root)
      : []),
    ...(layout?.miseTrust === undefined
      ? []
      : renderBootstrapProgress({ step: "mise-trust-clone", status: layout.miseTrust.status, main }, root)),
    `Initialized ${shownPath(root, result.directory)}`,
    ...initDetails(result, root),
  ];
};

/** A URL as shown: the user info of an HTTP URL, and a password of any other, is `***`. */
const displayUrl = (url: string): string =>
  url.replace(/^(https?:\/\/)[^/@]+@/i, "$1***@").replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@:]+:[^/@]*@/i, "$1***@");

/** A path as `bootstrap` shows it: relative to the directory it works in, unless it lies outside that. */
const shownPath = (directory: string, path: string): string => {
  const shown = relative(directory, path);
  return shown === "" || shown.startsWith("..") ? path : shown;
};

/**
 * The lines of one step of `bootstrap`, printed as the step starts, in the present tense. The root heading and the
 * line that initializes the checkout name full paths; every other path is relative to `directory` (`{dir}`).
 */
export const renderBootstrapProgress = (event: BootstrapProgress, directory: string): string[] => {
  const shown = (path: string): string => shownPath(directory, path);
  switch (event.step) {
    case "start":
      return [
        `Bootstrap ${event.root}`,
        ...pairs([
          ["abbr", event.abbr],
          ["git source", displayUrl(event.url)],
          ["git checkout", `${shown(event.main)} at ${event.branch ?? "the default branch"}`],
        ]),
      ];
    case "clone":
      return [`Cloning ${displayUrl(event.url)} into ${shown(event.main)}`];
    case "symlink":
      return [
        event.status === "created"
          ? `Linking ${shown(event.path)} to ${event.target}`
          : event.status === "missing"
            ? `Skipping ${event.name}: not in the checkout`
            : `Skipping ${event.name}: ${shown(event.path)} exists`,
      ];
    case "mise-local":
      return [
        event.status === "created"
          ? `Writing ${shown(event.file)} with placeholders to replace`
          : `Keeping ${shown(event.file)}: it exists`,
      ];
    case "mise-trust-file":
      return [`Trusting ${shown(event.file)}`];
    case "mise-trust-clone":
      return [
        event.status === "trusted"
          ? `Trusting the Mise configuration of ${shown(event.main)}`
          : `Not trusting the Mise configuration of ${shown(event.main)} (--mise-trust=no)`,
      ];
    case "init":
      return [`Initializing ${event.main}`];
    case "init-result":
      return initDetails(event.result, directory);
  }
};

const layouts: Record<string, (result: never, options: TextOptions) => string[] | string> = {
  init: initLines,
  list: (records: VariantRecord[], { variantRoot, verbose }) =>
    verbose ? records.map((record) => statusBlock(record).join("\n")).join("\n\n") : formatTable(records, variantRoot),
  status: (record: VariantRecord) => statusBlock(record),
  create: (record: VariantRecord, { maintree }) => [`Created ${record.slug}`, ...recordPairs(record, maintree)],
  provision: (result: { slug: string; commands: string[]; output: string }) => [
    `Provisioned ${result.slug}`,
    ...result.commands.map((command) => `+ ${command}`),
    ...outputOf(result.output),
  ],
  up: (result: UpResult, { maintree }) => [
    ...started(result, maintree),
    ...section("containers", pad(result.containers.map(({ key, name, port }) => [key, `port ${port}`, name]))),
    ...outputOf(result.output),
  ],
  watch: (result: WatchResult, { maintree }) => [
    ...started(result, maintree),
    ...section("processes", pad(result.processes.map(({ key, pid, command }) => [key, `pid ${pid}`, command]))),
    ...(result.exitCode === 0 ? [] : pairs([["exit code", result.exitCode]])),
    ...outputOf(result.output),
  ],
  down: (result: DownResult) => [
    `Stopped ${result.slug}: ${[
      count(result.processes.length, "process", "processes"),
      count(result.containers.length, "container"),
      count(result.networks.length, "network"),
    ].join(", ")}`,
    ...section("processes", pad(result.processes.map(({ key, pid }) => [key, `pid ${pid}`]))),
    ...section("containers", result.containers),
    ...section("networks", result.networks),
  ],
  chat: (result: ChatPhaseResult) => [
    `${result.slug}: ${result.phase} ${result.phaseEmoji}${result.changed && result.previous ? ` (was ${result.previous})` : ""}${emojiOutcome(result)}`,
  ],
  implode: (result: ImplodeResult) =>
    !result.removed && !result.worktreeRemoved && !result.branchRemoved
      ? `Nothing to implode for ${result.slug}`
      : [
          `Imploded ${result.slug}`,
          ...(result.worktreeRemoved && result.worktree ? [`removed worktree ${result.worktree}`] : []),
          ...(result.branchRemoved && result.branch ? [`removed branch ${result.branch}`] : []),
        ],
};

/** The text a command result is printed as: its own layout, else the outline. Config carries origin comments. */
export const renderText = (command: string, result: unknown, options: TextOptions): string => {
  if (command === "config") {
    return outlineConfig(result, options.color === true).join("\n");
  }
  const layout = layouts[command];
  if (!layout) {
    return outline(result).join("\n");
  }
  const lines = layout(result as never, options);
  return typeof lines === "string" ? lines : lines.join("\n");
};
