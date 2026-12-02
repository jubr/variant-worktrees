import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { ABBR_PATTERN, abbreviate, findConfigFile, resolveMiseBinary } from "variant-config";
import { logD, logW } from "../log.js";
import { isTemporaryDirectory } from "../log-directory.js";
import { MiseError, runMise } from "../mise.js";
import type { BootstrapOptions, BootstrapProgress, BootstrapResult, InitOptions } from "../types.js";
import { initProject } from "./init.js";

/**
 * Specification: openspec/specs/variant-api/bootstrap/spec.md
 *
 * Sets up the workspace layout for a project: the root folder, the clone, the links, the Mise file of the root and
 * the init steps in the clone.
 */

export interface BootstrapContext {
  /** `{dir}`: the directory the layout is made in. */
  cwd: string;
  /** The Mise executable the caller was given. */
  miseBinPath?: string;
}

/** The name of the checkout a URL clones into: its last path segment without trailing `/` and a `.git` suffix. */
export const checkoutName = (url: string): string => {
  const withoutScheme = url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const hadScheme = withoutScheme !== url.trim();
  const path = withoutScheme.replace(/\/+$/, "");
  // AIDEV-NOTE: with a scheme, the text before the first `/` is the host (and port), never a name.
  const candidate = hadScheme
    ? path.includes("/")
      ? path.slice(path.lastIndexOf("/") + 1)
      : ""
    : path.split(/[/:]/).at(-1);
  const name = (candidate ?? "").replace(/\.git$/, "");
  if (name === "") {
    throw new Error(`Cannot name the checkout: the URL ${JSON.stringify(url)} has no last path segment`);
  }
  return name;
};

const DEFAULT_SYMLINKS = ".agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md";

/** The names to link; an entry that is not a plain name is refused. */
const symlinkNames = (list: string): string[] => {
  const names = list
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  for (const name of names) {
    if (name === "." || name === ".." || /[\\/]/.test(name)) {
      throw new Error(`Invalid symlinks entry ${JSON.stringify(name)}: it must be a plain file or directory name`);
    }
  }
  return names;
};

/** The directory name of the checkout: `mainDir` when given, else the name the URL has. */
const mainDirName = (mainDir: string | undefined, url: string): string => {
  if (mainDir === undefined) {
    return checkoutName(url);
  }
  const name = typeof mainDir === "string" ? mainDir.trim() : "";
  if (name === "" || name === "." || name === ".." || /[\\/]/.test(name)) {
    throw new Error(
      `Invalid mainDir ${JSON.stringify(mainDir)}: it must be a plain directory name, not empty, . or .., and without a path separator`,
    );
  }
  return name;
};

const pathExists = (path: string): boolean => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

type Report = (event: BootstrapProgress) => void;

/** Links `<root>/<name>` to `<main>/<name>` for each name, relative; what is missing or present is reported, not changed. */
const linkNames = (
  root: string,
  main: string,
  names: string[],
  explicit: boolean,
  report: Report,
): BootstrapResult["symlinks"] =>
  names.map((name) => {
    const path = join(root, name);
    const target = join(basename(main), name);
    if (!pathExists(join(main, name))) {
      report({ step: "symlink", name, status: "missing", path, target });
      const message = `${name} is not in ${main}; not linked`;
      if (explicit) {
        logW(message, { step: "bootstrap" });
      } else {
        logD(message, { step: "bootstrap" });
      }
      return { name, status: "missing", path };
    }
    if (pathExists(path)) {
      report({ step: "symlink", name, status: "exists", path, target });
      return { name, status: "exists", path };
    }
    report({ step: "symlink", name, status: "created", path, target });
    symlinkSync(target, path);
    return { name, status: "created", path };
  });

/** The database variables of `variants.yaml` for PostgreSQL, as placeholders to replace. */
const miseLocalText = (abbr: string): string =>
  [
    "# Database settings for the variants of this workspace; replace the placeholders.",
    "# This file is outside the repository on purpose: it holds the credentials.",
    "[env]",
    'POSTGRES_HOST = "127.0.0.1"',
    'POSTGRES_PORT = "5432"',
    `POSTGRES_DB = ${JSON.stringify(abbr)}`,
    'POSTGRES_USER = "<your-user>"',
    'POSTGRES_PASSWORD = "<your-password>"',
    "",
  ].join("\n");

/** Writes `<root>/mise.local.toml` unless it exists, and marks a file it wrote as trusted for Mise. */
const writeMiseLocal = (
  root: string,
  abbr: string,
  miseBinPath: string | undefined,
  report: Report,
): BootstrapResult["miseLocal"] => {
  const file = join(root, "mise.local.toml");
  if (pathExists(file)) {
    report({ step: "mise-local", status: "exists", file });
    return { status: "exists", file };
  }
  report({ step: "mise-local", status: "created", file });
  writeFileSync(file, miseLocalText(abbr));
  const binary = resolveMiseBinary({ configured: miseBinPath });
  if (binary === undefined) {
    logD(`Mise was not found; ${file} is not marked as trusted`, { step: "bootstrap" });
  } else {
    report({ step: "mise-trust-file", file });
    runMise({ directory: root, binary }, ["trust", file]);
  }
  return { status: "created", file };
};

/** `mise trust --all` in the clone when asked; nothing is installed. */
const trustClone = (
  main: string,
  trust: "yes" | "no",
  miseBinPath: string | undefined,
  report: Report,
): BootstrapResult["miseTrust"] => {
  if (trust === "no") {
    report({ step: "mise-trust-clone", status: "skipped", main });
    return { status: "skipped", message: "the Mise configuration of the clone is not trusted (--mise-trust=no)" };
  }
  const binary = resolveMiseBinary({ configured: miseBinPath });
  if (binary === undefined) {
    throw new Error("Mise was not found. Set variant.mise.binPath to the executable.");
  }
  report({ step: "mise-trust-clone", status: "trusted", main });
  logD("mise trust --all", { step: "bootstrap" });
  runMise({ directory: main, binary }, ["trust", "--all"]);
  return { status: "trusted", message: `trusted the Mise configuration of ${main}` };
};

