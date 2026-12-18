import { describe, expect, it } from "bun:test";
import { type LogEvent, LogLevel, LogOrigin } from "variant-api";
import { formatVariantLog, isListCommandLog } from "./format-log.ts";

const event = (message: string, fields?: { slug?: string; step?: string }): LogEvent => ({
  level: LogLevel.info,
  message,
  ...fields,
});

describe("vscode log lines", () => {
  it("renders a quoted shell command with the slug and step and no cmd=", () => {
    const line = formatVariantLog(event('+"mise install"', { step: "create", slug: "add-auth" }));
    expect(line).toBe('<add-auth> [create] +"mise install"');
    expect(line).not.toContain("cmd=");
  });

  it("puts the step and slug from the event on a provision line", () => {
    expect(formatVariantLog(event("create schema app", { step: "provision", slug: "demo" }))).toBe(
      "<demo> [provision] create schema app",
    );
  });

  it("leaves a line with no slug unchanged", () => {
    expect(formatVariantLog(event("listed variants"))).toBe("listed variants");
  });

  it("ends a ui origin line with @ui", () => {
    const line = formatVariantLog({ ...event("watch"), origin: LogOrigin.ui });

    expect(line).toBe("watch @ui");
    expect(line).not.toContain(" [ui]");
  });

  it("adds no suffix for an origin outside cli, mcp, and ui", () => {
    const line = formatVariantLog({ ...event("watch"), origin: "browser" as LogOrigin });

    expect(line).toBe("watch");
  });

  it("recognises only a list invocation", () => {
    expect(isListCommandLog("list")).toBe(true);
    expect(isListCommandLog("list --verbose")).toBe(true);
    expect(isListCommandLog("listed variants")).toBe(false);
    expect(isListCommandLog("listing variants")).toBe(false);
    expect(isListCommandLog("create")).toBe(false);
  });
});
