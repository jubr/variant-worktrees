import { lstatSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { resolveMiseBinary } from "variant-config";
import { logD, logW } from "../log.js";
import { isTemporaryDirectory } from "../log-directory.js";
import { MiseError, runMise } from "../mise.js";
import type { BootstrapProgress, BootstrapResult } from "../types.js";

/** The names to link; an entry that is not a plain name is refused. */
export const symlinkNames = (list: string): string[] => {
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

const pathExists = (path: string): boolean => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

export type LayoutReport = (event: BootstrapProgress) => void;

/** Links `<root>/<name>` to `<main>/<name>` for each name, relative; what is missing or present is reported, not changed. */
export const linkNames = (
  root: string,
  main: string,
  names: string[],
  explicit: boolean,
  report: LayoutReport,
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
export const writeMiseLocal = (
  root: string,
  abbr: string,
  miseBinPath: string | undefined,
  report: LayoutReport,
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

/** `mise trust --all` in the checkout when asked; nothing is installed. */
export const trustClone = (
  main: string,
  trust: "yes" | "no",
  miseBinPath: string | undefined,
  report: LayoutReport,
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
export const untrustedFailure = (error: unknown, main: string): unknown =>
  error instanceof MiseError && error.untrusted
    ? new Error(
        `${error.message}\nThe Mise configuration of the clone is not trusted. Read it, then run \`mise trust\` in ${main}` +
          ` or bootstrap again with --mise-trust=yes; finish with: variant -C ${main} init`,
      )
    : error;

/** One warning when `root` is a temporary directory, where `mise trust` does not work. */
export const warnTemporaryDirectory = (root: string): void => {
  // AIDEV-NOTE: `mise trust` does not work in a temporary directory, so say so once, whichever trust steps follow
  if (!isTemporaryDirectory(root)) {
    return;
  }
  logW(
    `${root} is in a temporary directory, where mise trust does not work: the Mise files stay untrusted. Bootstrap in a directory outside it, or trust them there by hand`,
    { step: "bootstrap" },
  );
};
