import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Specification: openspec/specs/docs/readmes/spec.md
 */

const repoRoot = join(import.meta.dirname, "../../../..");
const read = (file: string): string => readFileSync(join(repoRoot, file), "utf8");

const description = "Isolated work+db for agents+yourself :: watches, seed, implode :: cli, mcp & vscode";
const docsUrl = "https://jubr.github.io/variant-worktrees/";

const readmes = [
  { name: "repository README", text: read("README.md") },
  { name: "extension README", text: read("packages/variant-vscode/README.md") },
] as const;

/** Text before the first second-level heading. */
const intro = (text: string): string => text.split(/^## /m)[0] ?? "";

const headings = (text: string): string[] => [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1] ?? "");

describe("extension description", () => {
  it("is the marketplace tagline", () => {
    const manifest = JSON.parse(read("packages/variant-vscode/package.json")) as { description: string };
    expect(manifest.description).toBe(description);
  });
});

for (const { name, text } of readmes) {
  describe(name, () => {
    it("shows the tagline before the first second-level heading", () => {
      expect(intro(text)).toContain(description);
    });

    it("links to the online documentation before the first second-level heading", () => {
      expect(intro(text)).toContain(docsUrl);
    });

    it("tells why before how", () => {
      expect(headings(text)[0]).toBe("Why");
      const afterWhy = text.slice(text.indexOf("## Why"));
      expect(afterWhy).toContain("variant watch");
      expect(text).toContain("variant implode");
    });
  });
}

describe("extension README", () => {
  const text = read("packages/variant-vscode/README.md");

  it("embeds no image by a repository-relative path", () => {
    const targets = [...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)].map((match) => match[1] ?? "");
    for (const target of targets) {
      expect(target).toStartWith("https://");
    }
  });

  it("has no development information", () => {
    for (const forbidden of ["bun install", "bun run", "bun test", "F5", "Extension Development Host"]) {
      expect(text).not.toContain(forbidden);
    }
    expect(headings(text)).not.toContain("Development");
  });

  it("covers configuration, the MCP server, and the chat renamer", () => {
    for (const expected of ["variants.yaml", "variant mcp", "/chat-rename"]) {
      expect(text).toContain(expected);
    }
  });
});

describe("MCP client configuration", () => {
  it("runs variant with the argument mcp in both READMEs, the MCP page and the building page", () => {
    for (const file of ["README.md", "packages/variant-vscode/README.md", "docs/vscode/mcp.md"]) {
      const text = read(file);
      expect(text, file).toContain('"command": "variant"');
      expect(text, file).toContain('"mcp"');
      expect(text, file).not.toContain('"command": "variant-mcp"');
    }
    expect(read("docs/development/building.md")).not.toContain("dist/mcp.js");
  });
});

describe("repository README", () => {
  const text = read("README.md");

  it("says how to install the CLI and points contributors to CONTRIBUTING.md", () => {
    expect(text).toContain("mise use packslip:jubr/variant-worktrees");
    expect(text).toContain("CONTRIBUTING.md");
    expect(text).not.toContain("task lint");
  });
});

const GITHUB_INSTALL = [
  "mise use github:jubr/variant-worktrees",
  "mise x github:jubr/variant-worktrees",
  "mise link github:jubr/variant-worktrees",
  "mise install github:jubr/variant-worktrees",
];

describe("README install command", () => {
  it("shows the packslip command in the extension README", () => {
    expect(read("packages/variant-vscode/README.md")).toContain("mise use packslip:jubr/variant-worktrees");
  });

  it("omits github-backend install commands from both READMEs", () => {
    for (const file of ["README.md", "packages/variant-vscode/README.md"]) {
      const text = read(file);
      for (const form of GITHUB_INSTALL) {
        expect(text, file).not.toContain(form);
      }
    }
  });
});

// Specification: openspec/specs/docs/readmes/spec.md (README Bun slim section)
describe("README Bun slim section", () => {
  const text = read("README.md");
  const headings = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1] ?? "");
  const section = (): string => {
    const start = text.indexOf("## Bun slim\n");
    if (start < 0) return "";
    const rest = text.slice(start + "## Bun slim\n".length);
    const next = rest.search(/^## /m);
    return next < 0 ? rest : rest.slice(0, next);
  };
  const region = (markdown: string, start: string, end: string): string => {
    const from = markdown.indexOf(start);
    const to = markdown.indexOf(end);
    return from < 0 || to < from ? "" : markdown.slice(from, to + end.length);
  };

  it("sits after Packages and before Contributing", () => {
    const packages = headings.indexOf("Packages");
    const slim = headings.indexOf("Bun slim");
    const contributing = headings.indexOf("Contributing");
    expect(slim).toBe(packages + 1);
    expect(contributing).toBe(slim + 1);
  });

  it("says why and how before the first size table", () => {
    const before = section().split("| Target |")[0] ?? "";
    expect(before).toContain("bundler");
    expect(before).toContain("package manager");
    expect(before).toContain("test runner");
    expect(before).toContain("`variant` uses none of them");
    expect(before).toContain("embeds a smaller runtime");
    expect(before).toContain("bun-slim");
    expect(section()).toContain("https://github.com/jubr/bun-slim");
    expect(section()).toContain("https://jubr.github.io/variant-worktrees/development/bun-standalone-slim.html");
    expect(section()).not.toContain("task package:cli");
    expect(section()).not.toContain("VARIANT_BUN_RUNTIME");
  });

  it("copies both size regions from the bun standalone slim page", () => {
    const page = read("docs/development/bun-standalone-slim.md");
    for (const [start, end] of [
      ["<!-- bun-slim-sizes:start -->", "<!-- bun-slim-sizes:end -->"],
      ["<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->"],
    ] as const) {
      const fromPage = region(page, start, end);
      expect(fromPage).not.toBe("");
      expect(region(text, start, end)).toBe(fromPage);
    }
  });

  it("is absent from the extension README", () => {
    const extension = [...read("packages/variant-vscode/README.md").matchAll(/^## (.+)$/gm)].map((match) => match[1]);
    expect(extension).not.toContain("Bun slim");
  });
});
