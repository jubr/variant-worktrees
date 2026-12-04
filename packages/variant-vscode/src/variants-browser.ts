import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { VariantRecord } from "variant-api";
import { resolveMainVscodeDir } from "variant-config";
import * as vscode from "vscode";
import { uiServerOf } from "./variants-tree.ts";

/** The name of the file, next to the project's editor socket, that holds the token of the running server. */
const TOKEN_FILE = "variant-ui.token";

/** The token of the running UI server of the project, or `undefined` when there is none. */
export const readServerToken = (root: string): string | undefined => {
  try {
    return readFileSync(join(resolveMainVscodeDir(root), TOKEN_FILE), "utf8").trim() || undefined;
  } catch {
    return undefined;
  }
};

/** A UI server this extension can open: its page and the token that page expects. */
export interface StartedUi {
  url: string;
  token: string;
}

export interface BrowserDeps {
  records: () => readonly VariantRecord[];
  readToken: () => string | undefined;
  /** Starts the UI server in this process when none is running. Does not run the `variant` command. */
  startServer: () => Promise<StartedUi>;
}

/**
 * Opens the web page of the UI server in the external browser. When none is running, starts one through `startServer`
 * and opens that.
 *
 * Specification: openspec/changes/vscode-tree-settings/specs/variant-vscode/variants-panel/spec.md
 */
export const openInBrowser = async (deps: BrowserDeps): Promise<void> => {
  const current = uiServerOf(deps.records());
  const token = deps.readToken();
  const server =
    current?.url !== undefined && token !== undefined ? { url: current.url, token } : await deps.startServer();
  await vscode.env.openExternal(vscode.Uri.parse(`${server.url}/?token=${server.token}`));
};
