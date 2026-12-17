import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod/v4";
import { migrateLegacy } from "./legacy.js";
import { parseOperational } from "./parse.js";
import {
  DbConfigSchema,
  envSegment,
  LOCAL_FILENAME,
  type ResolvedRuntime,
  RUNTIME_FILE,
  type Runtime,
  type RuntimeChats,
  type RuntimeWatch,
  RuntimeWatchSchema,
  STATE_FILE,
  type StateFile,
  StateFileSchema,
  VariantsLocalSchema,
} from "./schema.js";

const TEMPLATE = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/** Replaces `${NAME}` in every string with the environment variable `NAME`; an unset variable leaves the template. */
const expandEnv = (value: unknown, env: NodeJS.ProcessEnv): unknown => {
  if (typeof value === "string") {
    return value.replace(TEMPLATE, (template, name: string) => env[name] ?? template);
  }
  if (Array.isArray(value)) {
    return value.map((item) => expandEnv(item, env));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expandEnv(item, env)]));
  }
  return value;
};

const resolveRuntime = (runtime: Runtime, file: string, warnings: string[]): ResolvedRuntime => {
  const { db, ...rest } = runtime;
  if (!db) {
    return rest;
  }
  const { port, ...dbRest } = db;
  const numeric = typeof port === "string" ? (/^\d+$/.test(port) ? Number(port) : undefined) : port;
  if (typeof port === "string" && numeric === undefined) {
    warnings.push(`${file}: invalid runtime.db.port`);
  }
  return { ...rest, db: numeric === undefined ? dbRest : { ...dbRest, port: numeric } };
};

export interface LocalState {
  runtime?: ResolvedRuntime;
  /** Notices of names of an earlier version that were read under the current ones. */
  migrations: string[];
  /** Recoverable problems in the operational files, `<file>: unknown key <path>` and invalid values. */
  warnings: string[];
}

const readLegacy = (configDir: string, env: NodeJS.ProcessEnv): LocalState => {
  const path = join(configDir, LOCAL_FILENAME);
  if (!existsSync(path)) {
    return { migrations: [], warnings: [] };
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(readFileSync(path, "utf8"));
  } catch {
    return { migrations: [], warnings: [`${path}: unreadable`] };
  }
  const { data, notices } = migrateLegacy(parsed ?? {}, path);
  const warnings: string[] = [];
  const { data: local, warnings: parsedWarnings } = parseOperational(VariantsLocalSchema, expandEnv(data, env), path);
  warnings.push(...parsedWarnings);
  if (!local?.runtime) {
    return { migrations: notices, warnings };
  }
  return { runtime: resolveRuntime(local.runtime, path, warnings), migrations: notices, warnings };
};

const dbFromState = (state: StateFile): ResolvedRuntime["db"] => {
  if (state.type === undefined && state.target === undefined) {
    return undefined;
  }
  if (state.type === "sqlite") {
    return {
      ...(state.type ? { type: state.type } : {}),
      ...(state.target ? { database: state.target } : {}),
    };
  }
  return {
    ...(state.type ? { type: state.type } : {}),
    ...(state.target ? { schema: state.target } : {}),
  };
};

/** The chats with every empty list left out, or `undefined` when no list has an entry. */
const withoutEmptyLists = (chats: RuntimeChats | undefined): RuntimeChats | undefined => {
  const lists = Object.entries(chats ?? {}).filter(([, list]) => list !== undefined && list.length > 0);
  return lists.length === 0 ? undefined : (Object.fromEntries(lists) as RuntimeChats);
};

const runtimeFromState = (state: StateFile): ResolvedRuntime => {
  const db = dbFromState(state);
  return {
    ...(state.slug ? { slug: state.slug } : {}),
    ...(state.mode ? { mode: state.mode } : {}),
    ...(state.dir ? { dir: state.dir } : {}),
    ...(state.log ? { log: state.log } : {}),
    ...(state.createdAt ? { createdAt: state.createdAt } : {}),
    ...(db ? { db } : {}),
    ...(state.watches ? { watches: state.watches } : {}),
    ...(state.phase ? { phase: state.phase } : {}),
    ...(withoutEmptyLists(state.chats) ? { chats: withoutEmptyLists(state.chats) } : {}),
  };
};

