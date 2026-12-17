import { describe, expect, it } from "bun:test";

import { claudeProjectsDir, claudeSessionsDir, resolveClaudeConfigHome } from "./config-home";

const home = "/home/me";

describe("resolveClaudeConfigHome", () => {
  it("defaults to .claude in the home folder", () => {
    expect(resolveClaudeConfigHome({ home, env: {} })).toBe("/home/me/.claude");
  });

  it("takes the environment variable", () => {
    expect(resolveClaudeConfigHome({ home, env: { CLAUDE_CONFIG_DIR: "/b" } })).toBe("/b");
  });

  it("lets the extension setting win over the environment", () => {
    expect(
      resolveClaudeConfigHome({
        home,
        env: { CLAUDE_CONFIG_DIR: "/b" },
        settingVariables: [
          { name: "OTHER", value: "x" },
          { name: "CLAUDE_CONFIG_DIR", value: "/a" },
        ],
      }),
    ).toBe("/a");
  });

  it("ignores blank values", () => {
    expect(
      resolveClaudeConfigHome({
        home,
        env: { CLAUDE_CONFIG_DIR: "   " },
        settingVariables: [{ name: "CLAUDE_CONFIG_DIR", value: " " }],
      }),
    ).toBe("/home/me/.claude");
  });

  it("falls back to the environment when the setting is not a list of name and value", () => {
    expect(
      resolveClaudeConfigHome({
        home,
        env: { CLAUDE_CONFIG_DIR: "/b" },
        settingVariables: "nope" as unknown as undefined,
      }),
    ).toBe("/b");
    expect(
      resolveClaudeConfigHome({
        home,
        env: {},
        settingVariables: [null, { name: "CLAUDE_CONFIG_DIR" }, { name: 1, value: "/x" }] as never,
      }),
    ).toBe("/home/me/.claude");
  });

  it("resolves a relative value against the home folder", () => {
    expect(resolveClaudeConfigHome({ home, env: { CLAUDE_CONFIG_DIR: "cfg/claude" } })).toBe("/home/me/cfg/claude");
  });

  it("derives the registry and transcript folders", () => {
    expect(claudeSessionsDir("/c")).toBe("/c/sessions");
    expect(claudeProjectsDir("/c")).toBe("/c/projects");
  });
});
