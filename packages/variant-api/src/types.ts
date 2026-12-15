import type { ResolvedConfig, ResolvedRuntime, RuntimeChat, SpecPhase } from "variant-config";

/** The variant whose worktree exists: what {@link OnWorktree} receives. */
export interface WorktreeInfo {
  slug: string;
  worktree: string;
}

/**
 * Called once, as soon as the worktree of a variant exists (created, or already there; the checkout for `main`) and
 * before Mise install, provisioning, container start or watch start. A library caller sets it on `create`, `provision`,
 * `up` and `watch`; the command definitions, MCP tools and webview forms do not offer it. A throw or rejection is not
 * caught here.
 */
export type OnWorktree = (info: WorktreeInfo) => void | Promise<void>;

export interface VariantState {
  slug: string;
  target: string;
  type: string;
  statePath: string;
  worktree?: string;
  createdAt: string;
}

/** What is known about one watch of a running variant. `alive` is set when a pid is recorded. */
export interface WatchFacts {
  port?: number;
  pid?: number;
  url?: string;
  /** Local time this watch started, `YYYY-MM-DD_HH:MM:SS`. */
  startedAt?: string;
  alive?: boolean;
  /** How long the process of the recorded pid has been running; set only when it is alive. */
  uptimeSeconds?: number;
}

/** The runtime state of a variant as `status` reports it: the `runtime` section of its `variants.local.yaml`. */
export interface RuntimeStatus {
  /** The `variants.local.yaml` it was read from. */
  file: string;
  slug?: string;
  mode?: "up" | "watch";
  dir?: string;
  /** The log file of an attached or detached watch. */
  log?: string;
  /** Local time the variant was created, `YYYY-MM-DD_HH:MM:SS`. */
  createdAt?: string;
  /** The database settings, with the password redacted. */
  db?: ResolvedRuntime["db"];
  watches?: Record<string, WatchFacts>;
  /** The highest phase of the spec skills that ran on the variant. */
  phase?: SpecPhase;
  /** The chats that reported a phase, most recently reported first. */
  chats?: { cursor?: RuntimeChat[]; claudeCode?: RuntimeChat[] };
}

export interface VariantRecord extends VariantState {
  exists: boolean;
  /**
   * Where the data of the variant is, without a secret: for SQLite `db.database` with `${slug}` replaced (relative stays
   * relative to the worktree), otherwise the `postgres://` or `mysql://` URL with `***` for the password.
   */
  database: string;
  /** `up` or `watch`, from the runtime state of the variant. */
  mode?: "up" | "watch";
  /** The URL of the first watch that has one. */
  url?: string;
  watches?: Record<string, WatchFacts>;
  /** The longest time any live recorded process of the variant has been running. */
  uptimeSeconds?: number;
  /** The absolute path of the log file of its watch. */
  log?: string;
  /** The highest phase of the spec skills that ran on the variant; set when one was recorded. */
  phase?: SpecPhase;
  /** The emoji of `phase`. */
  phaseEmoji?: string;
  /** All meta information of the runtime state; set by `status` and by `list` with `verbose`. */
  runtime?: RuntimeStatus;
  /** Epoch milliseconds of `runtime.createdAt` read as local time, or the directory creation time when that stamp is missing or ill-formed. */
  createdMs?: number;
  /** Later modification time, in epoch milliseconds, of the variant directory and its `variants.local.yaml`. */
  changedMs?: number;
  /** Whether `implode` of this slug without `force` would succeed. Always false for `main`. */
  implodeClean: boolean;
  /** Sorted schema names of a variant that has `db.multi`. Absent without it. */
  schemas?: string[];
  /** The database names this variant and no worktree directory exists. */
  dbOnly?: boolean;
}