/** `data` of a state file with the former `dialect` key read as `type`, which wins when both exist. */
const withType = (data: unknown): unknown => {
  if (typeof data !== "object" || data === null || !("dialect" in data)) {
    return data;
  }
  const { dialect, ...rest } = data as Record<string, unknown>;
  return { type: dialect, ...rest };
};

/** Reads `.cache/variant/state.yaml`. Absent file is `undefined`. A bad part is dropped and warned. */
const readStateFile = (configDir: string): { state?: StateFile; warnings: string[] } | undefined => {
  const path = join(configDir, STATE_FILE);
  if (!existsSync(path)) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(readFileSync(path, "utf8"));
  } catch {
    return { warnings: [`${path}: unreadable`] };
  }
  const { data, warnings } = parseOperational(StateFileSchema, withType(parsed ?? {}), path);
  return data ? { state: data, warnings } : { warnings };
};

const DumpWatchSchema = RuntimeWatchSchema.extend({
  dir: z.string().min(1).optional(),
  command: z.string().min(1).optional(),
});

const RuntimeDumpSchema = z.strictObject({
  db: DbConfigSchema.optional(),
  watches: z.record(z.string().min(1), DumpWatchSchema).optional(),
  configPath: z.string().min(1).optional(),
});

/** Former `dialect` and `filename` in the detection dump, renamed before validation so they are not unknown keys. */
const normalizeDump = (data: unknown): unknown => {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return data;
  }
  const copy = structuredClone(data) as Record<string, unknown>;
  const db = copy.db;
  if (typeof db === "object" && db !== null && !Array.isArray(db)) {
    const record = db as Record<string, unknown>;
    if (record.type === undefined && "dialect" in record) {
      record.type = record.dialect;
    }
    delete record.dialect;
    if (record.database === undefined && "filename" in record) {
      record.database = record.filename;
    }
    delete record.filename;
  }
  return copy;
};

const readDump = (configDir: string): { db?: ResolvedRuntime["db"]; warnings: string[] } => {
  const path = join(configDir, RUNTIME_FILE);
  if (!existsSync(path)) {
    return { warnings: [] };
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(readFileSync(path, "utf8"));
  } catch {
    return { warnings: [`${path}: unreadable`] };
  }
  const { data, warnings } = parseOperational(RuntimeDumpSchema, normalizeDump(parsed ?? {}), path);
  return { ...(data?.db ? { db: data.db } : {}), warnings };
};

const readLocal = (configDir: string, env: NodeJS.ProcessEnv): LocalState => {
  const read = readStateFile(configDir);
  if (!read) {
    return readLegacy(configDir, env);
  }
  if (!read.state) {
    return { migrations: [], warnings: read.warnings };
  }
  const runtime = runtimeFromState(read.state);
  const dumped = readDump(configDir);
  if (dumped.db) {
    runtime.db = { ...runtime.db, ...dumped.db };
  }
  return { runtime, migrations: [], warnings: [...read.warnings, ...dumped.warnings] };
};

const positiveInteger = (name: string, value: string): number => {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`${name} must be a positive integer, got "${value}"`);
  }
  return number;
};

const absoluteUrl = (name: string, value: string): string => {
  if (!URL.canParse(value)) {
    throw new Error(`${name} must be an absolute URL, got "${value}"`);
  }
  return value;
};

