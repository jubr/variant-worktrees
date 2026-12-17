import { describe, expect, it } from "bun:test";
import { parseAnsi, stripAnsi } from "./ansi.js";

const textOf = (value: string): string =>
  parseAnsi(value)
    .map((span) => span.text)
    .join("");

describe("ANSI SGR", () => {
  it("paints a green ready and drops the escape bytes", () => {
    const spans = parseAnsi("\u001b[32mready\u001b[0m");

    expect(spans).toEqual([{ text: "ready", color: "green" }]);
    expect(textOf("\u001b[32mready\u001b[0m")).not.toContain("\u001b");
  });

  it("keeps bold, dim, italic and underline until reset", () => {
    expect(parseAnsi("\u001b[1mbold\u001b[0m")).toEqual([{ text: "bold", bold: true }]);
    expect(parseAnsi("\u001b[2mdim\u001b[0m")).toEqual([{ text: "dim", dim: true }]);
    expect(parseAnsi("\u001b[3mitalic\u001b[0m")).toEqual([{ text: "italic", italic: true }]);
    expect(parseAnsi("\u001b[4mline\u001b[0m")).toEqual([{ text: "line", underline: true }]);
  });

  it("drops a non-SGR escape and still shows the words", () => {
    expect(textOf("\u001b[2Klistening")).toBe("listening");
    expect(stripAnsi("\u001b[32mready\u001b[0m")).toBe("ready");
  });
});
