/**
 * Specification: openspec/specs/variant-cli/global-options/spec.md
 */
import { describe, expect, it } from "bun:test";
import { SPEC_PHASES } from "variant-config";
import { takeChatPhase } from "./chat-phase-flag.js";

describe("global chat-phase option", () => {
  it("takes --chat-phase with a value after the command", () => {
    expect(takeChatPhase(["create", "--chat-phase", "start"])).toEqual({ args: ["create"], phase: "start" });
  });

  it("takes --chat-phase with a value before the command", () => {
    expect(takeChatPhase(["--chat-phase", "iterate", "create"])).toEqual({ args: ["create"], phase: "iterate" });
  });

  it("takes --chat-phase=<phase> before and after the command", () => {
    expect(takeChatPhase(["--chat-phase=start", "create"])).toEqual({ args: ["create"], phase: "start" });
    expect(takeChatPhase(["create", "--chat-phase=start-done", "--detach"])).toEqual({
      args: ["create", "--detach"],
      phase: "start-done",
    });
  });

  it("accepts each of the eight phases", () => {
    for (const phase of SPEC_PHASES) {
      expect(takeChatPhase([`--chat-phase=${phase}`]).phase).toBe(phase);
    }
  });

  it("lets the last one win", () => {
    expect(takeChatPhase(["--chat-phase=start", "create", "--chat-phase", "iterate"])).toEqual({
      args: ["create"],
      phase: "iterate",
    });
  });

  it("leaves the arguments alone without the option", () => {
    expect(takeChatPhase(["list", "--json"])).toEqual({ args: ["list", "--json"] });
  });

  it("fails for a missing, empty or flag-like value and names the eight phases", () => {
    for (const argv of [
      ["create", "--chat-phase"],
      ["create", "--chat-phase="],
      ["create", "--chat-phase", ""],
      ["create", "--chat-phase", "--json"],
    ]) {
      expect(() => takeChatPhase(argv)).toThrow(/--chat-phase requires a phase/);
      for (const phase of SPEC_PHASES) {
        expect(() => takeChatPhase(argv)).toThrow(phase);
      }
    }
  });

  it("fails for an unknown phase and names the eight phases", () => {
    expect(() => takeChatPhase(["create", "--chat-phase=finished"])).toThrow(/Unknown phase: finished/);
    for (const phase of SPEC_PHASES) {
      expect(() => takeChatPhase(["create", "--chat-phase=finished"])).toThrow(phase);
    }
  });
});
