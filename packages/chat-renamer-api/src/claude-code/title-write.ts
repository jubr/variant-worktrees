/**
 * Renames a Claude Code session the way the Claude Code extension does: one `custom-title` line appended to the
 * transcript. The session list and a reopened tab prefer it over the `ai-title` the CLI writes.
 * Specification: openspec/specs/chat-renamer-api/claude-code-sessions/spec.md
 */
import { open } from "node:fs/promises";

import { locateClaudeTranscript } from "./transcript";

/**
 * Appends the title with one `O_APPEND` write. Never creates a transcript and never edits a line: `skipped` when the
 * session has none. Throws for an empty title, a title with a line break, or a file that cannot be appended to.
 */
export const writeClaudeTitle = async ({
  configHome,
  sessionId,
  cwd,
  title,
}: {
  configHome: string;
  sessionId: string;
  cwd?: string;
  title: string;
}): Promise<"written" | "skipped"> => {
  const trimmed = title.trim();
  if (trimmed === "") {
    throw new Error("Claude Code title is empty");
  }
  if (/[\r\n]/.test(trimmed)) {
    throw new Error("Claude Code title holds a line break");
  }
  const file = await locateClaudeTranscript({ configHome, sessionId, cwd });
  if (!file) {
    return "skipped";
  }
  const entry = `${JSON.stringify({ type: "custom-title", sessionId, customTitle: trimmed })}\n`;
  const handle = await open(file, "a+");
  try {
    const { size } = await handle.stat();
    let lead = "";
    if (size > 0) {
      const last = Buffer.alloc(1);
      await handle.read(last, 0, 1, size - 1);
      lead = last[0] === 0x0a ? "" : "\n";
    }
    await handle.appendFile(lead + entry);
  } finally {
    await handle.close();
  }
  return "written";
};
