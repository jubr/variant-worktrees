/**
 * The live session registry of Claude Code: `sessions/<pid>.json`, one record per running process.
 * Specification: openspec/specs/chat-renamer-api/claude-code-sessions/spec.md
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { claudeSessionsDir } from "./config-home";

export type ClaudeSessionStatus = "busy" | "shell" | "idle" | "waiting";

export type ClaudeSession = {
  pid: number;
  sessionId: string;
  cwd?: string;
  /** For example `claude-vscode` or `cli`. */
  entrypoint?: string;
  kind?: string;
  name?: string;
  status?: ClaudeSessionStatus;
  startedAt?: number;
  updatedAt?: number;
};

const MAX_RECORD_BYTES = 256 * 1024;
const STATUSES: readonly string[] = ["busy", "shell", "idle", "waiting"];
const RECORD_NAME = /^(?:0|[1-9][0-9]*)\.json$/;

/** True when a process with that pid exists; a process of another user (EPERM) counts as running. */
export const isProcessRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const parseRecord = (pid: number, raw: string): ClaudeSession | undefined => {
  let record: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return undefined;
    }
    record = parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
  const sessionId = text(record.sessionId);
  if (!sessionId) {
    return undefined;
  }
  const status = text(record.status);
  const session: ClaudeSession = { pid, sessionId };
  const optional = {
    cwd: text(record.cwd),
    entrypoint: text(record.entrypoint),
    kind: text(record.kind),
    name: text(record.name),
    status: status !== undefined && STATUSES.includes(status) ? (status as ClaudeSessionStatus) : undefined,
    startedAt: num(record.startedAt),
    updatedAt: num(record.updatedAt),
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined) {
      Object.assign(session, { [key]: value });
    }
  }
  return session;
};

/**
 * Lists the running sessions of a config home. Unreadable, malformed, oversize or id-less records, dead pids and a
 * missing folder are skipped without an error.
 */
export const readClaudeSessions = async ({
  configHome,
  isRunning = isProcessRunning,
}: {
  configHome: string;
  isRunning?: (pid: number) => boolean;
}): Promise<ClaudeSession[]> => {
  const dir = claudeSessionsDir(configHome);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const sessions: ClaudeSession[] = [];
  for (const name of names.filter((candidate) => RECORD_NAME.test(candidate)).sort()) {
    const pid = Number.parseInt(name, 10);
    if (!Number.isSafeInteger(pid) || pid <= 0 || !isRunning(pid)) {
      continue;
    }
    try {
      const file = join(dir, name);
      if ((await stat(file)).size > MAX_RECORD_BYTES) {
        continue;
      }
      const session = parseRecord(pid, await readFile(file, "utf8"));
      if (session) {
        sessions.push(session);
      }
    } catch {}
  }
  return sessions;
};
