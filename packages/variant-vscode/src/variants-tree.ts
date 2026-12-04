import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { VariantRecord } from "variant-api";
import {
  formatUptime,
  shownUrl,
  sortVariants,
  stateOf,
  UI_WATCH_KEY,
  type VariantSort,
} from "variant-ui/state";
import * as vscode from "vscode";
import { directoryHasWatches } from "./configured-watches.ts";
import { type TreeIconTheme, treeIconSvg } from "./tree-icon.ts";
import type { VariantsStore } from "./variants-store.ts";

/** Where a row icon is read and written. The view supplies the extension paths and the theme. */
export type TreeIconSources = {
  storagePath: string;
  markPath: string;
  theme?: () => TreeIconTheme;
};

/** Scheme of the URI a running row exposes so the workbench can badge it. */
export const VARIANT_ROW_SCHEME = "variant-row";

/** Green circle drawn after the slug. The decoration sets no color, so the slug stays the text color. */
export const RUN_DOT = "🟢";

export const variantRowUri = (slug: string): vscode.Uri =>
  vscode.Uri.from({ scheme: VARIANT_ROW_SCHEME, path: `/${slug}` });

export type VariantNode =
  | { kind: "variant"; record: VariantRecord }
  | { kind: "ui"; url?: string; pid?: number }
  | { kind: "error"; message: string }
  | { kind: "unreachable"; message: string };

/** The label of the UI server item, and the slug under which the app stops it. */
export const UI_SERVER_LABEL = "UI server";

const SUPERSCRIPT_D = "\u1d48";
const SUPERSCRIPT_2 = "\u00b2";

/** A space and a superscript d. A superscript 2 when `d` cannot be shown. */
export const dbOnlySuffix = (hasGlyph: (char: string) => boolean = () => true): string =>
  ` ${hasGlyph(SUPERSCRIPT_D) ? SUPERSCRIPT_D : SUPERSCRIPT_2}`;

/** The live UI server entry that `main` records, if there is one. */
export const uiServerOf = (records: readonly VariantRecord[]): { url?: string; pid?: number } | undefined => {
  const watch = records.find((entry) => entry.slug === "main")?.watches?.[UI_WATCH_KEY];
  if (watch === undefined || watch.alive === false) {
    return undefined;
  }
  return {
    ...(watch.url === undefined ? {} : { url: watch.url }),
    ...(watch.pid === undefined ? {} : { pid: watch.pid }),
  };
};

const cachedIcon = (icons: TreeIconSources, svg: string): vscode.Uri => {
  const directory = join(icons.storagePath, "tree-icons");
  const path = join(directory, `${createHash("sha256").update(svg).digest("hex").slice(0, 20)}.svg`);
  if (!existsSync(path)) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path, svg);
  }
  return vscode.Uri.file(path);
};

const variantItem = (
  record: VariantRecord,
  busy: boolean,
  confirming: boolean,
  icons?: TreeIconSources,
  hasWatch = false,
): vscode.TreeItem => {
  const { state, stale } = stateOf(record);
  const url = shownUrl(record);
  // AIDEV-NOTE: the label is the slug; the phase emoji is the icon. ids, sorting and main-first use the slug.
  const label = record.dbOnly ? `${record.slug}${dbOnlySuffix()}` : record.slug;
  const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
  item.id = `variant:${record.slug}`;
  if (record.uptimeSeconds !== undefined) {
    item.description = formatUptime(record.uptimeSeconds);
  }
  item.tooltip = [
    record.slug,
    `State: ${state}${stale ? " (stale record: its processes are gone)" : ""}`,
    ...(record.phase ? [`Phase: ${record.phase}`] : []),
    `Mode: ${record.mode ?? "none"}`,
    `URL: ${url ?? "none"}`,
    `Worktree: ${record.worktree ?? "none"}`,
    ...(record.dbOnly ? ["Database only: the worktree is gone"] : []),
    `Implode would ${record.implodeClean === false ? "fail" : "succeed"}`,
  ].join("\n");
  if (busy) {
    item.iconPath = new vscode.ThemeIcon("loading~spin");
    item.contextValue = "variant pending";
    return item;
  }
  const theme = icons?.theme?.() ?? "dark";
  if (confirming) {
    item.iconPath = new vscode.ThemeIcon("loading~spin");
  } else if (icons && !record.phaseEmoji) {
    item.iconPath = cachedIcon(icons, treeIconSvg({ mark: readFileSync(icons.markPath, "utf8"), theme }));
  } else if (icons && record.phaseEmoji) {
    item.iconPath = cachedIcon(icons, treeIconSvg({ emoji: record.phaseEmoji, theme }));
  }
  if (!confirming && (state === "watching" || state === "up")) {
    item.resourceUri = variantRowUri(record.slug);
  }
  item.contextValue = [
    "variant",
    state,
    record.slug === "main" ? "main" : "removable",
    record.implodeClean === false ? "dirty" : "clean",
    ...(hasWatch ? ["has-watch"] : []),
    ...(record.log === undefined ? [] : ["has-log"]),
    ...(url === undefined ? [] : ["has-url"]),
  ].join(" ");
  return item;
};

