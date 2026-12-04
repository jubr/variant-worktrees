import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { runSqlite3, type SqliteRunner } from "./chat-first-prompt";

/** What the user said in a chat, oldest first, and where it was read. */
export type ChatPrompts = { source: "store" | "transcripts" | "none"; prompts: string[] };

const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const USER_QUERY = /<user_query>([\s\S]*?)<\/user_query>/;

/** The words of a transcript message: the content of its `<user_query>` element when it has one, else all of it. */
export const userQueryOf = (text: string): string => (USER_QUERY.exec(text)?.[1] ?? text).trim();

const fromStore = async (dbPath: string, sessionId: string, run: SqliteRunner): Promise<string[]> => {
  // AIDEV-NOTE: the key range keeps SQLite on the unique key index (`;` follows `:`); bubble ids are not ordered, createdAt is.
  const output = await run(
    dbPath,
    `select json_extract(value, '$.text') as v from cursorDiskKV where key >= 'bubbleId:${sessionId}:' and key < 'bubbleId:${sessionId};' and json_extract(value, '$.type') = 1 order by json_extract(value, '$.createdAt')`,
  );
  if (output.trim().length === 0) {
    return [];
  }
  const found = JSON.parse(output) as Array<{ v?: unknown }>;
  return found.flatMap((row) => (typeof row.v === "string" && row.v.trim().length > 0 ? [row.v] : []));
};

const transcriptFile = (projectsDir: string, sessionId: string): string | undefined => {
  for (const project of readdirSync(projectsDir)) {
    const folder = join(projectsDir, project, "agent-transcripts");
    for (const candidate of [join(folder, sessionId, `${sessionId}.jsonl`), join(folder, `${sessionId}.jsonl`)]) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
};

const fromTranscripts = (projectsDir: string, sessionId: string): string[] => {
  const file = transcriptFile(projectsDir, sessionId);
  if (file === undefined) {
    return [];
  }
  const prompts: string[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    try {
      const entry = JSON.parse(line) as { role?: unknown; message?: { content?: unknown } };
      if (entry.role !== "user" || !Array.isArray(entry.message?.content)) {
        continue;
      }
      for (const part of entry.message.content as Array<{ type?: unknown; text?: unknown }>) {
        const text = part.type === "text" && typeof part.text === "string" ? userQueryOf(part.text) : "";
        if (text.length > 0) {
          prompts.push(text);
        }
      }
    } catch {
      // an unreadable line is skipped
    }
  }
  return prompts;
};

/**
 * Reads what the user said in a chat. First from Cursor's store (`bubbleId:<chat>:<bubble>` rows of `cursorDiskKV`,
 * read-only), which the extension API does not expose; when that holds nothing of the chat or cannot be queried, from
 * the agent transcripts below `projectsDir` (`~/.cursor/projects`). Resolves to no prompts, never throws.
 */
export const readUserPrompts = async ({
  dbPath,
  sessionId,
  run = runSqlite3,
  projectsDir = join(homedir(), ".cursor", "projects"),
}: {
  dbPath: string;
  sessionId: string;
  run?: SqliteRunner;
  projectsDir?: string;
}): Promise<ChatPrompts> => {
  if (!SAFE_ID.test(sessionId)) {
    return { source: "none", prompts: [] };
  }
  try {
    const prompts = await fromStore(dbPath, sessionId, run);
    if (prompts.length > 0) {
      return { source: "store", prompts };
    }
  } catch {
    // the transcripts answer instead
  }
  try {
    const prompts = fromTranscripts(projectsDir, sessionId);
    if (prompts.length > 0) {
      return { source: "transcripts", prompts };
    }
  } catch {
    // nothing readable
  }
  return { source: "none", prompts: [] };
};
