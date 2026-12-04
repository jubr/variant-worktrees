import { describe, expect, it } from "bun:test";

import { withLeadingEmoji, withoutLeadingEmoji } from "./chat-emoji";

describe("withLeadingEmoji", () => {
  it.each([
    ["demo", "🧪", "🧪 demo"],
    ["▶️ demo", "🔨", "🔨 demo"],
    ["▶️demo", "🔨", "🔨 demo"],
    ["▶️   demo", "🔨", "🔨 demo"],
    ["🔨 demo", "🔨", "🔨 demo"],
    ["👩‍💻 demo", "🔨", "🔨 demo"],
    ["👍🏽 demo", "🔨", "🔨 demo"],
    ["🇳🇱 demo", "🔨", "🔨 demo"],
    ["demo", "👩‍💻", "👩‍💻 demo"],
    ["demo", "👍🏽", "👍🏽 demo"],
    ["demo", "🇳🇱", "🇳🇱 demo"],
    ["demo", "⏯️", "⏯️ demo"],
    ["2 demo", "🔨", "🔨 2 demo"],
    ["demo 🔨", "🧪", "🧪 demo 🔨"],
    ["🔨 🔨 demo", "🧪", "🧪 🔨 demo"],
  ])("puts %p under %p as %p", (title, emoji, expected) => {
    expect(withLeadingEmoji(title, emoji)).toBe(expected);
  });

  it("returns the very same text when the title already starts with the emoji and one space", () => {
    const title = "🔨 demo";

    expect(withLeadingEmoji(title, "🔨")).toBe(title);
  });

  it.each(["", "ab", "🔨🧪", "🔨 ", "a", "1", " 🔨"])("refuses %p as the emoji", (emoji) => {
    expect(() => withLeadingEmoji("demo", emoji)).toThrow(/emoji/);
  });

  it.each(["", "   ", "🔨", "🔨  "])("refuses the title %p, which is empty without its emoji", (title) => {
    expect(() => withLeadingEmoji(title, "🧪")).toThrow(/title/);
  });
});

describe("withoutLeadingEmoji", () => {
  it.each([
    ["🔨 demo", "demo"],
    ["▶️demo", "demo"],
    ["demo", "demo"],
    ["2 demo", "2 demo"],
    ["🔨", ""],
  ])("turns %p into %p", (title, expected) => {
    expect(withoutLeadingEmoji(title)).toBe(expected);
  });
});
