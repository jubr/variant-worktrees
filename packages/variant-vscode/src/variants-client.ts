import { statSync } from "node:fs";
import type { VariantClient, VariantRecord } from "variant-api";
import { findConfigFile } from "variant-config";

/** What the view, the panel and the onboarding dialog need of the library: the state subscription, the three actions and `init`. */
export type ViewClient = Pick<VariantClient, "subscribe" | "watch" | "down" | "implode" | "init" | "create">;

/** Loads the library. `cwd` is the directory an action runs in; omitted, it is the workspace folder the view lists. */
export type LoadClient = (cwd?: string) => Promise<ViewClient>;

/** The message of anything thrown, for a notification or a row. */
export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** What identifies the configuration file of `cwd` as it is now: its path, modification time and size, or `none`. */
const configSignature = (cwd: string): string => {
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
 * The library for the project at `cwd`, loaded on first use.
 *
 * AIDEV-NOTE: variant-api is imported lazily. Where its sqlite module is missing (an editor host older than the one
 * `engines.vscode` asks for, or a remote host), the import fails here and the view shows why, instead of the whole
 * extension failing to activate. A failed load is not remembered, so the next use tries again.
 *
 * AIDEV-NOTE: a client reads `variants.yaml` once, when it is made. The key therefore carries the file's signature, so an
 * edit (by `init`, the migration or by hand) makes the next call load a client that reads the file again. A client made
 * for an older signature stays alive for whoever holds it, such as a subscription, and leaves the map.
 */
export const loadVariantClient = (
  fallback: string,
  miseBinPath: () => string | undefined = () => undefined,
): ((cwd?: string) => Promise<VariantClient>) => {
  const clients = new Map<string, Promise<VariantClient>>();
  return (cwd = fallback) => {
    // The setting `variant.mise.binPath` applies to the next call: a client made with another value is made anew.
    const configured = miseBinPath();
    const prefix = `${cwd}\0${configured ?? ""}\0`;
    const key = `${prefix}${configSignature(cwd)}`;
    for (const stale of [...clients.keys()]) {
      if (stale.startsWith(prefix) && stale !== key) {
        clients.delete(stale);
      }
    }
    const cached = clients.get(key);
    if (cached) {
      return cached;
    }
    const loading = import("variant-api")
      .then(({ createVariantClient }) =>
        createVariantClient({ cwd, ...(configured ? { miseBinPath: configured } : {}) }),
      )
      .catch((error: unknown) => {
        clients.delete(key);
        throw new Error(`The variant library could not be loaded: ${messageOf(error)}`);
      });
    clients.set(key, loading);
    return loading;
  };
};

/** The records of the library as a source for a webview: the client loads on subscribe, and a failure is delivered. */
export const recordSource = (loadClient: LoadClient) => ({
  subscribe: (listener: (update: { records: VariantRecord[]; error?: string }) => void): (() => void) => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    loadClient().then(
      (client) => {
        if (!cancelled) {
          stop = client.subscribe(listener);
        }
      },
      (error: unknown) => {
        if (!cancelled) {
          listener({ records: [], error: messageOf(error) });
        }
      },
    );
    return () => {
      cancelled = true;
      stop?.();
    };
  },
});
