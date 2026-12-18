import { describe, expect, it } from "bun:test";
import { abbreviate } from "./abbreviate.js";

describe("abbreviate", () => {
  it.each([
    ["vscode-tree-settings", "vts"],
    ["main", "m"],
    ["moreStuff", "ms"],
    ["___", "app"],
  ])("takes the initials of %s as %s", (name, expected) => {
    expect(abbreviate(name)).toBe(expected);
  });
});