/** The Variants view: the UI server above the variants, then the variants in `variant.sort` order. */
export class VariantsTreeProvider implements vscode.TreeDataProvider<VariantNode> {
  private readonly changed = new vscode.EventEmitter<VariantNode | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly confirming = new Set<string>();
  private readonly nodes = new Map<string, { kind: "variant"; record: VariantRecord }>();
  /** Bumped so a selected row's `TreeItem.id` changes and the host drops that selection. */
  private readonly generation = new Map<string, number>();
  private readonly stopListening: () => void;
  private readonly decorations = new vscode.EventEmitter<vscode.Uri | vscode.Uri[] | undefined>();
  readonly onDidChangeFileDecorations = this.decorations.event;

  constructor(
    private readonly store: VariantsStore,
    private readonly sort: () => VariantSort = () => "name-asc",
    private readonly icons?: TreeIconSources,
    /** Directory play would use. Defaults to the row worktree. */
    private readonly directoryOf: (record: VariantRecord) => string | undefined = (record) => record.worktree,
  ) {
    this.stopListening = store.onDidChange(() => {
      this.changed.fire(undefined);
      this.decorations.fire(undefined);
    });
  }

  /** Asks the view to read the records again, for example after `variant.sort` changes. */
  refresh(): void {
    this.changed.fire(undefined);
  }

  /** The row stays on the loading icon until the watch this view started is confirmed up. */
  hold(slug: string): void {
    this.confirming.add(slug);
    this.changed.fire(undefined);
    this.decorations.fire(variantRowUri(slug));
  }

  /** The health check finished or no longer applies. The row uses its state icon again. */
  release(slug: string): void {
    if (this.confirming.delete(slug)) {
      this.changed.fire(undefined);
      this.decorations.fire(variantRowUri(slug));
    }
  }

  /**
   * Badge after the slug while the variant is running.
   * No color: the workbench paints a decoration color onto the label as well.
   */
  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    if (uri.scheme !== VARIANT_ROW_SCHEME) {
      return undefined;
    }
    const slug = decodeURIComponent(uri.path.replace(/^\//, ""));
    if (slug === "" || this.confirming.has(slug) || this.store.pending().has(slug)) {
      return undefined;
    }
    const record = this.store.records().find((entry) => entry.slug === slug);
    if (record === undefined) {
      return undefined;
    }
    const { state } = stateOf(record);
    if (state !== "watching" && state !== "up") {
      return undefined;
    }
    return new vscode.FileDecoration(RUN_DOT, state);
  }

  /** Whether play is still waiting on this slug's ready check. */
  holding(slug: string): boolean {
    return this.confirming.has(slug);
  }

  getChildren(): VariantNode[] {
    if (this.store.status() === "error") {
      return [{ kind: "error", message: this.store.error() ?? "The variants could not be read" }];
    }
    const records = this.store.records();
    const server = uiServerOf(records);
    const warning = this.store.warning();
    const variants = sortVariants(records, this.sort()).map((record) => this.variantNode(record));
    const slugs = new Set(variants.map((node) => node.record.slug));
    for (const slug of this.nodes.keys()) {
      if (!slugs.has(slug)) {
        this.nodes.delete(slug);
      }
    }
    return [
      ...(warning === undefined ? [] : [{ kind: "unreachable" as const, message: warning }]),
      ...(server ? [{ kind: "ui" as const, ...server }] : []),
      ...variants,
    ];
  }

  /** Every row is a root. The host rejects `TreeView.reveal` when this is missing. */
  getParent(): undefined {
    return undefined;
  }

  /**
   * The host will not select a different row while this slug's id still resolves.
   * Changing the id and refreshing drops that selection.
   */
  forget(slug: string): void {
    this.generation.set(slug, (this.generation.get(slug) ?? 0) + 1);
    this.changed.fire(undefined);
  }

  /** The same object while `record` is the same value, so a tree can reveal the row it already holds. */
  private variantNode(record: VariantRecord): { kind: "variant"; record: VariantRecord } {
    const current = this.nodes.get(record.slug);
    if (current?.record === record) {
      return current;
    }
    const node = { kind: "variant" as const, record };
    this.nodes.set(record.slug, node);
    return node;
  }

  getTreeItem(node: VariantNode): vscode.TreeItem {
    if (node.kind === "variant") {
      // AIDEV-NOTE: play follows loadConfig watches, not the runtime map, which is empty while the row is down.
      const directory = this.directoryOf(node.record);
      const item = variantItem(
        node.record,
        this.store.pending().has(node.record.slug),
        this.confirming.has(node.record.slug),
        this.icons,
        directory !== undefined && directoryHasWatches(directory),
      );
      const generation = this.generation.get(node.record.slug) ?? 0;
      if (generation > 0) {
        item.id = `variant:${node.record.slug}#${generation}`;
      }
      return item;
    }
    if (node.kind === "error") {
      const item = new vscode.TreeItem(node.message, vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon("error");
      item.tooltip = node.message;
      item.contextValue = "error";
      return item;
    }
    if (node.kind === "unreachable") {
      const item = new vscode.TreeItem("Database unreachable", vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon("warning");
      item.description = node.message;
      item.tooltip = node.message;
      item.contextValue = "database-unreachable";
      return item;
    }
    const item = new vscode.TreeItem(UI_SERVER_LABEL, vscode.TreeItemCollapsibleState.None);
    item.id = "ui-server";
    item.iconPath = new vscode.ThemeIcon("globe");
    if (node.url !== undefined) {
      item.description = node.url;
    }
    item.tooltip = `The variants web page is served at ${node.url ?? "an unknown address"}`;
    item.contextValue = "ui-server";
    return item;
  }

  dispose(): void {
    this.stopListening();
    this.decorations.dispose();
    this.changed.dispose();
  }
}