/** The `VARIANT_<KEY>_PORT`, `_URL` and `_PID` variables of one watch. An empty variable counts as unset. */
const watchOverrides = (key: string, env: NodeJS.ProcessEnv): RuntimeWatch => {
  const segment = envSegment(key);
  const read = (suffix: "PORT" | "URL" | "PID"): [string, string] | undefined => {
    const name = `VARIANT_${segment}_${suffix}`;
    const value = env[name];
    return value === undefined || value === "" ? undefined : [name, value];
  };
  const port = read("PORT");
  const url = read("URL");
  const pid = read("PID");
  return {
    ...(port ? { port: positiveInteger(...port) } : {}),
    ...(pid ? { pid: positiveInteger(...pid) } : {}),
    ...(url ? { url: absoluteUrl(...url) } : {}),
  };
};

/**
 * The `runtime` section of `<configDir>/variants.local.yaml`, with environment templates replaced. For each watch key
 * in `watchKeys` the variables `VARIANT_<KEY>_PORT`, `_URL` and `_PID` win over the file, which makes a runtime state
 * even when there is no file. Nothing when there is neither; throws when the file or an override is invalid.
 */
export const readRuntime = (
  configDir: string,
  env: NodeJS.ProcessEnv = process.env,
  watchKeys: readonly string[] = [],
): ResolvedRuntime | undefined => readRuntimeState(configDir, env, watchKeys).runtime;

/** `readRuntime` with the notices of the names of an earlier version that were read under the current ones. */
export const readRuntimeState = (
  configDir: string,
  env: NodeJS.ProcessEnv = process.env,
  watchKeys: readonly string[] = [],
): LocalState => {
  const { runtime, migrations, warnings } = readLocal(configDir, env);
  const overrides = Object.fromEntries(
    watchKeys
      .map((key) => [key, watchOverrides(key, env)] as const)
      .filter(([, override]) => Object.keys(override).length > 0),
  );
  if (Object.keys(overrides).length === 0) {
    return { ...(runtime ? { runtime } : {}), migrations, warnings };
  }
  const watches = { ...runtime?.watches };
  for (const [key, override] of Object.entries(overrides)) {
    watches[key] = { ...watches[key], ...override };
  }
  return { runtime: { ...runtime, watches }, migrations, warnings };
};

