import { LOG_LEVELS } from "variant-log";
import type { BootstrapProgress, OnWorktree, VariantClient, WatchResult } from "./types.js";

/** Command names the extension socket refuses. The views call these in-process. */
export const LIFECYCLE_COMMANDS = new Set(["config", "create", "list", "provision", "up", "down", "watch", "implode"]);

/** The shared log levels, as a set the socket can test a request against. */
export const LEVELS = new Set<string>(LOG_LEVELS);

/**
 * Where the documentation lists a command. `basic` and `lifecycle` are the `###` sections of
 * `docs/guide/commands.md`; `cli` is the commands only the CLI offers, documented in `docs/guide/cli.md`.
 */
export const COMMAND_SECTIONS = ["basic", "lifecycle", "cli"] as const;

export type CommandSection = (typeof COMMAND_SECTIONS)[number];

export interface ArgDefinition {
  name: string;
  description: string;
  type: "string" | "number" | "boolean" | "choice";
  required: boolean;
  short?: string;
  /** Allowed tokens when `type` is `choice`. A two-token choice uses `yes` and `no`. */
  values?: readonly string[];
}

export interface CommandDefinition {
  name: keyof VariantClient;
  description: string;
  /** Documentation section of the command; `cli` commands are not in this registry. */
  section: Exclude<CommandSection, "cli">;
  args: ArgDefinition[];
  execute: (client: VariantClient, args: Record<string, unknown>) => Promise<unknown>;
  /** Arguments the MCP tool always passes; they are not offered as tool inputs. */
  mcpFixed?: Record<string, unknown>;
}

const slugArg: ArgDefinition = {
  name: "slug",
  description: "Variant slug; defaults to the current git worktree",
  type: "string",
  required: false,
  short: "s",
};

const fromArg: ArgDefinition = {
  name: "from",
  description: "Commit, tag, or branch a new variant branch starts at. Omitted, it starts at variant.baseBranch",
  type: "string",
  required: false,
};

const pullFfArg: ArgDefinition = {
  name: "pullFf",
  description:
    "Fast-forward the start branch before a new variant branch is created. A conflict or other error leaves that checkout un-pulled",
  type: "boolean",
  required: false,
};

const verboseArg: ArgDefinition = {
  name: "verbose",
  description: "Print the full output of quiet provisioning steps; for list, all meta information of every variant",
  type: "boolean",
  required: false,
};

const slugString = (args: Record<string, unknown>): string | undefined => args.slug as string | undefined;
const verbose = (args: Record<string, unknown>): { verbose?: boolean } =>
  args.verbose === undefined ? {} : { verbose: args.verbose === true };
const fromOf = (args: Record<string, unknown>): { from?: string } =>
  typeof args.from === "string" ? { from: args.from } : {};
const pullFfOf = (args: Record<string, unknown>): { pullFf?: boolean } =>
  args.pullFf === true ? { pullFf: true } : {};

/** The `onWorktree` hook travels in `args` like `onStarted`; it is not a declared argument, so MCP and webview never set it. */
const onWorktreeOf = (args: Record<string, unknown>): { onWorktree?: OnWorktree } =>
  typeof args.onWorktree === "function" ? { onWorktree: args.onWorktree as OnWorktree } : {};

const miseInstallArg: ArgDefinition = {
  name: "miseInstall",
  description:
    "Install Mise tools in the worktree: bg, sync, or no. Omit on create to install in the background. Omit on provision and watch to wait",
  type: "string",
  required: false,
};

const miseInstallOf = (
  command: "create" | "provision" | "watch",
  args: Record<string, unknown>,
): { miseInstall: "bg" | "sync" | "no" } => {
  const value = args.miseInstall ?? (command === "create" ? "bg" : "sync");
  if (value !== "bg" && value !== "sync" && value !== "no") {
    throw new Error(`miseInstall must be bg, sync, or no, not ${String(value)}`);
  }
  return { miseInstall: value };
};

const stepArg = (name: string, description: string): ArgDefinition => ({
  name,
  description: `${description}: yes or no. Default yes`,
  type: "choice",
  values: ["yes", "no"],
  required: false,
});

/** CLI and MCP names, and the library booleans `execute()` passes to `init`. */
const initStepArgs = [
  ["variantsYaml", "file"],
  ["gitignore", "gitignore"],
  ["miseVariant", "mise"],
] as const;

