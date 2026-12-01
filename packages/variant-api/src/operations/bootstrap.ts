import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { ABBR_PATTERN, abbreviate } from "variant-config";
import type { BootstrapOptions, BootstrapResult } from "../types.js";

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

/** `git clone` without prompts; a failure carries the message of git. */
const clone = (url: string, name: string, cwd: string): void => {
  const result = spawnSync("git", ["clone", "--quiet", "--", url, name], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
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
  const name = checkoutName(url);
  const abbr = options.abbr ?? abbreviate(name);
  if (!ABBR_PATTERN.test(abbr)) {
    throw new Error(
      `Invalid abbr ${JSON.stringify(abbr)}: use lowercase letters and digits, optionally separated by single -`,
    );
  }
  const root = resolve(directory, options.root ?? abbr);
  const main = join(root, name);
  if (existsSync(main)) {
    throw new Error(`${main} already exists; bootstrap clones into a new directory`);
  }
  if (existsSync(root) && !statSync(root).isDirectory()) {
    throw new Error(`${root} exists and is not a directory`);
  }

  const createdRoot = !existsSync(root);
  mkdirSync(root, { recursive: true });
  try {
    clone(url, name, root);
  } catch (error) {
    if (createdRoot) {
      rmSync(root, { recursive: true, force: true });
    }
    throw error;
  }

  return { directory, url, abbr, root, main };
};
