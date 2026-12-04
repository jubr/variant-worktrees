import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type ActionRequest, attachWebviewHost, type WebviewHost } from "variant-ui/protocol";
import { variantSort } from "variant-ui/state";
import * as vscode from "vscode";
import { type ActivityLog, type VariantActions, withUiOrigin } from "./variants-actions.ts";
import { type LoadClient, messageOf, recordSource } from "./variants-client.ts";
import type { VariantsStore } from "./variants-store.ts";
import type { WatchLogChannels } from "./watch-log-channel.ts";

export const PANEL_TYPE = "variant.panel";

/** Where the build of the variants app sits in the extension, next to the bundle. */
const WEBVIEW_DIRECTORY = ["dist", "webview"];

/**
 * The page of the webview: the built `index.html` of the app, with its files rewritten to the extension's own and a
 * content security policy that runs only the script that carries `nonce`.
 *
 * AIDEV-NOTE: `font-src data:` is there because the codicon font is inlined into the stylesheet. Nothing may connect
 * out of the page: the app talks to the extension through `postMessage` only. `frame-src` loads a watch URL in the
 * content pane; `connect-src 'none'` keeps that from becoming a connection permission.
 */
export const buildPanelHtml = (options: {
  indexHtml: string;
  nonce: string;
  cspSource: string;
  toUri: (file: string) => string;
}): string => {
  const policy = [
    "default-src 'none'",
    `script-src 'nonce-${options.nonce}'`,
    `style-src ${options.cspSource}`,
    `font-src data: ${options.cspSource}`,
    `img-src data: ${options.cspSource}`,
    "frame-src http: https:",
    "connect-src 'none'",
  ].join("; ");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
  return options.indexHtml
    .replace(
      /(\s(?:src|href)=")\.\/([^"]+)"/g,
      (_match, attribute: string, file: string) => `${attribute}${options.toUri(file)}"`,
    )
    .replace(/<script\b/g, `<script nonce="${options.nonce}"`)
    .replace(/<head>/, `<head>\n    ${meta}`);
};

export interface PanelDeps {
  extensionUri: vscode.Uri;
  loadClient: LoadClient;
  actions: VariantActions;
  /** Marks a slug as busy in the Variants view while a panel action on it runs. */
  store: VariantsStore;
  /** Receives one entry per panel action. */
  log?: ActivityLog;
  /** The same watch-log tail that feeds `Variant Worktrees - {slug}`. */
  watchLogs?: WatchLogChannels;
  nonce?: () => string;
  readIndex?: (directory: string) => string;
}

export interface PanelManager {
  /** Opens the panel, or reveals it when it is open. */
  open(): Promise<void>;
  dispose(): void;
}

/**
 * The editor panel with the variants app. It runs the same actions as the Variants view and answers the page's
 * requests over the message transport of `variant-ui`.
 *
 * Specification: openspec/changes/vscode-view/specs/variant-vscode/variants-panel/spec.md
 */
export const createPanelManager = (deps: PanelDeps): PanelManager => {
  let current: vscode.WebviewPanel | undefined;
  const source = recordSource(deps.loadClient);

  const perform = (request: ActionRequest): Promise<void> => {
    const { actions, store } = deps;
    const { slug } = request;
    switch (request.action) {
      case "watch":
        return store.run(slug, () => actions.watch(slug));
      case "down":
        return store.run(slug, () => actions.down(slug));
      case "implode":
        if (request.confirm !== true) {
          return Promise.reject(new Error("implode needs a confirmation"));
        }
        return store.run(slug, () => actions.implode(slug));
      case "showOutput":
        return actions.showOutput(slug);
    }
  };

  const run = async (request: ActionRequest): Promise<void> => {
    const fields = { slug: request.slug };
    deps.log?.info(withUiOrigin(request.action), fields);
    try {
      await perform(request);
      deps.log?.info(withUiOrigin(`${request.action} finished`), fields);
    } catch (error) {
      deps.log?.error(withUiOrigin(`${request.action} failed`), error, fields);
      throw error;
    }
  };

  const open = async (): Promise<void> => {
    if (current !== undefined) {
      current.reveal();
      return;
    }
    const directory = vscode.Uri.joinPath(deps.extensionUri, ...WEBVIEW_DIRECTORY);
    let indexHtml: string;
    try {
      indexHtml = (deps.readIndex ?? ((dir) => readFileSync(join(dir, "index.html"), "utf8")))(directory.fsPath);
    } catch (error) {
      void vscode.window.showErrorMessage(`The variants app is not part of this installation: ${messageOf(error)}`);
      return;
    }
    const panel = vscode.window.createWebviewPanel(PANEL_TYPE, "Variant Worktrees", vscode.ViewColumn.Active, {
      enableScripts: true,
      localResourceRoots: [directory],
    });
    current = panel;
    panel.webview.html = buildPanelHtml({
      indexHtml,
      nonce: (deps.nonce ?? (() => randomBytes(16).toString("base64url")))(),
      cspSource: panel.webview.cspSource,
      toUri: (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(directory, file)).toString(),
    });
    let stopFollow: (() => void) | undefined;
    let host: WebviewHost | undefined;
    host = attachWebviewHost(
      {
        post: (message) => void panel.webview.postMessage(message),
        listen: (handler) => {
          const subscription = panel.webview.onDidReceiveMessage(handler);
          return () => subscription.dispose();
        },
      },
      source,
      run,
      {
        sort: () => variantSort(vscode.workspace.getConfiguration("variant").get("sort")),
        onSortChange: (listener) => {
          const subscription = vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration("variant.sort")) {
              listener();
            }
          });
          return () => subscription.dispose();
        },
        onFollow: (slug) => {
          stopFollow?.();
          stopFollow = undefined;
          if (slug === undefined || deps.watchLogs === undefined) {
            return;
          }
          const target = host;
          if (target === undefined) {
            return;
          }
          stopFollow = deps.watchLogs.subscribe(slug, (text) => target.sendLog(text));
        },
      },
    );
    panel.onDidDispose(() => {
      stopFollow?.();
      stopFollow = undefined;
      host?.dispose();
      host = undefined;
      current = undefined;
    });
  };

  return {
    open,
    dispose: () => current?.dispose(),
  };
};
