import { execFile } from "node:child_process";
import type { ActivityLog } from "./variants-actions.ts";

/**
 * Specification: openspec/specs/variant-vscode/cli-version/spec.md
 */

/**
 * The oldest `variant` command that works with this extension. Raise it when the extension starts to rely on CLI
 * behavior that older releases lack (today: the editor socket paths); the check below warns about anything lower.
 */
export const minimumVariantVersion = "0.1.3";

const TOOL = "packslip:jubr/variant-worktrees";
const UPGRADE = "mise upgrade";
const PROBE_TIMEOUT_MS = 5000;
const UPGRADE_TIMEOUT_MS = 120_000;

type Core = readonly [number, number, number];

/** The numeric `major.minor.patch` at the start of `text`; a suffix such as a branch or build is ignored. */
const numericCore = (text: string): Core | undefined => {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(text);
  return match === null ? undefined : [Number(match[1]), Number(match[2]), Number(match[3])];
};

/** Whether `found` is lower than `minimum` by numeric core. A `found` without a version is not older. */
export const isOlderVersion = (found: string, minimum: string): boolean => {
  const have = numericCore(found);
  const need = numericCore(minimum);
  if (have === undefined || need === undefined) {
    return false;
  }
  for (let index = 0; index < 3; index += 1) {
    const difference = (have[index] ?? 0) - (need[index] ?? 0);
    if (difference !== 0) {
      return difference < 0;
    }
  }
  return false;
};

export interface VariantVersionDeps {
  /** The workspace folder in which Mise runs. */
  directory: string;
  /** Defaults to {@link minimumVariantVersion}. */
  minimum?: string;
  /** The Mise executable; nothing when none is found. May throw for a setting that is not an executable. */
  binary: () => string | undefined;
  /** Runs `binary args` in `cwd` and resolves with its stdout; rejects with Mise's message when it fails. */
  run?: (binary: string, args: string[], cwd: string, timeoutMs: number) => Promise<string>;
  showWarning: (message: string, ...buttons: string[]) => PromiseLike<string | undefined>;
  showInfo: (message: string) => PromiseLike<unknown>;
  showError: (message: string) => PromiseLike<unknown>;
  /** Told when the notification is shown, and when the upgrade starts and how it ends. */
  log?: Pick<ActivityLog, "info" | "error">;
}

const runWithExecFile = (binary: string, args: string[], cwd: string, timeoutMs: number): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(binary, args, { cwd, timeout: timeoutMs, encoding: "utf8" }, (error, stdout, stderr) => {
      if (error === null) {
        resolve(stdout);
        return;
      }
      reject(new Error(stderr.trim() || error.message));
    });
  });

type Runner = NonNullable<VariantVersionDeps["run"]>;
let defaultRun: Runner = runWithExecFile;

/** Replaces how Mise is run when a check has no `run` of its own; no argument restores the real one. For tests. */
export const setVariantVersionRunner = (run?: Runner): void => {
  defaultRun = run ?? runWithExecFile;
};

/** Whether Mise resolves the tool of the workspace to the version `bleed`. Any failure to find out says no. */
const bleedIsActive = async (deps: VariantVersionDeps, binary: string): Promise<boolean> => {
  try {
    const parsed: unknown = JSON.parse(
      await (deps.run ?? defaultRun)(binary, ["ls", "--current", "--json", TOOL], deps.directory, PROBE_TIMEOUT_MS),
    );
    const entries = Array.isArray(parsed) ? parsed : Object.values(parsed as Record<string, unknown>).flat();
    return entries.some(
      (entry) => typeof entry === "object" && entry !== null && (entry as { version?: unknown }).version === "bleed",
    );
  } catch {
    return false;
  }
};

/**
 * The check of the `variant` command that Mise provides for the workspace, as one function: the first call runs it,
 * later calls do nothing, so an activation shows at most one notification. It resolves when the notification has been
 * answered, so the caller starts it without waiting. Every failure to learn the version is silent.
 */
export const createVariantVersionCheck = (deps: VariantVersionDeps): (() => Promise<void>) => {
  const run: Runner = (...args) => (deps.run ?? defaultRun)(...args);
  let started = false;

  const upgrade = async (binary: string): Promise<void> => {
    const fields = { directory: deps.directory };
    deps.log?.info("mise upgrade started", { ...fields, command: `mise upgrade --bump --no-global ${TOOL}` });
    try {
      await run(binary, ["upgrade", "--bump", "--no-global", TOOL], deps.directory, UPGRADE_TIMEOUT_MS);
    } catch (error) {
      deps.log?.error("mise upgrade failed", error, fields);
      void deps.showError(error instanceof Error ? error.message : String(error));
      return;
    }
    deps.log?.info("mise upgrade succeeded", fields);
    void deps.showInfo("Upgraded the variant cli with Mise. Restart the terminal or window to use it.");
  };

  return async () => {
    if (started) {
      return;
    }
    started = true;
    let binary: string | undefined;
    try {
      binary = deps.binary();
    } catch {
      return;
    }
    if (binary === undefined) {
      return;
    }
    let output: string;
    try {
      output = await run(binary, ["x", "--", "variant", "--version"], deps.directory, PROBE_TIMEOUT_MS);
    } catch {
      return;
    }
    const found = output.trim().split(/\s+/)[0] ?? "";
    const minimum = deps.minimum ?? minimumVariantVersion;
    if (!isOlderVersion(found, minimum)) {
      return;
    }
    const bleed = await bleedIsActive(deps, binary);
    const message =
      `The variant cli is ${found}, older than ${minimum}, which this extension needs to reach the editor. ` +
      "Please update it." +
      (bleed ? " A bleed build is the active one, so updating with Mise does not replace it." : "");
    deps.log?.info("variant cli is older than the extension needs: showing the mise upgrade button", {
      found,
      minimum,
      bleed,
    });
    if ((await deps.showWarning(message, UPGRADE)) === UPGRADE) {
      await upgrade(binary);
    }
  };
};
