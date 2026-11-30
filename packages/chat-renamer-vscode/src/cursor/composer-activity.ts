import { existsSync } from "node:fs";
import { composerActiveIds, composerDataActivitySql, runSqlite3 } from "chat-renamer-api";

/**
 * Point-reads composer status for the ids this host has open.
 * Returns the ids that count as in a turn. A missing database, a failed read, or an empty id list is idle (empty).
 *
 * Specification: openspec/specs/chat-renamer/awake/spec.md
 */
export const readActiveComposerIds = async (
  dbPath: string,
  openIds: readonly string[] = [],
  now: number = Date.now(),
): Promise<string[]> => {
  if (!existsSync(dbPath)) {
    return [];
  }
  const pointSql = composerDataActivitySql(openIds);
  if (pointSql === undefined) {
    return [];
  }
  try {
    return composerActiveIds(await runSqlite3(dbPath, pointSql), now);
  } catch {
    return [];
  }
};
