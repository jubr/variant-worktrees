/**
 * Specification: openspec/specs/variant-api/bootstrap/spec.md
 *
 * Names of the workspace layout, shared by `bootstrap` and `init --bootstrap=yes`.
 */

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

export const DEFAULT_SYMLINKS = ".agents,.vscode,AGENTS.md,CONTRIBUTING.md,CLAUDE.md";

/** The directory name of the checkout: `mainDir` when given, else the name the URL has. */
export const mainDirName = (mainDir: string | undefined, url: string): string => {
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
