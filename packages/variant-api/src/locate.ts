import { existsSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import type { OperationContext } from "./operations/types.js";
import { gitRoot, sanitizeSlug, worktreeEntries } from "./slug.js";
import { primaryWorktree } from "./worktree.js";

const realpathOrSelf = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
};

/**
 * The directory git should be asked in. The variant root is not a checkout, so an operation started there uses
 * `variant.main`. A start inside a checkout keeps that directory, which is how a variant worktree names its own slug.
 */
export const repositoryDirectory = (context: OperationContext): string => {
  const main = context.config.variant.main;
  const root = context.config.variant.root;
  const cwd = realpathOrSelf(context.cwd);
  if (main && root && cwd === realpathOrSelf(root) && cwd !== realpathOrSelf(main)) {
    return main;
  }
  // AIDEV-NOTE: a working directory inside a worktree that was removed cannot be inspected; the main tree is the one known repository. Only `existsSync` is used here: nothing is created at the missing path.
  if (!existsSync(context.cwd) && main && existsSync(main)) {
    return main;
  }
  return context.cwd;
};

/** The root of the git checkout that holds `cwd`, or `cwd` itself outside a git repository. */
export const checkoutRoot = (cwd: string): string => {
  try {
    return realpathSync(gitRoot(cwd));
  } catch {
    return cwd;
  }
};

/**
 * The directory of the variant's worktree if it has one: the primary checkout for `main`, the current directory when
 * worktrees are not used, otherwise the worktree git knows for the slug or the `<prefix><slug>` directory below the root.
 */
export const locateWorktree = (context: OperationContext, slug: string): string | undefined => {
  if (slug === "main") {
    const directory = repositoryDirectory(context);
    try {
      return primaryWorktree(directory);
    } catch {
      return directory;
    }
  }
  const directory = repositoryDirectory(context);
  if (!context.useWorktree) {
    return checkoutRoot(directory);
  }
  const { branchPrefixes, prefix } = context.config.variant;
  try {
    const found = worktreeEntries(directory).find(
      (entry) => entry.branch && sanitizeSlug(entry.branch, branchPrefixes) === slug,
    );
    if (found) {
      return resolve(found.path);
    }
  } catch {
    // not a git repository: fall through to the conventional directory
  }
  const conventional = join(context.variantRoot, `${prefix}${slug}`);
  return existsSync(conventional) ? conventional : undefined;
};