const writeIfChanged = (path: string, text: string): void => {
  if (existsSync(path) && readFileSync(path, "utf8") === text) {
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

const targetOf = (db: Runtime["db"]): string | undefined =>
  db?.schema ?? (db?.type === "sqlite" ? db.database : undefined);

const watchFacts = (watches: Runtime["watches"]): StateFile["watches"] =>
  Object.fromEntries(
    Object.entries(watches ?? {}).map(([key, watch]) => [
      key,
      {
        ...(watch.port !== undefined ? { port: watch.port } : {}),
        ...(watch.pid !== undefined ? { pid: watch.pid } : {}),
        ...(watch.url !== undefined ? { url: watch.url } : {}),
        ...(watch.startedAt !== undefined ? { startedAt: watch.startedAt } : {}),
      },
    ]),
  );

const stateFromRuntime = (runtime: Runtime): StateFile => {
  const target = targetOf(runtime.db);
  return StateFileSchema.parse({
    ...(runtime.slug ? { slug: runtime.slug } : {}),
    ...(runtime.createdAt ? { createdAt: runtime.createdAt } : {}),
    ...(runtime.dir ? { dir: runtime.dir } : {}),
    ...(runtime.db?.type ? { type: runtime.db.type } : {}),
    ...(target ? { target } : {}),
    ...(runtime.mode ? { mode: runtime.mode } : {}),
    ...(runtime.log ? { log: runtime.log } : {}),
    ...(runtime.watches ? { watches: watchFacts(runtime.watches) } : {}),
    ...(runtime.phase ? { phase: runtime.phase } : {}),
    ...(withoutEmptyLists(runtime.chats) ? { chats: withoutEmptyLists(runtime.chats) } : {}),
  });
};

const configPathOf = (configDir: string): string | undefined =>
  ["variants.yaml", "variants.yml"].map((name) => join(configDir, name)).find((path) => existsSync(path));

/**
 * Writes `.cache/variant/state.yaml` and `.cache/variant/runtime.yaml`.
 * Skips a file whose text would not change. Does not create or rewrite `variants.local.yaml`.
 * Specification: openspec/specs/variant-config/core/spec.md
 */
export const writeRuntime = (configDir: string, runtime: Runtime): void => {
  const state = stateFromRuntime(runtime);
  const configPath = configPathOf(configDir);
  const dump = {
    ...(runtime.db ? { db: runtime.db } : {}),
    ...(runtime.watches ? { watches: watchFacts(runtime.watches) } : {}),
    ...(configPath ? { configPath } : {}),
  };
  writeIfChanged(join(configDir, STATE_FILE), stringifyYaml(state));
  writeIfChanged(join(configDir, RUNTIME_FILE), stringifyYaml(dump));
};

const withoutOperation = (state: StateFile): StateFile => {
  const { mode: _mode, log: _log, watches: _watches, ...kept } = state;
  return kept;
};

/**
 * Clears `mode`, `log` and `watches` from the state file and the process facts from the dump.
 * Keeps identity fields. Does not create or rewrite `variants.local.yaml`.
 */
export const clearRuntime = (configDir: string): void => {
  const statePath = join(configDir, STATE_FILE);
  const dumpPath = join(configDir, RUNTIME_FILE);
  const read = readStateFile(configDir);
  if (read && !read.state) {
    return;
  }
  const state = read?.state ?? stateFromRuntime(readLegacy(configDir, {}).runtime ?? {});
  const kept = withoutOperation(state);
  if (Object.keys(kept).length === 0) {
    rmSync(statePath, { force: true });
    rmSync(dumpPath, { force: true });
    return;
  }
  writeIfChanged(statePath, stringifyYaml(kept));
  if (existsSync(dumpPath)) {
    try {
      const dump = (parseYaml(readFileSync(dumpPath, "utf8")) ?? {}) as Record<string, unknown>;
      delete dump.watches;
      writeIfChanged(dumpPath, stringifyYaml(dump));
    } catch {
      rmSync(dumpPath, { force: true });
    }
  }
};

export interface ReadRuntimesOptions {
  /** The resolved variant root. */
  root: string;
  /** The resolved `variant.prefix`. */
  prefix: string;
  /** The directory of the primary git worktree. */
  main: string;
  env?: NodeJS.ProcessEnv;
}

export interface DiscoveredRuntime {
  dir: string;
  runtime: ResolvedRuntime;
}

export interface RuntimeReadError {
  dir: string;
  message: string;
}

/**
 * The local runtime states of a workspace: exactly `<root>/<prefix>*\/.cache/variant/state.yaml` and
 * `<main>/.cache/variant/state.yaml`, falling back to `variants.local.yaml` when `state.yaml` is absent. A file
 * that yields no runtime is left out. A recoverable problem is a warning and does not fail the search. `VARIANT_*` overrides
 * are not applied: they describe only the variant that is being run.
 * Specification: openspec/specs/variant-config/cfg-runtime/spec.md
 */
export const readRuntimes = (
  options: ReadRuntimesOptions,
): { states: DiscoveredRuntime[]; errors: RuntimeReadError[]; warnings: string[] } => {
  const env = options.env ?? process.env;
  const prefixed = existsSync(options.root)
    ? readdirSync(options.root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.startsWith(options.prefix))
        .map((entry) => join(options.root, entry.name))
        .sort()
    : [];
  const directories = [...new Set([...prefixed, options.main])];
  const states: DiscoveredRuntime[] = [];
  const errors: RuntimeReadError[] = [];
  const warnings: string[] = [];
  for (const dir of directories) {
    try {
      const { runtime, warnings: found } = readLocal(dir, env);
      warnings.push(...found);
      if (runtime) {
        states.push({ dir, runtime });
      }
    } catch (error) {
      errors.push({ dir, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return { states, errors, warnings };
};
