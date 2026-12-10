import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { abbreviate, DEFAULT_PREFIX, findConfigFile, renderInitConfig, resolveMiseBinary } from "variant-config";
import { miseEnvironment, readVariableSources } from "../mise.js";
import { augmentMiseConfig } from "../mise-augment.js";
import { checkBun } from "../mise-bun.js";
import type { InitOptions, InitResult } from "../types.js";
import { checkoutName, DEFAULT_SYMLINKS, mainDirName } from "./layout-names.js";
import {
  linkNames,
  symlinkNames,
  trustClone,
  untrustedFailure,
  warnTemporaryDirectory,
  writeMiseLocal,
} from "./layout-steps.js";

/**
 * Specification: openspec/specs/variant-api/init/spec.md
 *
 * Bootstraps a directory for Variant. Everything is checked before anything is written, so a refusal changes nothing.
 */

export interface InitContext {
  cwd: string;
  /** The Mise executable the caller was given. */
  miseBinPath?: string;
  /** Replaces `renameSync` for the checkout move. Callers leave it unset. */
  rename?: (from: string, to: string) => void;
}

const validatePrefix = (prefix: string): void => {
  if (prefix === "" || /[\\/]/.test(prefix)) {
    throw new Error(`Invalid prefix ${JSON.stringify(prefix)}: it must not be empty or contain a path separator`);
  }
};

const gitignoreStep = (directory: string, prefix: string): InitResult["gitignore"] => {
  const file = join(directory, ".gitignore");
  const line = `${prefix}*`;
  if (!existsSync(file)) {
    writeFileSync(file, `${line}\n`);
    return { status: "created", changed: true, file, message: `created .gitignore with ${line}` };
  }
  const content = readFileSync(file, "utf8");
  if (content.split(/\r?\n/).includes(line)) {
    return { status: "unchanged", changed: false, file, message: `.gitignore already holds ${line}` };
  }
  writeFileSync(file, `${content}${content === "" || content.endsWith("\n") ? "" : "\n"}${line}\n`);
  return { status: "appended", changed: true, file, message: `added ${line} to .gitignore` };
};

/** Where each variable comes from; empty without Mise or when Mise cannot say. */
const sourcesOf = (directory: string, binary: string | undefined): Record<string, string> => {
  try {
    return readVariableSources({ directory, binary });
  } catch {
    return {};
  }
};

const skipped = { changed: false, file: null, message: "skipped" } as const;

export const MIGRATE_NOT_CHECKOUT = "Migrate to workspace layout needs a git checkout at this folder.";
export const MIGRATE_OTHER_WORKTREES = "Migrate to workspace layout needs a checkout with no other worktrees.";
export const MIGRATE_ALREADY_MAIN = "This folder is already the main checkout of a workspace.";

const gitText = (cwd: string, args: string[]): string | undefined => {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  if (result.error || result.status !== 0) {
    return undefined;
  }
  const text = (result.stdout ?? "").trim();
  return text === "" ? undefined : text;
};

const isInside = (directory: string, path: string): boolean => {
  const relation = relative(directory, path);
  return relation === "" || (!relation.startsWith("..") && !isAbsolute(relation));
};

const entryExists = (path: string): boolean => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

/** A simple root checkout: toplevel, `.git` is a directory, no other worktree, no parent link into it. */
const assertCanMigrate = (directory: string): void => {
  const toplevel = gitText(directory, ["rev-parse", "--show-toplevel"]);
  const gitDirectory = entryExists(join(directory, ".git")) && lstatSync(join(directory, ".git")).isDirectory();
  if (toplevel === undefined || realpathSync(toplevel) !== realpathSync(directory) || !gitDirectory) {
    throw new Error(MIGRATE_NOT_CHECKOUT);
  }
  const listed = gitText(directory, ["worktree", "list", "--porcelain"]) ?? "";
  const worktrees = listed.split("\n").filter((line) => line.startsWith("worktree ")).length;
  if (worktrees > 1) {
    throw new Error(MIGRATE_OTHER_WORKTREES);
  }
  const parent = dirname(directory);
  for (const name of DEFAULT_SYMLINKS.split(",")) {
    const link = join(parent, name);
    if (!entryExists(link) || !lstatSync(link).isSymbolicLink()) {
      continue;
    }
    let target: string;
    try {
      target = realpathSync(link);
    } catch {
      continue;
    }
    if (isInside(directory, target)) {
      throw new Error(MIGRATE_ALREADY_MAIN);
    }
  }
};

