import { statSync } from "node:fs";
import { findConfigFile, loadConfig } from "variant-config";

const known = new Map<string, { signature: string; has: boolean }>();

/** Path, mtime and size of the config file `cwd` would read, or `none`. */
const signatureOf = (cwd: string): string => {
  try {
    const file = findConfigFile(cwd);
    if (file === undefined) {
      return "none";
    }
    const { mtimeMs, size } = statSync(file);
    return `${file}:${mtimeMs}:${size}`;
  } catch {
    return "none";
  }
};

/**
 * Whether the directory play would use has a watch to start.
 * A listed `variant.watches` entry counts. When that key is absent, so does a watch detection would start.
 * A script named `test` and then later `watch` does not.
 */
export const directoryHasWatches = (cwd: string): boolean => {
  const signature = signatureOf(cwd);
  const cached = known.get(cwd);
  if (cached?.signature === signature) {
    return cached.has;
  }
  let has = false;
  try {
    has = Object.keys(loadConfig({ cwd, environment: () => ({}) }).variant.watches).length > 0;
  } catch {
    has = false;
  }
  known.set(cwd, { signature, has });
  return has;
};