export interface VariantClientOptions {
  config?: ResolvedConfig;
  configPath?: string;
  /** The Mise executable the caller was given (the editor setting `variant.mise.binPath`); see `loadVariantConfig`. */
  miseBinPath?: string;
  cwd?: string;
  stateDir?: string;
  worktree?: boolean;
  /** Clock for `runtime.createdAt` and watch `startedAt`. Defaults to the current time. */
  now?: () => Date;
  /** Timing of `subscribe`; the defaults are 200 ms and 5 s. */
  subscription?: {
    /** Changes that follow each other within this time produce one delivery. */
    debounceMs?: number;
    /** How often records are read although no file changed, to notice a process that ended. */
    livenessIntervalMs?: number;
    /** Delay before the next read while the database cannot be contacted. Defaults to exponential backoff capped at 1 minute. */
    contactRetryMs?: (attempt: number) => number;
  };
}

/** What a subscriber receives: the current records, and the reason the last read failed, when it did. */
/** A read that failed because Mise did: where, what Mise said, and whether `mise trust` fixes it. */
export interface MiseFailure {
  directory: string;
  detail: string;
  untrusted: boolean;
}

export interface VariantUpdate {
  /** The records `list` returns; after a failed read, those of the last successful read. */
  records: VariantRecord[];
  error?: string;
  /** Set with `error` when the read failed because of Mise. */
  mise?: MiseFailure;
  /** The database contact warning. The records are the partial list, and `error` is unset. */
  warning?: string;
}

/** How `down` talks to the person running it. */
export interface DownOptions {
  /** Receives the engine commands that run; the default writes to stderr. */
  log?: (line: string) => void;
}

/** What `down` stopped. */
export interface DownResult {
  slug: string;
  /** Host processes that were terminated, with the watch key they belong to. */
  processes: { key: string; pid: number }[];
  containers: string[];
  networks: string[];
}

/** How `up` and `watch` talk to the person running them. */
export interface UpOptions {
  /** Print the full output of steps that set `show`. */
  verbose?: boolean;
  /** Opens a URL in the browser; the default launches the system browser. */
  opener?: (url: string) => void | Promise<void>;
  /** Receives progress lines; the default writes to stderr. */
  log?: (line: string) => void;
  /** Called once the worktree exists, before provisioning and the container or watch start. */
  onWorktree?: OnWorktree;
}

export interface WatchOptions extends UpOptions {
  /** Start the processes detached from the console and return without waiting. */
  detach?: boolean;
  /** Output mode for a watch that does not set `output.mode`. Absent means pipes. */
  outputMode?: "tty" | "no-tty";
  /** Drop the schemas and create them again before the watches start. */
  reprovision?: boolean;
  /** Ends an attached watch as an interrupt (exit code 130), like SIGINT. */
  signal?: AbortSignal;
  /** Called once the processes are running and their pids are known, before an attached watch waits. */
  onStarted?: (result: WatchResult) => void;
  /** Interactive commands, one per line: `1` restart, `2` detach, `3` quit. A terminal supplies this. */
  input?: NodeJS.ReadableStream;
}

/** What `deprovision` dropped or ran. */
export interface DeprovisionResult {
  slug: string;
  commands: string[];
  output: string;
  /** Schema names the builtin drop removed. Empty when a script replaced the drop, or the step was skipped. */
  dropped: string[];
}

/** What is known about one watch of a started variant. */
export interface WatchReport {
  /** The assigned port; the variant-wide process has none. */
  port?: number;
  /** The rendered `open` URL, when the watch has a template. */
  url?: string;
  /** The process id of a watch that runs as a host process. */
  pid?: number;
  /** The name of the container of a watch that runs as one. */
  container?: string;
}

/** What `watch` started and how it ended. */
export interface WatchResult {
  slug: string;
  mode: "watch";
  worktree: string;
  /** The database target of the variant. */
  target: string;
  watches: Record<string, WatchReport>;
  /** The host processes that were started, in start order, with the command that runs. */
  processes: { key: string; pid: number; command: string }[];
  urls: Record<string, string>;
  /** 0 for a detached watch, 130 when interrupted, 1 when a watch ended or the worktree disappeared. */
  exitCode: 0 | 1 | 130;
  commands: string[];
  output: string;
}

export interface ImplodeOptions {
  /** Implode even when the work is not merged, and remove a worktree that has local changes. */
  force?: boolean;
  /** Remove the local branch after the worktree. Omitted means yes. */
  branchRm?: "yes" | "no";
  /** Receives the report of what the worktree held; the default writes to stderr. */
  log?: (line: string) => void;
  /** Called with a sentence before each action that stops or removes something. Not offered by the CLI or MCP. */
  announce?: (message: string) => void;
}

