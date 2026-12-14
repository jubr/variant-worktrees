/**
 * Reads a Claude Code session transcript, `projects/<project>/<sessionId>.jsonl`: where it is, the user prompts and
 * the title. Reads stream in chunks and stop early; a line over 8 MiB is skipped, never held in memory.
 * Specification: openspec/specs/chat-renamer-api/claude-code-sessions/spec.md
 */
import { open, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import { claudeProjectsDir } from "./config-home";

export type ClaudePrompt = { text: string; submittedAtMs?: number; cwd?: string };

/** What a transcript holds so far, advanced by reading only the lines appended since `offset`. */
export type TranscriptDigest = {
  /** Byte offset after the last complete line read. */
  offset: number;
  firstPrompt?: ClaudePrompt;
  /** Number of user prompts read. */
  prompts: number;
  customTitle?: string;
  aiTitle?: string;
};

const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const CHUNK_BYTES = 64 * 1024;
const MAX_LINE_BYTES = 8 * 1024 * 1024;
const NEWLINE = 0x0a;

/** The folder Claude Code uses for a cwd: every character that is not a letter or digit becomes `-`. */
export const claudeProjectFolder = (cwd: string): string => cwd.replace(/[^A-Za-z0-9]/g, "-");

/** The transcript of a session: the file in the project folder of its cwd, else the first folder that has it. */
export const locateClaudeTranscript = async ({
  configHome,
  sessionId,
  cwd,
}: {
  configHome: string;
  sessionId: string;
  cwd?: string;
}): Promise<string | undefined> => {
  if (!SAFE_ID.test(sessionId)) {
    return undefined;
  }
  const projects = claudeProjectsDir(configHome);
  const name = `${sessionId}.jsonl`;
  const exists = async (file: string): Promise<boolean> => {
    try {
      return (await stat(file)).isFile();
    } catch {
      return false;
    }
  };
  if (cwd !== undefined) {
    const direct = join(projects, claudeProjectFolder(cwd), name);
    if (await exists(direct)) {
      return direct;
    }
  }
  let folders: string[];
  try {
    folders = (await readdir(projects)).sort();
  } catch {
    return undefined;
  }
  for (const folder of folders) {
    const candidate = join(projects, folder, name);
    if (await exists(candidate)) {
      return candidate;
    }
  }
  return undefined;
};

export type ClaudeTranscriptFile = { sessionId: string; file: string; mtimeMs: number };

/**
 * The transcripts in the project folders of the given folders and of the folders below them. The folder name only
 * encodes the cwd, and `a/b-c` encodes like `a/b/c`, so a caller that needs the exact cwd reads it from the prompt.
 */
export const listClaudeTranscripts = async ({
  configHome,
  workspaceFolders,
}: {
  configHome: string;
  workspaceFolders: readonly string[];
}): Promise<ClaudeTranscriptFile[]> => {
  const projects = claudeProjectsDir(configHome);
  const wanted = workspaceFolders.map((folder) => claudeProjectFolder(folder.replace(/[\\/]+$/, "")));
  let folders: string[];
  try {
    folders = (await readdir(projects)).sort();
  } catch {
    return [];
  }
  const listed: ClaudeTranscriptFile[] = [];
  for (const folder of folders) {
    if (!wanted.some((name) => name !== "" && (folder === name || folder.startsWith(`${name}-`)))) {
      continue;
    }
    let names: string[];
    try {
      names = await readdir(join(projects, folder));
    } catch {
      continue;
    }
    for (const name of names.sort()) {
      const sessionId = name.endsWith(".jsonl") ? name.slice(0, -".jsonl".length) : "";
      if (!SAFE_ID.test(sessionId)) {
        continue;
      }
      try {
        const file = join(projects, folder, name);
        const info = await stat(file);
        if (info.isFile()) {
          listed.push({ sessionId, file, mtimeMs: info.mtimeMs });
        }
      } catch {}
    }
  }
  return listed;
};

const stripBlocks = (text: string): string =>
  text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").replace(/<(ide_[a-z_]+)>[\s\S]*?<\/\1>/g, "");

const tag = (text: string, name: string): string | undefined =>
  new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(text)?.[1]?.trim();

const contentText = (content: unknown): string => {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return (content as unknown[])
    .map((block) =>
      typeof block === "object" && block !== null && (block as { type?: unknown }).type === "text"
        ? String((block as { text?: unknown }).text ?? "")
        : "",
    )
    .filter((part) => part !== "")
    .join("\n");
};

/** The prompt of a transcript line, or undefined when the line is not a user prompt. */
const promptOf = (line: Record<string, unknown>): ClaudePrompt | undefined => {
  if (line.type !== "user" || line.isMeta === true || line.isSidechain === true) {
    return undefined;
  }
  const message = line.message;
  const raw = stripBlocks(
    contentText(typeof message === "object" && message !== null ? (message as { content?: unknown }).content : ""),
  );
  const name = tag(raw, "command-name");
  let text: string;
  if (name) {
    const args = tag(raw, "command-args");
    const command = name.startsWith("/") ? name : `/${name}`;
    text = args ? `${command} ${args}` : command;
  } else {
    text = raw.trim();
    if (text.startsWith("<local-command-") || text.startsWith("[Request interrupted")) {
      return undefined;
    }
  }
  if (text === "") {
    return undefined;
  }
  const submittedAtMs = typeof line.timestamp === "string" ? Date.parse(line.timestamp) : Number.NaN;
  return {
    text,
    ...(Number.isFinite(submittedAtMs) ? { submittedAtMs } : {}),
    ...(typeof line.cwd === "string" && line.cwd !== "" ? { cwd: line.cwd } : {}),
  };
};

const WANTED = ['"type":"user"', '"type":"ai-title"', '"type":"custom-title"'].map((needle) => Buffer.from(needle));

/**
 * Streams the complete lines of a file from `fromOffset`, parses those worth parsing and hands them to `onLine`,
 * which stops the scan by returning true. Resolves the offset after the last line handled, the bytes read, and false
 * when the file cannot be read.
 */
const scan = async (
  file: string,
  fromOffset: number,
  onLine: (line: Record<string, unknown>) => boolean | undefined,
): Promise<{ offset: number; bytesRead: number } | undefined> => {
  let handle: Awaited<ReturnType<typeof open>>;
  try {
    handle = await open(file, "r");
  } catch {
    return undefined;
  }
  try {
    const size = (await handle.stat()).size;
    let position = Math.min(fromOffset, size);
    let offset = position;
    let bytesRead = 0;
    let pending: Buffer[] = [];
    let pendingBytes = 0;
    let discarding = false;
    const chunk = Buffer.allocUnsafe(CHUNK_BYTES);
    const handleLine = (bytes: Buffer): boolean => {
      if (!WANTED.some((needle) => bytes.includes(needle))) {
        return false;
      }
      try {
        const parsed: unknown = JSON.parse(bytes.toString("utf8"));
        return typeof parsed === "object" && parsed !== null
          ? onLine(parsed as Record<string, unknown>) === true
          : false;
      } catch {
        return false;
      }
    };
    while (position < size) {
      const { bytesRead: read } = await handle.read(chunk, 0, CHUNK_BYTES, position);
      if (read === 0) {
        break;
      }
      bytesRead += read;
      let start = 0;
      while (start < read) {
        const newline = chunk.subarray(0, read).indexOf(NEWLINE, start);
        const end = newline === -1 ? read : newline;
        if (!discarding) {
          pending.push(Buffer.from(chunk.subarray(start, end)));
          pendingBytes += end - start;
          if (pendingBytes > MAX_LINE_BYTES) {
            discarding = true;
            pending = [];
            pendingBytes = 0;
          }
        }
        if (newline === -1) {
          break;
        }
        const lineEnd = position + newline + 1;
        const stop = discarding ? false : handleLine(Buffer.concat(pending));
        pending = [];
        pendingBytes = 0;
        discarding = false;
        offset = lineEnd;
        if (stop) {
          return { offset, bytesRead };
        }
        start = newline + 1;
      }
      position += read;
    }
    return { offset, bytesRead };
  } catch {
    return undefined;
  } finally {
    await handle.close().catch(() => undefined);
  }
};

const titleOf = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;

/** The title of a session: the last custom title, else the last ai title. */
export const claudeTitle = (digest: Pick<TranscriptDigest, "customTitle" | "aiTitle">): string | undefined =>
  digest.customTitle ?? digest.aiTitle;

/**
 * Advances a digest over the lines appended since `previous.offset`, or reads from the start without one or when the
 * file got shorter. Undefined when the file cannot be read.
 */
export const readTranscriptDigest = async (
  file: string,
  previous?: TranscriptDigest,
): Promise<TranscriptDigest | undefined> => {
  let base = previous;
  try {
    if (base && (await stat(file)).size < base.offset) {
      base = undefined;
    }
  } catch {
    return undefined;
  }
  const digest: TranscriptDigest = { ...(base ?? { offset: 0, prompts: 0 }) };
  const result = await scan(file, digest.offset, (line) => {
    if (line.type === "custom-title") {
      digest.customTitle = titleOf(line.customTitle) ?? digest.customTitle;
    } else if (line.type === "ai-title") {
      digest.aiTitle = titleOf(line.aiTitle) ?? digest.aiTitle;
    } else {
      const prompt = promptOf(line);
      if (prompt) {
        digest.prompts += 1;
        digest.firstPrompt ??= prompt;
      }
    }
    return false;
  });
  if (!result) {
    return undefined;
  }
  digest.offset = result.offset;
  return digest;
};

/** The first user prompt of a transcript; stops reading at it. */
export const readFirstClaudePrompt = async (file: string): Promise<ClaudePrompt | undefined> => {
  let found: ClaudePrompt | undefined;
  await scan(file, 0, (line) => {
    found = promptOf(line);
    return found !== undefined;
  });
  return found;
};

/** Every user prompt of a transcript, in order; an unreadable file gives none. */
export const readClaudePrompts = async (file: string): Promise<string[]> => {
  const prompts: string[] = [];
  await scan(file, 0, (line) => {
    const prompt = promptOf(line);
    if (prompt) {
      prompts.push(prompt.text);
    }
    return false;
  });
  return prompts;
};

/** The title of a transcript, or undefined when it has none or cannot be read. */
export const readClaudeTitle = async (file: string): Promise<string | undefined> => {
  const digest = await readTranscriptDigest(file);
  return digest ? claudeTitle(digest) : undefined;
};
