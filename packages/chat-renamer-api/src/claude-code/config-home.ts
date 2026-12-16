/**
 * Where the Claude Code extension and its CLI keep their state.
 * Specification: openspec/specs/chat-renamer-api/claude-code-sessions/spec.md
 */
import { isAbsolute, join, resolve } from "node:path";

const VARIABLE = "CLAUDE_CONFIG_DIR";

/** An entry of the `claudeCode.environmentVariables` editor setting. */
export type EnvironmentVariable = { name: string; value: string };

const nonBlank = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;

const fromSetting = (variables: unknown): string | undefined => {
  if (!Array.isArray(variables)) {
    return undefined;
  }
  for (const entry of variables as unknown[]) {
    if (typeof entry === "object" && entry !== null && (entry as { name?: unknown }).name === VARIABLE) {
      const value = nonBlank((entry as { value?: unknown }).value);
      if (value) {
        return value;
      }
    }
  }
  return undefined;
};

/**
 * The config home: `CLAUDE_CONFIG_DIR` of the extension setting, else of the environment, else `.claude` in the home
 * folder. A relative value is resolved against the home folder.
 */
export const resolveClaudeConfigHome = ({
  home,
  env,
  settingVariables,
}: {
  home: string;
  env: Record<string, string | undefined>;
  settingVariables?: readonly EnvironmentVariable[];
}): string => {
  const value = fromSetting(settingVariables) ?? nonBlank(env[VARIABLE]);
  if (!value) {
    return join(home, ".claude");
  }
  return isAbsolute(value) ? value : resolve(home, value);
};

/** The live session registry folder below a config home. */
export const claudeSessionsDir = (configHome: string): string => join(configHome, "sessions");

/** The transcripts folder below a config home. */
export const claudeProjectsDir = (configHome: string): string => join(configHome, "projects");