/** What `implode` removed. */
export interface ImplodeResult {
  slug: string;
  /** Whether a database target or a state file existed. */
  removed: boolean;
  /** Whether a git worktree was removed; a variant may have none. */
  worktreeRemoved: boolean;
  /** The directory of the removed worktree. */
  worktree?: string;
  /** `git status`, `git diff --stat` and the short diff of the worktree as it was before it was removed. */
  report?: string;
  /** The local branch of the variant, when one was found. */
  branch?: string;
  /** Whether that local branch was deleted. */
  branchRemoved: boolean;
}

/** How `chatPhase` records a phase. */
export interface ChatPhaseOptions {
  /** The phase that was reached. */
  phase: SpecPhase;
  /** The chat that reports it. Omitted or empty, the chat that reported last on this variant is used. */
  chatId?: string;
  /** The title of the chat, when the caller knows it. */
  title?: string;
  /**
   * Asked once, with the chat id and the emoji of the new phase, when the phase raised `runtime.phase`. The editor
   * puts the emoji in front of the chat title and may answer the title it wrote.
   */
  setEmoji?: (chatId: string, emoji: string) => Promise<{ title?: string } | undefined>;
  /**
   * The phase is learned after the fact, for a chat that predates the recording. The chat keeps its place in
   * `runtime.chats.cursor`, or goes last when it is new, and `setEmoji` is asked for the emoji of the chat's own
   * highest phase even when `runtime.phase` did not change. Nothing recorded is removed.
   */
  backfill?: boolean;
  /**
   * The editor that reports: `cursor` records into `runtime.chats.cursor`, `claudeCode` into
   * `runtime.chats.claudeCode`. `runtime.phase` is shared by both. Omitted, it is detected from the chat id: the list
   * that holds it, a Claude Code transcript with that id, else `cursor`.
   */
  editor?: ChatEditor;
  /** Where the Claude Code transcripts are looked up for the detection. Defaults to `CLAUDE_CONFIG_DIR`, else `~/.claude`. */
  claudeConfigHome?: string;
}

/** The editors whose chats a variant records. */
export type ChatEditor = "cursor" | "claudeCode";

/** What happened to the emoji of the chat: asked and done, not asked, or asked and failed. */
export type ChatEmojiOutcome = { status: "set" } | { status: "skipped" } | { status: "failed"; reason: string };

/** What `chatPhase` recorded. */
export interface ChatPhaseResult {
  slug: string;
  /** The phase that was reported. */
  reported: SpecPhase;
  /** `runtime.phase` before the call; absent when none was recorded. */
  previous?: SpecPhase;
  /** `runtime.phase` after the call: the highest of `previous` and `reported`. */
  phase: SpecPhase;
  /** The emoji of `phase`. */
  phaseEmoji: string;
  /** Whether `runtime.phase` changed. */
  changed: boolean;
  /** The chat the phase was recorded for, when there is one. */
  chat?: { id: string; title?: string };
  emoji: ChatEmojiOutcome;
}

/** What `up` started. */
export interface UpResult {
  slug: string;
  mode: "up";
  worktree: string;
  /** The database target of the variant. */
  target: string;
  watches: Record<string, WatchReport>;
  /** The containers that were started, in start order. */
  containers: { key: string; name: string; port: number }[];
  /** The rendered `open` URL of every watch that has one. */
  urls: Record<string, string>;
  commands: string[];
  output: string;
}

/** What `list` returns. */
export interface ListOptions {
  /** Give every record all the meta information `status` returns. */
  verbose?: boolean;
  /** Skip the list trace, debug, and info lines. A subscription uses this after the first read. */
  quiet?: boolean;
}