/** The options of `init`, which `bootstrap` takes over for the init steps in the clone. */
const initArgs: ArgDefinition[] = [
  { name: "prefix", description: "Worktree directory prefix, default _v-", type: "string", required: false },
  stepArg("variantsYaml", "Write variants.yaml"),
  stepArg("gitignore", "Add the worktree pattern to .gitignore"),
  stepArg("miseVariant", "Add the variant CLI to the Mise configuration"),
  {
    name: "force",
    description: "Replace the variants.yaml of this directory when it exists",
    type: "boolean",
    required: false,
  },
];

const stringOf = (args: Record<string, unknown>, name: string): Record<string, string> =>
  typeof args[name] === "string" ? { [name]: args[name] } : {};

const initOptionsOf = (args: Record<string, unknown>) => ({
  ...(args.prefix === undefined ? {} : { prefix: args.prefix as string }),
  ...Object.fromEntries(
    initStepArgs.filter(([arg]) => args[arg] !== undefined).map(([arg, option]) => [option, args[arg] === "yes"]),
  ),
  ...(args.force === undefined ? {} : { force: args.force === true }),
});

/** Layout flags of `init`. Refused unless `bootstrap` is `yes`, and not shared with the `bootstrap` command's own copy. */
const initLayoutArgs: ArgDefinition[] = [
  {
    name: "bootstrap",
    description: "Move this checkout into a child directory and keep this directory: yes or no. Default no",
    type: "choice",
    values: ["yes", "no"],
    required: false,
  },
  {
    name: "symlinks",
    description:
      "Comma-separated names linked from the root into the checkout; default .agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md",
    type: "string",
    required: false,
  },
  {
    name: "mainDir",
    description: "Directory name of the checkout in this directory; default is the last segment of the origin URL",
    type: "string",
    required: false,
  },
  {
    name: "miseTrust",
    description: "Run mise trust --all in the checkout before the init steps: yes or no. Default no",
    type: "choice",
    values: ["yes", "no"],
    required: false,
  },
];

const initLayoutOf = (args: Record<string, unknown>) => {
  if (
    args.bootstrap !== "yes" &&
    (args.symlinks !== undefined || args.mainDir !== undefined || args.miseTrust !== undefined)
  ) {
    throw new Error("--symlinks, --main-dir, and --mise-trust require --bootstrap=yes");
  }
  return {
    ...(args.bootstrap === undefined ? {} : { bootstrap: args.bootstrap as "yes" | "no" }),
    ...stringOf(args, "symlinks"),
    ...stringOf(args, "mainDir"),
    ...(args.miseTrust === undefined ? {} : { miseTrust: args.miseTrust as "yes" | "no" }),
  };
};

