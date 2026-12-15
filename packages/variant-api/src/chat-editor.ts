import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import type { ResolvedRuntime } from "variant-config";
import type { ChatEditor } from "./types.js";

/** The Claude Code config home: `CLAUDE_CONFIG_DIR` of the environment, else `.claude` in the home folder. */
const claudeConfigHome = (): string => {
  const value = process.env.CLAUDE_CONFIG_DIR?.trim();
  if (value === undefined || value === "") {
    return join(homedir(), ".claude");
  }
  return isAbsolute(value) ? value : resolve(homedir(), value);
};

/** Whether `projects/<project>/<id>.jsonl` exists below the config home. An id with a path separator never does. */
const hasTranscript = (configHome: string, id: string): boolean => {
  if (id === "" || id === "." || id === ".." || /[\\/\0]/.test(id)) {
    return false;
  }
  const projects = join(configHome, "projects");
  try {
    return readdirSync(projects).some((project) => existsSync(join(projects, project, `${id}.jsonl`)));
  } catch {
    return false;
  }
};

/**
 * The editor a chat belongs to. Ids of the two editors never collide, so the id is enough: the list that holds it,
 * else a Claude Code transcript with that id, else Cursor. Without an id the list that has chats decides, Cursor first.
 * Specification: openspec/specs/variant-api/chat-phase/spec.md
 */
export const detectChatEditor = (
  chatId: string | undefined,
  chats: ResolvedRuntime["chats"],
  configHome?: string,
): { editor: ChatEditor; reason: string } => {
  if (chatId === undefined) {
    if ((chats?.cursor?.length ?? 0) === 0 && (chats?.claudeCode?.length ?? 0) > 0) {
      return { editor: "claudeCode", reason: "the only list with chats" };
    }
    return { editor: "cursor", reason: "the default" };
  }
  if (chats?.claudeCode?.some((chat) => chat.id === chatId)) {
    return { editor: "claudeCode", reason: "the list of Claude Code sessions" };
  }
  if (chats?.cursor?.some((chat) => chat.id === chatId)) {
    return { editor: "cursor", reason: "the list of Cursor chats" };
  }
  if (hasTranscript(configHome ?? claudeConfigHome(), chatId)) {
    return { editor: "claudeCode", reason: "a Claude Code transcript" };
  }
  return { editor: "cursor", reason: "the default" };
};
