import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Test-only helpers: a temp Claude Code config home and the captured fixtures. */
export const fixtureDir = join(import.meta.dir, "../test/claude-code");

export const readFixture = (name: string): string => readFileSync(join(fixtureDir, name), "utf8");

export const makeConfigHome = (): { home: string; cleanup: () => void } => {
  const home = mkdtempSync(join(tmpdir(), "claude-home-"));
  return { home, cleanup: () => rmSync(home, { recursive: true, force: true }) };
};

export const writeRegistry = (home: string, fileName: string, content: unknown): void => {
  mkdirSync(join(home, "sessions"), { recursive: true });
  writeFileSync(join(home, "sessions", fileName), typeof content === "string" ? content : JSON.stringify(content));
};

/** The folder name Claude Code gives a cwd: every character that is not a letter or digit becomes `-`. */
export const projectFolder = (cwd: string): string => cwd.replace(/[^A-Za-z0-9]/g, "-");

export const writeTranscript = (
  home: string,
  cwd: string,
  sessionId: string,
  lines: string | readonly unknown[],
): string => {
  const dir = join(home, "projects", projectFolder(cwd));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${sessionId}.jsonl`);
  const text =
    typeof lines === "string"
      ? lines
      : `${lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n")}\n`;
  writeFileSync(file, text);
  return file;
};