export const commands: CommandDefinition[] = [
  {
    name: "bootstrap",
    section: "basic",
    description:
      "Set up the workspace layout for a git URL: clone it into a root folder, link the shared files, write the Mise placeholders and run the init steps",
    args: [
      { name: "url", description: "Git URL to clone", type: "string", required: true },
      {
        name: "branch",
        description: "Branch or tag to check out; default is the default branch of the remote",
        type: "string",
        required: false,
      },
      {
        name: "root",
        description: "Root folder, relative to the working directory; default is the abbreviation of the checkout name",
        type: "string",
        required: false,
      },
      {
        name: "mainDir",
        description: "Directory name of the checkout in the root; default is the last segment of the URL",
        type: "string",
        required: false,
      },
      {
        name: "abbr",
        description: "Project abbreviation (variant.abbr); default is derived from the checkout name",
        type: "string",
        required: false,
      },
      {
        name: "symlinks",
        description:
          "Comma-separated names linked from the root into the checkout; default .agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md",
        type: "string",
        required: false,
      },
      {
        name: "miseTrust",
        description: "Run mise trust --all in the clone before the init steps: yes or no. Default no",
        type: "choice",
        values: ["yes", "no"],
        required: false,
      },
      ...initArgs,
    ],
    execute: (client, args) =>
      client.bootstrap({
        url: args.url as string,
        ...stringOf(args, "branch"),
        ...stringOf(args, "root"),
        ...stringOf(args, "mainDir"),
        ...stringOf(args, "abbr"),
        ...stringOf(args, "symlinks"),
        ...(args.miseTrust === undefined ? {} : { miseTrust: args.miseTrust as "yes" | "no" }),
        ...initOptionsOf(args),
        ...(typeof args.onProgress === "function"
          ? { onProgress: args.onProgress as (event: BootstrapProgress) => void }
          : {}),
      }),
  },
  {
    name: "init",
    section: "basic",
    description: "Bootstrap the directory: variants.yaml from autodetection, the .gitignore line and the Mise entry",
    args: [...initLayoutArgs, ...initArgs],
    execute: async (client, args) => client.init({ ...initLayoutOf(args), ...initOptionsOf(args) }),
  },
  {
    name: "config",
    section: "basic",
    description: "Print detected variant configuration",
    args: [verboseArg],
    execute: async (client) => client.config(),
  },
  {
    name: "create",
    section: "lifecycle",
    description: "Create or refresh a database variant",
    args: [slugArg, fromArg, pullFfArg, miseInstallArg, verboseArg],
    execute: (client, args) =>
      client.create(slugString(args), {
        ...fromOf(args),
        ...pullFfOf(args),
        ...miseInstallOf("create", args),
        ...onWorktreeOf(args),
      }),
  },
  {
    name: "list",
    section: "basic",
    description: "List known database variants",
    args: [verboseArg],
    execute: (client, args) => client.list(verbose(args)),
  },
  {
    name: "status",
    section: "basic",
    description: "Show everything known about one variant: its runtime state, uptime and watch log file",
    args: [slugArg, verboseArg],
    execute: (client, args) => client.status(slugString(args)),
  },
  {
    name: "provision",
    section: "lifecycle",
    description: "Run configured variant runtime and seed commands",
    args: [slugArg, fromArg, pullFfArg, miseInstallArg, verboseArg],
    execute: (client, args) =>
      client.provision(slugString(args), {
        ...verbose(args),
        ...fromOf(args),
        ...pullFfOf(args),
        ...miseInstallOf("provision", args),
        ...onWorktreeOf(args),
      }),
  },
  {
    name: "up",
    section: "lifecycle",
    description: "Run the watches of a variant as containers",
    args: [slugArg, fromArg, pullFfArg, verboseArg],
    execute: (client, args) =>
      client.up(slugString(args), { ...verbose(args), ...fromOf(args), ...pullFfOf(args), ...onWorktreeOf(args) }),
  },
  {
    name: "watch",
    section: "lifecycle",
    description: "Run the watches of a variant as supervised host processes",
    args: [
      slugArg,
      fromArg,
      pullFfArg,
      miseInstallArg,
      {
        name: "detach",
        description: "Start the processes in the background and return",
        type: "boolean",
        required: false,
      },
      {
        name: "reprovision",
        description: "Drop the schemas before provisioning again",
        type: "boolean",
        required: false,
      },
      verboseArg,
    ],
    execute: (client, args) =>
      client.watch(slugString(args), {
        ...verbose(args),
        ...fromOf(args),
        ...pullFfOf(args),
        ...miseInstallOf("watch", args),
        ...(args.detach === undefined ? {} : { detach: args.detach === true }),
        ...(args.reprovision === undefined ? {} : { reprovision: args.reprovision === true }),
        ...(typeof args.onStarted === "function" ? { onStarted: args.onStarted as (result: WatchResult) => void } : {}),
        ...onWorktreeOf(args),
      }),
    mcpFixed: { detach: true },
  },
  {
    name: "down",
    section: "lifecycle",
    description: "Stop the processes and containers of a variant and keep its data",
    args: [slugArg, verboseArg],
    execute: (client, args) => client.down(slugString(args)),
  },
  {
    name: "deprovision",
    section: "lifecycle",
    description: "Stop a variant and drop its schemas. A deprovision script replaces the drop",
    args: [slugArg, verboseArg],
    execute: (client, args) => client.deprovision(slugString(args), verbose(args)),
  },
  {
    name: "implode",
    section: "lifecycle",
    description: "Stop a variant, drop its database and storage, and remove its state and worktree",
    args: [
      slugArg,
      {
        name: "force",
        description: "Implode work that is not merged and a worktree with local changes",
        type: "boolean",
        required: false,
      },
      {
        name: "branchRm",
        description: "Remove the local branch after the worktree: yes or no. Default yes",
        type: "choice",
        values: ["yes", "no"],
        required: false,
      },
      verboseArg,
    ],
    execute: (client, args) =>
      client.implode(slugString(args), {
        ...(args.force === undefined ? {} : { force: args.force === true }),
        ...(args.branchRm === undefined ? {} : { branchRm: args.branchRm as "yes" | "no" }),
      }),
  },
];
