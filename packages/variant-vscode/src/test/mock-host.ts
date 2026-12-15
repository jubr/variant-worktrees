import * as vscode from "vscode";

/**
 * The `vscode` stand-in as the specs drive it. The real typings make `workspaceFolders`, `appName` and `all` read-only;
 * the mock (see `mock-vscode.ts`) is a plain object, so specs set them here.
 */
export const mockHost = vscode as unknown as {
  workspace: { workspaceFolders: unknown };
  env: { appName: string | undefined };
  extensions: { all: unknown };
  /** The shared configuration object that `getConfiguration` hands out, to spy on. */
  configuration: {
    get: (key: string, fallback?: unknown) => unknown;
    update: (key: string, value: unknown, target?: unknown) => unknown;
  };
  window: { changeActiveColorTheme: (kind: unknown) => void };
};
