import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { ABBR_PATTERN, abbreviate, findConfigFile } from "variant-config";
import type { BootstrapOptions, BootstrapResult, InitOptions } from "../types.js";
import { initProject } from "./init.js";
import { DEFAULT_SYMLINKS, mainDirName } from "./layout-names.js";
import {
  type LayoutReport,
  linkNames,
  symlinkNames,
  trustClone,
  untrustedFailure,
  warnTemporaryDirectory,
  writeMiseLocal,
} from "./layout-steps.js";

export { checkoutName } from "./layout-names.js";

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

  const report: LayoutReport = (event) => options.onProgress?.(event);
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

  warnTemporaryDirectory(root);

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