/** What `init` does; every step is on unless turned off. */
export interface InitOptions {
  /** The worktree directory prefix; `_v-` by default. */
  prefix?: string;
  /** Write `variants.yaml`; default true. */
  file?: boolean;
  /** Add `<prefix>*` to `.gitignore`; default true. */
  gitignore?: boolean;
  /** Add the CLI to the Mise configuration; default true. */
  mise?: boolean;
  /** Replace the `variants.yaml` of the directory when one exists. */
  force?: boolean;
  /** The `variant.abbr` to write; derived from the directory name by default. `bootstrap` sets it, the command `init` does not offer it. */
  abbr?: string;
  /** `yes` migrates the directory into the workspace layout. Omitted and `no` leave the directory as it is. */
  bootstrap?: "yes" | "no";
  /** Comma-separated names linked from the root into the checkout. Refused unless `bootstrap` is `yes`. */
  symlinks?: string;
  /** Directory name of the checkout inside the root. Refused unless `bootstrap` is `yes`. */
  mainDir?: string;
  /** `yes` runs `mise trust --all` in the checkout. Refused unless `bootstrap` is `yes`. */
  miseTrust?: "yes" | "no";
}

/** What `init` did, step by step. */
export interface InitResult {
  directory: string;
  prefix: string;
  /** The written `variants.yaml`, or null when the step was off. */
  file: string | null;
  gitignore: {
    status: "created" | "appended" | "unchanged" | "skipped";
    changed: boolean;
    file: string | null;
    message: string;
  };
  mise: {
    status: "created" | "added" | "migrated" | "unchanged" | "failed" | "skipped";
    changed: boolean;
    file: string | null;
    message: string;
  };
  /** The `bun` on `PATH` against the Bun that Mise pins. `hint` says how to fix a difference and is otherwise empty. */
  bun: {
    status: "matches" | "differs" | "unchecked";
    message: string;
    hint: string[];
  };
  /** Present when `bootstrap` is `yes`: the workspace layout made around the checkout. */
  layout?: {
    root?: string;
    main?: string;
    symlinks?: { name: string; status: "created" | "missing" | "exists"; path: string }[];
    miseLocal?: { status: "created" | "exists"; file: string };
    miseTrust?: { status: "trusted" | "skipped"; message: string };
    /** Linked worktrees moved or already beside `{main}`. Empty when there are none. */
    worktrees?: { from: string; to: string }[];
  };
  /** What autodetection found and the file holds, without any secret; null when the file step was off. */
  detected: {
    type: "postgres" | "mysql" | "sqlite";
    databaseSource: "env" | "default";
    abbr: string;
    prefix: string;
    /** The default git branch written as `variant.baseBranch`; `null` when none was detected. */
    baseBranch: string | null;
    watches: string[];
  } | null;
}

/** What `bootstrap` does: the layout options, and the options of `init` for the steps in the clone. */
export interface BootstrapOptions extends InitOptions {
  /** The git URL to clone. */
  url: string;
  /** The branch or tag to check out; the default branch of the remote when omitted. */
  branch?: string;
  /** The root folder, resolved against the working directory; the abbreviation by default. */
  root?: string;
  /** The directory name of the checkout in the root; the last segment of the URL by default. */
  mainDir?: string;
  /** Comma-separated names linked from the root into the checkout. */
  symlinks?: string;
  /** `yes` runs `mise trust --all` in the clone before the init steps; `no` (the default) trusts nothing of it. */
  miseTrust?: "yes" | "no";
  /** Called with each step just before it runs. Nothing is reported when `bootstrap` refuses. */
  onProgress?: (event: BootstrapProgress) => void;
}

/** One step of `bootstrap`, reported before it runs. */
export type BootstrapProgress =
  | { step: "start"; directory: string; root: string; abbr: string; url: string; main: string; branch?: string }
  | { step: "clone"; url: string; main: string; branch?: string }
  | { step: "symlink"; name: string; status: "created" | "missing" | "exists"; path: string; target: string }
  | { step: "mise-local"; status: "created" | "exists"; file: string }
  | { step: "mise-trust-file"; file: string }
  | { step: "mise-trust-clone"; status: "trusted" | "skipped"; main: string }
  | { step: "init"; main: string }
  | { step: "init-result"; result: InitResult };