/** The failure of an init step that Mise refused as untrusted, with what to do next. */
const untrustedFailure = (error: unknown, main: string): unknown =>
  error instanceof MiseError && error.untrusted
    ? new Error(
        `${error.message}\nThe Mise configuration of the clone is not trusted. Read it, then run \`mise trust\` in ${main}` +
          ` or bootstrap again with --mise-trust=yes; finish with: variant -C ${main} init`,
      )
    : error;

/** The branch the remote's HEAD points at, or undefined when the remote cannot be asked or has none. */
const remoteDefaultBranch = (url: string): string | undefined => {
  const result = spawnSync("git", ["ls-remote", "--symref", "--", url, "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    timeout: 20_000,
  });
  if (result.error || result.status !== 0) {
    return undefined;
  }
  return /^ref:\s+refs\/heads\/(\S+)\s+HEAD$/m.exec(result.stdout ?? "")?.[1];
};

/** `git clone` without prompts; a failure carries the message of git. */
const clone = (url: string, name: string, cwd: string, branch: string | undefined): void => {
  const result = spawnSync(
    "git",
    ["clone", "--quiet", ...(branch === undefined ? [] : ["--branch", branch]), "--", url, name],
    {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    },
  );
  if (result.error || result.status !== 0) {
    const message =
      `${result.stderr ?? ""}${result.stdout ?? ""}`.trim() || result.error?.message || "git clone failed";
    throw new Error(message);
  }
};

export const bootstrapProject = (context: BootstrapContext, options: BootstrapOptions): BootstrapResult => {
  const directory = resolve(context.cwd);
  const url = typeof options.url === "string" ? options.url.trim() : "";
  if (url === "") {
    throw new Error("A git URL is required: url");
  }
  const name = mainDirName(options.mainDir, url);
  const abbr = options.abbr ?? abbreviate(name);
  if (!ABBR_PATTERN.test(abbr)) {
    throw new Error(
      `Invalid abbr ${JSON.stringify(abbr)}: use lowercase letters and digits, optionally separated by single -`,
    );
  }
  const branch = options.branch === undefined ? undefined : options.branch.trim();
  if (branch !== undefined && (branch === "" || branch.startsWith("-"))) {
    throw new Error(
      `Invalid branch ${JSON.stringify(options.branch)}: it must name a branch or tag and not start with -`,
    );
  }
  const miseTrust = options.miseTrust ?? "no";
  if (miseTrust !== "yes" && miseTrust !== "no") {
    throw new Error(`miseTrust must be yes or no, not ${JSON.stringify(miseTrust)}`);
  }
  const names = symlinkNames(options.symlinks ?? DEFAULT_SYMLINKS);
  const root = resolve(directory, options.root ?? abbr);
  const main = join(root, name);
  if (existsSync(main)) {
    throw new Error(`${main} already exists; bootstrap clones into a new directory`);
  }
  if (existsSync(root) && !statSync(root).isDirectory()) {
    throw new Error(`${root} exists and is not a directory`);
  }

  const report: Report = (event) => options.onProgress?.(event);
  // AIDEV-NOTE: the branch shown is the asked one, else the remote's own default, which only the remote can say
  const shown = branch ?? remoteDefaultBranch(url);
  const at = shown === undefined ? {} : { branch: shown };
  report({ step: "start", directory, root, abbr, url, main, ...at });
  const createdRoot = !existsSync(root);
  mkdirSync(root, { recursive: true });
  report({ step: "clone", url, main, ...at });
  try {
    clone(url, name, root, branch);
  } catch (error) {
    if (createdRoot) {
      rmSync(root, { recursive: true, force: true });
    }
    throw error;
  }

  // AIDEV-NOTE: `mise trust` does not work in a temporary directory, so say so once, whichever trust steps follow
  if (isTemporaryDirectory(root)) {
    logW(
      `${root} is in a temporary directory, where mise trust does not work: the Mise files stay untrusted. Bootstrap in a directory outside it, or trust them there by hand`,
      { step: "bootstrap" },
    );
  }

  const symlinks = linkNames(root, main, names, options.symlinks !== undefined, report);

  const miseLocal = writeMiseLocal(root, abbr, context.miseBinPath, report);

  // AIDEV-NOTE: a repository that already has a variants.yaml keeps it unless `force` replaces it; `init` itself would refuse.
  const keepsFile = options.force !== true && findConfigFile(main) !== undefined;
  const initOptions: InitOptions = {
    abbr,
    ...(options.prefix === undefined ? {} : { prefix: options.prefix }),
    ...(options.gitignore === undefined ? {} : { gitignore: options.gitignore }),
    ...(options.mise === undefined ? {} : { mise: options.mise }),
    ...(options.force === undefined ? {} : { force: options.force }),
    file: options.file !== false && !keepsFile,
  };
  const trusted = trustClone(main, miseTrust, context.miseBinPath, report);
  let init: BootstrapResult["init"];
  report({ step: "init", main });
  try {
    init = initProject({ cwd: main, miseBinPath: context.miseBinPath }, initOptions);
  } catch (error) {
    throw untrustedFailure(error, main);
  }

  report({ step: "init-result", result: init });
  return { directory, url, abbr, root, main, symlinks, miseLocal, miseTrust: trusted, init };
};
