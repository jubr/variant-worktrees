/**
 * The Claude Code panel tabs open in this window, read best effort from the workspace database.
 * The Claude Code extension keeps `panelTabSessions` in its workspace memento, which the editor stores in
 * `state.vscdb` under the key `Anthropic.claude-code`. The layout is private and flushed lazily: the tabs only help
 * to number a title, so any failure gives no tabs.
 * Specification: openspec/specs/chat-renamer/claude-code-renaming/spec.md
 */
import { runSqlite3, type SqliteRunner } from "chat-renamer-api";

export type PanelTab = { sessionId: string; title: string };

export const readPanelTabs = async ({
  dbPath,
  run = runSqlite3,
}: {
  dbPath: string;
  run?: SqliteRunner;
}): Promise<PanelTab[]> => {
  try {
    const output = (await run(dbPath, "select value as v from ItemTable where key = 'Anthropic.claude-code'")).trim();
    if (output === "") {
      return [];
    }
    const value = (JSON.parse(output) as Array<{ v?: unknown }>)[0]?.v;
    const memento = typeof value === "string" ? (JSON.parse(value) as { panelTabSessions?: unknown }) : undefined;
    const tabs = memento?.panelTabSessions;
    if (!Array.isArray(tabs)) {
      return [];
    }
    const found: PanelTab[] = [];
    for (const tab of tabs as unknown[]) {
      const { sessionId, title } = (tab ?? {}) as { sessionId?: unknown; title?: unknown };
      if (typeof sessionId === "string" && sessionId !== "" && typeof title === "string" && title.trim() !== "") {
        found.push({ sessionId, title: title.trim() });
      }
    }
    return found;
  } catch {
    return [];
  }
};
