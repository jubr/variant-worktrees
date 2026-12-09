/**
 * Specification: openspec/specs/docs/site/spec.md
 *
 * A command section is a short paragraph, then example command lines, then the options table.
 * Flag-led lists belong in that table. Notes that do not fit a cell follow it.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string): string => readFileSync(join(root, path), "utf8");

const WORDS = 60;

type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "fence"; lang: string; text: string }
  | { kind: "table"; header: string; text: string }
  | { kind: "list"; text: string };

/** Words of prose, with link URLs dropped so the label is what counts. */
const wordsIn = (text: string): number =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split(/\s+/)
    .filter(Boolean).length;

/** Top-level markdown blocks. A blank line ends a paragraph or a list. */
const blocksOf = (body: string): Block[] => {
  const lines = body.split("\n");
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    while (index < lines.length && lines[index].trim() === "") index += 1;
    if (index >= lines.length) break;
    const line = lines[index];
    if (line.startsWith("```") || line.startsWith("~~~")) {
      const fence = line.slice(0, 3);
      const lang = line.slice(3).trim();
      const start = index;
      index += 1;
      while (index < lines.length && !lines[index].startsWith(fence)) index += 1;
      index += 1;
      blocks.push({ kind: "fence", lang, text: lines.slice(start, index).join("\n") });
      continue;
    }
    if (line.startsWith("|")) {
      const start = index;
      while (index < lines.length && lines[index].startsWith("|")) index += 1;
      blocks.push({ kind: "table", header: lines[start] ?? "", text: lines.slice(start, index).join("\n") });
      continue;
    }
    if (/^(?:[-*+]|\d+[.)])\s+/.test(line)) {
      const start = index;
      while (index < lines.length && lines[index].trim() !== "") index += 1;
      blocks.push({ kind: "list", text: lines.slice(start, index).join("\n") });
      continue;
    }
    const start = index;
    while (index < lines.length && lines[index].trim() !== "") index += 1;
    blocks.push({ kind: "paragraph", text: lines.slice(start, index).join(" ") });
  }
  return blocks;
};

/** Third-level `variant` sections. A following second-level heading ends the section. */
const commandSections = (markdown: string): { name: string; body: string }[] => {
  const marks = [...markdown.matchAll(/^### `([^`]+)`\s*$/gm)];
  return marks
    .filter((mark) => mark[1].startsWith("variant"))
    .map((mark, index, all) => {
      const start = (mark.index ?? 0) + mark[0].length;
      const next = all[index + 1]?.index ?? markdown.length;
      let body = markdown.slice(start, next);
      const heading = body.search(/\n## /);
      if (heading >= 0) body = body.slice(0, heading);
      return { name: mark[1], body };
    });
};

const between = (markdown: string, startHeading: string, endHeading: string): string => {
  const start = markdown.indexOf(`\n## ${startHeading}\n`);
  const from = markdown.slice(start);
  const end = from.indexOf(`\n## ${endHeading}\n`, 1);
  return end === -1 ? from : from.slice(0, end);
};

const FLAG_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+`?--?[A-Za-z]/;

const flagListItems = (body: string): string[] => body.split("\n").filter((line) => FLAG_ITEM.test(line));

const optionHeader = /^\|\s*Option\s*\|\s*Type\s*\|\s*Description\s*\|/;
const parameterHeader = /^\|\s*Parameter\s*\|\s*Type\s*\|\s*Description\s*\|/;

describe("command sections lead with the job, then examples, then the options table", () => {
  const pages = [
    { file: "docs/guide/commands.md", markdown: read("docs/guide/commands.md") },
    {
      file: "docs/guide/cli.md",
      markdown: between(read("docs/guide/cli.md"), "CLI-only commands", "Global flags"),
    },
  ];

  for (const page of pages) {
    const sections = commandSections(page.markdown);
    test(`${page.file} has command sections`, () => {
      expect(sections.length).toBeGreaterThan(0);
    });

    for (const section of sections) {
      test(`${page.file} ${section.name} opens with its job, then examples, then the options table`, () => {
        const blocks = blocksOf(section.body);
        expect(blocks[0]?.kind, section.name).toBe("paragraph");
        expect(wordsIn(blocks[0]?.kind === "paragraph" ? blocks[0].text : ""), section.name).toBeLessThanOrEqual(WORDS);
        expect(blocks[1], section.name).toMatchObject({ kind: "fence", lang: "bash" });
        expect(blocks[2]?.kind, section.name).toBe("table");
        expect(blocks[2]?.kind === "table" ? blocks[2].header : "", section.name).toMatch(optionHeader);
        expect(flagListItems(section.body), section.name).toEqual([]);
      });
    }
  }
});

describe("MCP tool sections lead with what differs, then the parameter table", () => {
  const sections = commandSections(read("docs/vscode/mcp.md"));

  test("the MCP page has a section per tool", () => {
    expect(sections.length).toBeGreaterThan(0);
  });

  for (const section of sections) {
    test(`${section.name} opens with a short paragraph, then the parameter table`, () => {
      const blocks = blocksOf(section.body);
      expect(blocks[0]?.kind, section.name).toBe("paragraph");
      expect(wordsIn(blocks[0]?.kind === "paragraph" ? blocks[0].text : ""), section.name).toBeLessThanOrEqual(WORDS);
      expect(blocks[1]?.kind, section.name).toBe("table");
      expect(blocks[1]?.kind === "table" ? blocks[1].header : "", section.name).toMatch(parameterHeader);
      expect(flagListItems(section.body), section.name).toEqual([]);
    });
  }
});
