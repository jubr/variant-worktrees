import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import * as defaults from "./index.ts";

describe("defaults", () => {
  it("exports the six renamer defaults", () => {
    expect(defaults.DEFAULT_TRIGGER).toBe("titleEvent");
    expect(defaults.DEFAULT_HOOK_SCOPE).toBe("workspace");
    expect(defaults.DEFAULT_ACTIVATION_PATTERNS).toEqual([
      "/[a-z]+-spec-[a-z]+\\s+@\\S+/[A-Za-z0-9_]+-([A-Za-z0-9_-]+)/?(?=\\s|$)",
      "/[a-z]+-spec-[a-z]+\\s+@_work-([A-Za-z0-9_-]+)/?(?=\\s|$)",
      "/[a-z]+-spec-[a-z]+\\s+([A-Za-z0-9_-]+)",
    ]);
    expect(defaults.DEFAULT_WORKTREE_PREFIXES).toEqual([]);
    expect(defaults.DEFAULT_RENAME_EXISTING_DAYS).toBe(7);
    expect(defaults.DEFAULT_TITLE_EVENT_PROMPT_LINES).toBe(10);
    expect(defaults.DEFAULT_AWAKE_WHEN).toBe("chatsActive");
    expect(defaults.DEFAULT_AWAKE_CMD).toBe("/usr/bin/caffeinate -disu -w ${extensionHostPid}");
    expect(defaults.DEFAULT_AWAKE_GRACE_DELAY_SECS).toBe(180);
  });

  it("lists the allowed trigger and hook scope values", () => {
    expect(defaults.TRIGGERS).toEqual(["titleEvent", "hook"]);
    expect(defaults.HOOK_SCOPES).toEqual(["workspace", "user"]);
    expect(defaults.AWAKE_WHENS).toEqual(["chatsActive", "never"]);
    expect(Object.keys(defaults)).not.toContain("AWAKE_WHATS");
    expect(Object.keys(defaults)).not.toContain("DEFAULT_AWAKE_WHAT");
  });

  it("lists the providers sorted by name, all enabled by default", () => {
    expect(defaults.CHAT_PROVIDERS).toEqual(["Claude Code Extension", "Cursor/Grok Build IDE"]);
    expect([...defaults.CHAT_PROVIDERS]).toEqual([...defaults.CHAT_PROVIDERS].sort());
    expect(defaults.DEFAULT_PROVIDERS_ENABLED).toEqual({
      "Claude Code Extension": true,
      "Cursor/Grok Build IDE": true,
    });
    expect(defaults.isChatProvider("Claude Code Extension")).toBe(true);
    expect(defaults.isChatProvider("Vim")).toBe(false);
  });

  it("does not own the variant prefix", () => {
    expect(Object.keys(defaults)).not.toContain("DEFAULT_WORKTREE_PREFIX");
    expect(Object.keys(defaults)).not.toContain("DEFAULT_PREFIX");
  });

  it("keeps the main entry free of Zod", () => {
    const sources = ["../src/index.ts", "../src/defaults.ts", "../src/rules.ts"].map((file) =>
      readFileSync(new URL(file, import.meta.url), "utf8"),
    );
    for (const source of sources) {
      expect(source).not.toContain("zod");
    }
  });
});
