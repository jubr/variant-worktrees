import { join } from "node:path";

/** The owner marker `variant ui --stop` reads so it does not signal this extension host. */
export const EXTENSION_OWNER = "extension";

/** A UI server started in this process. */
export interface HostedServer {
  port: number;
  token: string;
  url: string;
  close(): Promise<void>;
}

/** What the host needs of the runtime state. Tests pass fakes; the extension passes `variant-server`. */
export interface UiHostDeps {
  cwd: string;
  /** The pid recorded as the server. This process when omitted. */
  pid?: number;
  startServer: () => Promise<HostedServer>;
  writeToken: (cwd: string, token: string) => void;
  writeEntry: (cwd: string, entry: { port?: number; pid?: number; url?: string }) => void;
  writeOwner: (cwd: string, owner: string) => void;
  removeToken: (cwd: string) => void;
  removeEntry: (cwd: string, pid?: number) => void;
  removeOwner: (cwd: string) => void;
}

export interface UiHost {
  /** Starts the server in this process and records its token, entry and owner. */
  start(): Promise<{ url: string; token: string }>;
  /**
   * Closes the server when `pid` is the one this host recorded. Returns false when someone else owns it, so the
   * caller can signal that other process.
   */
  stopOwned(pid: number): Promise<boolean>;
}

/** Records a UI server on this process and closes it without signaling the process. */
export const createUiHost = (deps: UiHostDeps): UiHost => {
  let current: HostedServer | undefined;
  const pid = (): number => deps.pid ?? process.pid;
  return {
    start: async () => {
      const server = await deps.startServer();
      deps.writeToken(deps.cwd, server.token);
      deps.writeEntry(deps.cwd, { port: server.port, pid: pid(), url: server.url });
      deps.writeOwner(deps.cwd, EXTENSION_OWNER);
      current = server;
      return { url: server.url, token: server.token };
    },
    stopOwned: async (target) => {
      if (target !== pid() || current === undefined) {
        return false;
      }
      const server = current;
      current = undefined;
      await server.close();
      deps.removeEntry(deps.cwd, target);
      deps.removeToken(deps.cwd);
      deps.removeOwner(deps.cwd);
      return true;
    },
  };
};

/**
 * The host the extension uses. `staticDir` is the built variants app (the extension's `dist/webview`).
 * The server library loads on the first start, not when the view registers.
 */
export const extensionUiHost = (options: { cwd: string; staticDir: string }): UiHost => {
  let loaded: typeof import("variant-server") | undefined;
  const load = async (): Promise<typeof import("variant-server")> => (loaded ??= await import("variant-server"));
  const api = (): typeof import("variant-server") => {
    if (loaded === undefined) {
      throw new Error("UI server is not loaded");
    }
    return loaded;
  };
  return createUiHost({
    cwd: options.cwd,
    startServer: async () => {
      const { startUiServer, chooseUiPort } = await load();
      const { createVariantClient } = await import("variant-api");
      const client = createVariantClient({ cwd: options.cwd, worktree: false });
      const config = client.config();
      const port = await chooseUiPort(config);
      return startUiServer({
        client,
        port,
        abbr: config.variant.abbr,
        staticDir: options.staticDir,
      });
    },
    writeToken: (cwd, token) => api().writeToken(cwd, token),
    writeEntry: (cwd, entry) => api().writeEntry(cwd, entry),
    writeOwner: (cwd, owner) => api().writeOwner(cwd, owner),
    removeToken: (cwd) => api().removeToken(cwd),
    removeEntry: (cwd, pidToRemove) => api().removeEntry(cwd, pidToRemove),
    removeOwner: (cwd) => api().removeOwner(cwd),
  });
};

/** The built app the extension serves, next to its bundle. */
export const extensionStaticDir = (extensionPath: string): string => join(extensionPath, "dist", "webview");