/** What `bootstrap` did, step by step. */
export interface BootstrapResult {
  /** The directory `bootstrap` acted in. */
  directory: string;
  url: string;
  abbr: string;
  /** The root folder, absolute. */
  root: string;
  /** The clone, absolute: `<root>/<name of the repository>`. */
  main: string;
  /** One entry per name of the link list: `created`, `missing` (not in the clone) or `exists` (left as it was). */
  symlinks: { name: string; status: "created" | "missing" | "exists"; path: string }[];
  /** `<root>/mise.local.toml` with the database placeholders: `created`, or `exists` and left as it was. */
  miseLocal: { status: "created" | "exists"; file: string };
  /** Whether the Mise configuration of the clone was trusted (`trusted`) or left alone (`skipped`). */
  miseTrust: { status: "trusted" | "skipped"; message: string };
  /** The init steps in the clone; `file` is null when the step was off or the clone kept its own `variants.yaml`. */
  init: InitResult;
}

export interface VariantClient {
  /** Bootstraps the directory: `variants.yaml` from autodetection, the `.gitignore` line and the Mise entry. */
  init(options?: InitOptions): Promise<InitResult>;
  /** Sets up the workspace layout for a git URL: the root folder, the clone, the links, the Mise file and the init steps. */
  bootstrap(options: BootstrapOptions): Promise<BootstrapResult>;
  create(
    slug?: string,
    options?: { from?: string; pullFf?: boolean; miseInstall?: "bg" | "sync" | "no"; onWorktree?: OnWorktree },
  ): Promise<VariantRecord>;
  implode(slug?: string, options?: ImplodeOptions): Promise<ImplodeResult>;
  up(slug?: string, options?: UpOptions & { from?: string; pullFf?: boolean }): Promise<UpResult>;
  watch(
    slug?: string,
    options?: WatchOptions & { from?: string; pullFf?: boolean; miseInstall?: "bg" | "sync" | "no" },
  ): Promise<WatchResult>;
  down(slug?: string, options?: DownOptions): Promise<DownResult>;
  /** Stops the watches, then drops the schemas. A `deprovision` script replaces the drop. */
  deprovision(slug?: string, options?: UpOptions): Promise<DeprovisionResult>;
  /** One variant: its record with all runtime meta information. Fails when the slug is unknown. */
  status(slug?: string): Promise<VariantRecord>;
  /**
   * Records a phase of the spec workflow for a variant and the chat that reported it. `runtime.phase` never goes down.
   * Fails when the variant has no worktree or the phase is not one of the eight.
   */
  chatPhase(slug: string | undefined, options: ChatPhaseOptions): Promise<ChatPhaseResult>;
  list(options?: ListOptions): Promise<VariantRecord[]>;
  provision(
    slug?: string,
    options?: {
      from?: string;
      pullFf?: boolean;
      verbose?: boolean;
      log?: (line: string) => void;
      miseInstall?: "bg" | "sync" | "no";
      onWorktree?: OnWorktree;
    },
  ): Promise<{ slug: string; commands: string[]; output: string }>;
  config(): ResolvedConfig;
  /**
   * Delivers the records now and again whenever they change: a state file, a runtime file or a worktree changes, or a
   * recorded process ends. `uptimeSeconds` alone is no change. Returns the function that ends the subscription.
   */
  subscribe(listener: (update: VariantUpdate) => void): () => void;
}

export interface DatabaseAdapter {
  readonly type: string;
  create(slug: string): Promise<string>;
  /** Creates one named schema. PostgreSQL only; `db.multi` uses it for each tenant. */
  createSchema(name: string): Promise<void>;
  /** Schema names that start with `prefix`. The match is literal, including `_`. */
  matchingSchemas(prefix: string): Promise<string[]>;
  /** Drops one named schema. PostgreSQL only. */
  dropSchema(name: string): Promise<void>;
  destroy(slug: string): Promise<boolean>;
  list(): Promise<string[]>;
  target(slug: string): string;
  close(): Promise<void>;
  /** Resolves when the server accepts a connection. Absent for SQLite, whose inventory is files. */
  assertReachable?(): Promise<void>;
  /** Drops contact logs for a retry. The failure still throws. */
  silenceContact?(): void;
}