/** The first reason this directory cannot become a workspace root, or nothing when it can. */
export const migrateRefusal = (directory: string): string | undefined => {
  try {
    assertCanMigrate(directory);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

/** Default symlink names that are already in the directory, in default-list order. */
export const presentSymlinks = (directory: string): string =>
  DEFAULT_SYMLINKS.split(",")
    .filter((name) => entryExists(join(directory, name)))
    .join(",");

/** `{main}` from the origin URL, else the directory basename. No fetch. */
export const derivedMainName = (directory: string): string => mainNameOf(directory, undefined);

/** `{main}` from `--main-dir`, else the origin URL, else the directory basename. No fetch. */
const mainNameOf = (directory: string, mainDir: string | undefined): string => {
  if (mainDir !== undefined) {
    return mainDirName(mainDir, "https://example.test/placeholder.git");
  }
  const url = gitText(directory, ["remote", "get-url", "origin"]);
  if (url !== undefined) {
    try {
      return mainDirName(checkoutName(url), "https://example.test/placeholder.git");
    } catch {
      // The URL has no plain directory name: use the folder name.
    }
  }
  return basename(directory);
};

/** Entries that belong at the workspace root, not inside the moved checkout. `_v-` is that literal prefix. */
const staysAtRoot = (entry: string): boolean =>
  entry === "mise.local.toml" ||
  entry === ".specstory" ||
  entry === "_ref" ||
  entry === "_reference" ||
  entry.startsWith("_v-");

const migrateProject = (context: InitContext, options: InitOptions): InitResult => {
  const directory = resolve(context.cwd);
  assertCanMigrate(directory);
  const name = mainNameOf(directory, options.mainDir);
  const main = join(directory, name);
  if (entryExists(main)) {
    throw new Error(`Cannot migrate: ${main} already exists.`);
  }
  const names = symlinkNames(options.symlinks ?? DEFAULT_SYMLINKS);
  mkdirSync(main);
  const rename = context.rename ?? renameSync;
  for (const entry of readdirSync(directory)) {
    if (entry === name || staysAtRoot(entry)) {
      continue;
    }
    const from = join(directory, entry);
    try {
      rename(from, join(main, entry));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Cannot migrate: failed to move ${entry}. ${detail}`);
    }
  }
  warnTemporaryDirectory(directory);
  const report = () => {};
  const symlinks = linkNames(directory, main, names, options.symlinks !== undefined, report);
  const abbr = abbreviate(name);
  const miseLocal = writeMiseLocal(directory, abbr, context.miseBinPath, report);
  const miseTrust = options.miseTrust === "yes" ? "yes" : "no";
  const trusted = trustClone(main, miseTrust, context.miseBinPath, report);
  const keepsFile = options.force !== true && findConfigFile(main) !== undefined;
  const { bootstrap: _bootstrap, symlinks: _symlinks, mainDir: _mainDir, miseTrust: _miseTrust, ...rest } = options;
  let result: InitResult;
  try {
    result = initProject({ ...context, cwd: main }, { ...rest, abbr, file: options.file !== false && !keepsFile });
  } catch (error) {
    throw untrustedFailure(error, main);
  }
  return { ...result, layout: { root: directory, main, symlinks, miseLocal, miseTrust: trusted } };
};

export const initProject = (context: InitContext, options: InitOptions = {}): InitResult => {
  validatePrefix(options.prefix ?? DEFAULT_PREFIX);
  if (
    options.bootstrap !== "yes" &&
    (options.symlinks !== undefined || options.mainDir !== undefined || options.miseTrust !== undefined)
  ) {
    throw new Error("--symlinks, --main-dir, and --mise-trust require --bootstrap=yes");
  }
  if (options.bootstrap === "yes") {
    return migrateProject(context, options);
  }
  const directory = resolve(context.cwd);
  const prefix = options.prefix ?? DEFAULT_PREFIX;
  validatePrefix(prefix);
  const wantFile = options.file !== false;

  if (wantFile && options.force !== true) {
    const existing = findConfigFile(directory);
    if (existing !== undefined) {
      throw new Error(`${existing} already exists; use force to replace the variants.yaml of this directory`);
    }
  }

  const binary = resolveMiseBinary({ configured: context.miseBinPath });
  let file: string | null = null;
  let detected: InitResult["detected"] = null;
  if (wantFile) {
    const environment = miseEnvironment({ directory, binary });
    const rendered = renderInitConfig(directory, {
      prefix,
      environment,
      sources: sourcesOf(directory, binary),
      ...(options.abbr === undefined ? {} : { abbr: options.abbr }),
    });
    file = join(directory, "variants.yaml");
    writeFileSync(file, rendered.text);
    detected = rendered.detected;
  }

  const gitignore: InitResult["gitignore"] =
    options.gitignore === false ? { status: "skipped", ...skipped } : gitignoreStep(directory, prefix);

  let mise: InitResult["mise"] = { status: "skipped", ...skipped };
  if (options.mise !== false) {
    const result = augmentMiseConfig({ directory, miseBinPath: context.miseBinPath });
    mise = {
      status: result.status,
      changed: result.status === "created" || result.status === "added" || result.status === "migrated",
      file: result.file ?? null,
      message: result.message,
    };
  }

  // AIDEV-NOTE: A check, not a step: it changes nothing and a failed probe is only "unchecked", so init never fails on it.
  const bun = checkBun({ directory, binary, env: process.env });

  return { directory, prefix, file, gitignore, mise, bun, detected };
};
