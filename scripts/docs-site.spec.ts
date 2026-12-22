/**
 * Specification: openspec/specs/docs/site/spec.md
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { linksOf as readmeLinks, READMES, SITE } from "./readme-links.ts";
import { DEFAULT_ACTIVATION_PATTERNS } from "../packages/chat-renamer-config/src/defaults.ts";
import docsConfig from "../docs/.vitepress/config.ts";

const packageVersion = (
  JSON.parse(readFileSync(join(import.meta.dir, "../package.json"), "utf8")) as { version: string }
).version;

const root = join(import.meta.dir, "..");
const dist = join(root, "docs/.vitepress/dist");

const attrsOf = (raw: string): Record<string, string> => {
  const attrs: Record<string, string> = {};
  for (const match of raw.matchAll(/([\w:-]+)="([^"]*)"/g)) {
    attrs[match[1]] = match[2];
  }
  return attrs;
};

/** Stylesheets, scripts, favicons and the logo a page requests from its own site, as written in its HTML. */
const ownAssets = (html: string): { kind: string; url: string }[] => {
  const found: { kind: string; url: string }[] = [];
  const own = (url: string | undefined): url is string => url !== undefined && !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(url);
  for (const match of html.matchAll(/<(link|script|img)\b([^>]*)>/gi)) {
    const attrs = attrsOf(match[2]);
    const tag = match[1].toLowerCase();
    const rel = (attrs.rel ?? "").split(/\s+/);
    if (tag === "link" && rel.includes("icon") && own(attrs.href)) found.push({ kind: "favicon", url: attrs.href });
    if (tag === "link" && rel.includes("stylesheet") && own(attrs.href)) {
      found.push({ kind: "stylesheet", url: attrs.href });
    }
    if (tag === "script" && own(attrs.src)) found.push({ kind: "script", url: attrs.src });
    if (tag === "img" && attrs.src?.includes("logo-256")) found.push({ kind: "logo", url: attrs.src });
  }
  return found;
};

const navLinks = (html: string): { href: string; text: string }[] => {
  const start = html.indexOf('VPNavBarMenu menu');
  const end = html.indexOf("VPNavBarAppearance");
  const nav = html.slice(start, end);
  return [...nav.matchAll(/href="([^"]+)"[\s\S]*?<span[^>]*>([^<]+)<\/span>/g)].map((match) => ({
    href: match[1],
    text: match[2].trim(),
  }));
};

const linkedStylesheet = (html: string, path: string): string => {
  const href = ownAssets(html).find((asset) => asset.kind === "stylesheet" && asset.url.includes("assets/"))?.url;
  if (!href) {
    throw new Error("built page has no same-origin stylesheet");
  }
  return readFileSync(resolve(dist, dirname(path), href), "utf8").toLowerCase();
};

describe("relocatable asset URLs", () => {
  beforeAll(() => {
    const built = spawnSync("task", ["docs:build"], { cwd: root, encoding: "utf8" });
    if (built.status !== 0) {
      throw new Error(built.stderr || built.stdout);
    }
  }, 180_000);

  test("sets a relative base, keeps the logo path, and leaves cleanUrls off", () => {
    expect(docsConfig.base).toBe("./");
    expect(docsConfig.themeConfig?.logo).toBe("/logo-256.png");
    expect(docsConfig.cleanUrls ?? false).toBe(false);
  });

  for (const path of ["index.html", "guide/installation.html"]) {
    test(`${path} requests styles, scripts, favicons, and the logo relative to itself`, () => {
      const assets = ownAssets(readFileSync(join(dist, path), "utf8"));
      for (const kind of ["stylesheet", "script", "favicon", "logo"]) {
        expect(assets.some((asset) => asset.kind === kind), kind).toBe(true);
      }
      for (const asset of assets) {
        expect(asset.url.startsWith("/"), asset.url).toBe(false);
        expect(asset.url).not.toContain("/variant-worktrees/");
        expect(existsSync(resolve(dist, dirname(path), asset.url)), asset.url).toBe(true);
      }
    });
  }
});

describe("dark document shell and top navigation", () => {
  const installation = () => readFileSync(join(dist, "guide/installation.html"), "utf8");

  test("shows the sidebar, search, logo, outline, copy control, and dark/light switch", () => {
    const html = installation();
    expect(html).toContain("VPSidebar");
    expect(html).toContain('aria-label="Search"');
    expect(html).toContain("logo-256.png");
    expect(html).toContain("On this page");
    expect(html).toContain('title="Copy code"');
    expect(html).toContain("VPSwitchAppearance");
    expect(html).toMatch(/vitepress-theme-appearance[`"']\)\|\|[`"']dark[`"']/);
    const css = linkedStylesheet(html, "guide/installation.html");
    expect(css).toContain("#141414");
    expect(css).toContain("#ec0000");
  });

  test("links Configuration, CLI, MCP, the repository, and the versioned releases page", () => {
    const links = navLinks(installation());
    const configuration = links.find((link) => link.text === "Configuration");
    const cli = links.find((link) => link.text === "CLI");
    const mcp = links.find((link) => link.text === "MCP");
    const version = links.find((link) => link.text === `v${packageVersion}`);
    expect(links.find((link) => link.text === "Guide")).toBeUndefined();
    expect(configuration?.href).toContain("/guide/configuration");
    expect(cli?.href).toContain("/guide/cli");
    expect(mcp?.href).toContain("/vscode/mcp");
    expect(version?.href).toBe("https://github.com/jubr/variant-worktrees/releases");
    expect(installation()).toContain('href="https://github.com/jubr/variant-worktrees"');
  });

  test("shows the sidebar and logo on the landing page", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(html).toContain("has-sidebar");
    expect(html).toContain("logo-256.png");
  });

  test("lists Getting Started, then Variant Worktrees, Chat Renamer, and Development", () => {
    const html = installation();
    const start = html.indexOf("VPSidebar");
    const end = html.indexOf("VPContent", start);
    const sidebar = html.slice(start, end);
    const at = (needle: string) => sidebar.indexOf(needle);
    expect(at("Getting Started")).toBeGreaterThan(-1);
    expect(at("Getting Started")).toBeLessThan(at("Variant Worktrees"));
    expect(at("/guide/overview")).toBeLessThan(at("/guide/installation"));
    expect(at("/guide/installation")).toBeLessThan(at("/guide/commands"));
    expect(at("/guide/commands")).toBeLessThan(at("/guide/configuration"));
    expect(at("/guide/configuration")).toBeLessThan(at("/guide/cli"));
    expect(at("/guide/cli")).toBeLessThan(at("/guide/database"));
    expect(at("/guide/database")).toBeLessThan(at("/guide/runtime"));
    expect(at("/guide/runtime")).toBeLessThan(at("VSCode / Cursor"));
    expect(at("VSCode / Cursor")).toBeLessThan(at("/vscode/extension"));
    expect(at("/vscode/extension")).toBeLessThan(at("/vscode/mcp"));
    expect(at("/vscode/mcp")).toBeLessThan(at("/vscode/socket-ipc"));
    expect(at("/vscode/socket-ipc")).toBeLessThan(at("Chat Renamer"));
    expect(at("/chat-renamer/index")).toBeLessThan(at("/chat-renamer/configuration"));
    expect(at("Chat Renamer")).toBeGreaterThan(at("Variant Worktrees"));
    expect(at("Development")).toBeGreaterThan(at("Chat Renamer"));
    expect(at("Development")).toBeLessThan(at("/development/building"));
    expect(at("/development/building")).toBeLessThan(at("/development/library"));
    expect(sidebar).toContain("/development/building");
    expect(sidebar).toContain("/chat-renamer/");
    expect(sidebar).not.toContain("Introduction");
    expect(sidebar).not.toContain(">Reference<");
    expect(html).not.toContain("/guide/scripts");
  });
});

describe("getting started and building", () => {
  test("shows both workflows, the mise install, and optional databases", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    const text = html.replace(/<[^>]+>/g, "");
    expect(text.indexOf("How it works")).toBeLessThan(text.indexOf("mise use packslip:jubr/variant-worktrees"));
    expect(text).toContain("mise use packslip:jubr/variant-worktrees");
    expect(html).toContain("https://mise.jdx.dev");
    expect(html).toContain("/guide/configuration");
    expect(text).toContain("variant watch -s feature-forty-two");
    expect(text).toContain("cd _v-feature-forty-two");
    expect(text).toContain("PostgreSQL");
    expect(text).toContain("MySQL");
    expect(text).toContain("SQLite");
    expect(text).toContain("optional");
  });

  test("documents the source build", () => {
    const html = readFileSync(join(dist, "development/building.html"), "utf8");
    expect(html).toContain("Bun");
    expect(html).toContain("task bootstrap");
    expect(html).toContain("task build");
  });

  test("tracked docs omit github-backend install commands and describe the migration", () => {
    const forms = [
      "mise use github:jubr/variant-worktrees",
      "mise x github:jubr/variant-worktrees",
      "mise link github:jubr/variant-worktrees",
      "mise install github:jubr/variant-worktrees",
    ];
    const listed = spawnSync("git", ["ls-files", "docs"], { cwd: root, encoding: "utf8" });
    const files = listed.stdout.split("\n").filter(Boolean);
    const hits = files.filter((file) => {
      const path = join(root, file);
      if (!existsSync(path)) return false;
      const text = readFileSync(path, "utf8");
      return forms.some((form) => text.includes(form));
    });
    expect(hits).toEqual([]);
    const commands = readFileSync(join(root, "docs/guide/commands.md"), "utf8");
    expect(commands).toContain(
      "A Mise file that lists `github:jubr/variant-worktrees` is rewritten to `packslip:jubr/variant-worktrees`",
    );
    expect(commands).toContain("github:jubr/variant-worktrees is now packslip:jubr/variant-worktrees");
    expect(commands).toContain(
      "github:jubr/variant-worktrees was ignored because packslip:jubr/variant-worktrees is present",
    );
    expect(readFileSync(join(root, "docs/guide/installation.md"), "utf8")).toContain(
      "mise x packslip:jubr/variant-worktrees@ -- variant init",
    );
  });

  test("tracked docs omit the API key and the CLI library name", () => {
    const listed = spawnSync("git", ["ls-files", "docs"], { cwd: root, encoding: "utf8" });
    const files = listed.stdout.split("\n").filter(Boolean);
    const hits = files.filter((file) => {
      const path = join(root, file);
      if (!existsSync(path)) return false;
      const text = readFileSync(path, "utf8");
      return text.includes("VARIANT_API_KEY") || text.includes("cleye");
    });
    expect(hits).toEqual([]);
  });
});

const page = (path: string): string => readFileSync(join(dist, path), "utf8");
/** The visible text of the document body of a built page: no sidebar, navigation, scripts or footer. */
const textOf = (html: string): string => {
  const start = html.indexOf('class="vp-doc');
  const end = html.indexOf("VPDocFooter", start);
  return html
    .slice(start, end === -1 ? undefined : end)
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
};
const trackedDocs = (): string[] => {
  const listed = spawnSync("git", ["ls-files", "docs"], { cwd: root, encoding: "utf8" });
  return listed.stdout.split("\n").filter((file) => file && existsSync(join(root, file)));
};

describe("installation into an existing project", () => {
  const plainOf = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, ""));
  const installationSections = () => {
    const html = page("guide/installation.html");
    const sections = headingsOf(html).filter((heading) => heading.level === 2);
    return sections.map((heading) => ({ ...heading, html: sectionOf(html, heading.id) }));
  };

  test("is three steps: mise, the extension or variant init, and a review of variants.yaml", () => {
    expect(installationSections().map((section) => section.text)).toEqual([
      "1. Install mise",
      "2a. Extension for VSCode and Cursor",
      "2b. Install with variant init",
      "3. Review variants.yaml",
    ]);
  });

  test("step 1 names Homebrew, mise.run and mise activate", () => {
    const text = plainOf(installationSections()[0]?.html ?? "");
    expect(text).toContain("brew install mise");
    expect(text).toContain("mise.run");
    expect(text).toContain("mise activate");
  });

  test("step 2a names the extension, Cursor, the stores, Onboarding and the init logic", () => {
    const section = installationSections()[1]?.html ?? "";
    const text = plainOf(section);
    expect(text).toContain("Variant Worktrees");
    expect(text).toContain("Cursor");
    expect(text).toContain("Onboarding");
    expect(text).toMatch(/can run the init logic/);
    expect(section).toContain("marketplace.visualstudio.com/items?itemName=jubr.variant-worktrees");
    expect(section).toContain("open-vsx.org/extension/jubr/variant-worktrees");
  });

  test("step 2b shows the packslip command and its output, and links to variant init instead of repeating it", () => {
    const section = installationSections()[2]?.html ?? "";
    expect(section).toContain("language-");
    expect(plainOf(section)).toContain("my-project/ $ mise x packslip:jubr/variant-worktrees@ -- variant init");
    expect(plainOf(section)).toContain("variants.yaml:");
    expect(linksOf(section, "guide/installation.html")).toContainEqual({ path: "/guide/commands", hash: "variant-init" });
    const prose = plainOf(section.replace(/<pre[\s\S]*?<\/pre>/g, ""));
    expect(prose).not.toMatch(/\.gitignore|mise\.toml/);
  });

  test("step 3 shows a variants.yaml and links to the Configuration options", () => {
    const section = installationSections()[3]?.html ?? "";
    expect(section).toContain("language-yaml");
    expect(plainOf(section)).toMatch(/variant\s*:/);
    expect(linksOf(section, "guide/installation.html").map((link) => link.path)).toContain("/guide/configuration");
  });

  test("the extension way comes before the variant init way", () => {
    const text = textOf(page("guide/installation.html"));
    expect(text.indexOf("Onboarding")).toBeLessThan(text.indexOf("my-project/ $"));
  });

  test("tracked docs have no npm install, npx or bun add", () => {
    const hits = trackedDocs().filter((file) => /npm install|\bnpx\b|bun add/.test(readFileSync(join(root, file), "utf8")));
    expect(hits).toEqual([]);
  });

  test("installs the library and the MCP server from Development, not from the installation page", () => {
    const installation = textOf(page("guide/installation.html"));
    expect(installation).not.toContain("variant-api");
    expect(installation).not.toContain("variant-mcp");
    const building = textOf(page("development/building.html"));
    expect(building).toContain("variant-api");
    expect(building).toContain("variant-mcp");
  });
});

const decodeEntities = (text: string): string =>
  text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");

/** Headings of a built page in document order, with level, anchor id and plain text. */
const headingsOf = (html: string): { level: number; id: string; text: string }[] =>
  [...html.matchAll(/<h([1-6]) id="([^"]*)"[^>]*>([\s\S]*?)<a class="header-anchor"/g)].map((match) => ({
    level: Number(match[1]),
    id: match[2],
    text: decodeEntities(match[3].replace(/<[^>]+>/g, "")).trim(),
  }));

describe("configuration page structure", () => {
  const headings = () => headingsOf(page("guide/configuration.html"));
  const schema = JSON.parse(
    readFileSync(join(root, "packages/variant-config/variants.yaml.schema.json"), "utf8"),
  ) as { properties: { variant: { properties: Record<string, unknown> } } };
  const optionKeys = Object.keys(schema.properties.variant.properties);

  test("gives every key of variant its own heading with an anchor", () => {
    const found = headings().filter((heading) => heading.text.startsWith("variant."));
    for (const key of optionKeys) {
      const heading = found.find((candidate) => candidate.text === `variant.${key}`);
      expect(heading?.id).toBe(`variant-${key.toLowerCase()}`);
    }
  });

  test("lists the option headings alphabetically", () => {
    const names = headings()
      .map((heading) => heading.text)
      .filter((text) => /^variant\.\w+$/.test(text));
    expect(names.length).toBe(optionKeys.length);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  test("opens with Variant options, then Templates, and ends with Unknown keys and migration", () => {
    const sections = headings()
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text);
    expect(sections[0]).toBe("Variant options");
    expect(sections.indexOf("Templates")).toBeGreaterThan(0);
    expect(sections.at(-1)).toBe("Unknown keys and migration");
  });
});

describe("configuration options are separated by a rule", () => {
  const html = () => page("guide/configuration.html");
  const optionHeadings = (section: string) => {
    const all = headingsOf(html()).filter((heading) => heading.level <= 3);
    const start = all.findIndex((heading) => heading.level === 2 && heading.text === section);
    expect(start, section).toBeGreaterThanOrEqual(0);
    const rest = all.slice(start + 1);
    const end = rest.findIndex((heading) => heading.level === 2);
    return (end === -1 ? rest : rest.slice(0, end)).filter((heading) => heading.level === 3);
  };

  for (const section of ["Variant options", "Database options"]) {
    test(`every option of ${section} but the first follows an hr.option-sep`, () => {
      const options = optionHeadings(section);
      expect(options.length).toBeGreaterThan(1);
      const without = options.slice(1).filter((heading) => {
        const before = html().slice(0, html().search(new RegExp(`<h3 id="${heading.id}"`)));
        return !/<hr class="option-sep"[^>]*>\s*$/.test(before);
      });
      expect(without.map((heading) => heading.text)).toEqual([]);
    });
  }

  test("the stylesheet gives the rule and the heading after it less space than the defaults", () => {
    const css = linkedStylesheet(html(), "guide/configuration.html");
    const px = (rules: string[], property: string): number[] =>
      rules.flatMap((rule) => [...rule.matchAll(new RegExp(`${property}:(\\d+)px`, "g"))].map((match) => Number(match[1])));
    expect(px(declarationsFor(css, ".vp-doc hr.option-sep"), "margin").every((value) => value < 24)).toBe(true);
    expect(px(declarationsFor(css, ".vp-doc hr.option-sep"), "margin").length).toBeGreaterThan(0);
    expect(px(declarationsFor(css, ".vp-doc hr.option-sep+h3"), "margin-top").every((value) => value < 32)).toBe(true);
    expect(px(declarationsFor(css, ".vp-doc hr.option-sep+h3"), "margin-top").length).toBeGreaterThan(0);
  });
});

describe("outline", () => {
  test("covers second and third level headings", () => {
    // AIDEV-NOTE: the outline items are drawn in the browser, so the static HTML only proves the levels and the headings
    expect(docsConfig.themeConfig?.outline).toEqual({ level: [2, 3] });
    const headings = headingsOf(page("guide/configuration.html"));
    expect(headings.find((heading) => heading.text === "variant.abbr")?.level).toBe(3);
    expect(headings.find((heading) => heading.text === "Templates")?.level).toBe(2);
  });
});

describe("runtime page", () => {
  const moved = ["Runtime", "Environment through Mise", "Environment variables", "When watches are omitted"];

  test("holds the runtime, environment and detection sections", () => {
    const texts = headingsOf(page("guide/runtime.html")).map((heading) => heading.text);
    for (const heading of moved) {
      expect(texts).toContain(heading);
    }
  });

  test("leaves them out of the configuration page", () => {
    const texts = headingsOf(page("guide/configuration.html")).map((heading) => heading.text);
    for (const heading of moved) {
      expect(texts).not.toContain(heading);
    }
  });
});

describe("library, extension and socket pages", () => {
  test("the library page is code with one-line captions and links into Commands", () => {
    const html = page("development/library.html");
    expect(html).toContain("createVariantClient");
    expect(html).toContain("/guide/commands");
    const doc = html.slice(html.indexOf('class="vp-doc'), html.indexOf("VPDocFooter"));
    const captions = [...doc.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((match) => match[1].replace(/<[^>]+>/g, ""));
    for (const caption of captions) {
      expect(caption.length).toBeLessThan(200);
    }
  });

  test("the extension page documents the view, onboarding, MCP registration and the chat renamer", () => {
    const text = textOf(page("vscode/extension.html"));
    expect(text).toContain("Variants view");
    expect(text).toContain("Onboarding");
    expect(text).toContain("MCP");
    expect(text).toContain("chat renamer");
  });

  test("the socket page is Socket IPC at /vscode/socket-ipc", () => {
    expect(headingsOf(page("vscode/socket-ipc.html"))[0]?.text).toBe("Socket IPC");
    expect(existsSync(join(dist, "guide/ipc.html"))).toBe(false);
  });
});

describe("cross-links into the VSCode / Cursor group", () => {
  // AIDEV-NOTE: the sidebar links every page from every page, so links are read from the document body only
  const linksTo = (path: string, target: string): boolean => {
    const html = page(path);
    const body = html.slice(html.indexOf('class="vp-doc'), html.indexOf("VPDocFooter"));
    return [...body.matchAll(/href="([^"#]+)/g)].some((match) => {
      const resolved = new URL(match[1], `https://docs.test/${path}`).pathname;
      return resolved.replace(/\.html$/, "") === target;
    });
  };
  const guide = (name: string) => `guide/${name}.html`;

  test("Getting Started, Installation, Commands, Configuration, Runtime and Library link to the extension", () => {
    for (const path of ["index.html", ...["installation", "commands", "configuration", "runtime"].map(guide), "development/library.html"]) {
      expect(linksTo(path, "/vscode/extension"), path).toBe(true);
    }
  });

  test("Getting Started, Installation and Library link to the MCP server; Runtime to the socket", () => {
    for (const path of ["index.html", guide("installation"), "development/library.html"]) {
      expect(linksTo(path, "/vscode/mcp"), path).toBe(true);
    }
    expect(linksTo(guide("runtime"), "/vscode/socket-ipc")).toBe(true);
  });

  test("the group links back to Installation, and the extension to its neighbours", () => {
    for (const path of ["vscode/extension.html", "vscode/mcp.html", "vscode/socket-ipc.html"]) {
      expect(linksTo(path, "/guide/installation"), path).toBe(true);
    }
    for (const target of ["/vscode/mcp", "/guide/configuration", "/guide/runtime"]) {
      expect(linksTo("vscode/extension.html", target), target).toBe(true);
    }
  });
});

describe("remote personal-site attribution", () => {
  test("tracked docs omit the forbidden host and image", () => {
    const listed = spawnSync("git", ["ls-files", "docs"], { cwd: root, encoding: "utf8" });
    const files = listed.stdout.split("\n").filter(Boolean);
    const hits = files.filter((file) => {
      const path = join(root, file);
      if (!existsSync(path)) return false;
      const text = readFileSync(path, "utf8");
      return text.includes("zach.dev") || text.includes("statue.png");
    });
    expect(hits).toEqual([]);
  });

  test("built home page omits the forbidden host, image, and fixed corner", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(html).not.toContain("zach.dev");
    expect(html).not.toContain("statue.png");
    expect(html).not.toContain("zach-footer-logo");
  });
});

/** The declarations of every rule of a stylesheet whose selector list contains `selector`, lowercased and without spaces. */
const declarationsFor = (css: string, selector: string): string[] =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((match) => match[1].split(",").some((candidate) => candidate.trim() === selector))
    .map((match) => match[2].replace(/\s+/g, ""));

describe("code does not use ligatures", () => {
  const css = () => linkedStylesheet(page("guide/installation.html"), "guide/installation.html");

  for (const selector of ["code", "pre"]) {
    test(`the stylesheet turns ligatures and contextual alternates off for ${selector}`, () => {
      const rules = declarationsFor(css(), selector);
      expect(
        rules.some((rule) => rule.includes("font-variant-ligatures:none")),
        `${selector}: ${rules.join(" | ")}`,
      ).toBe(true);
      expect(rules.some((rule) => /"liga"(0|off)/.test(rule) && /"calt"(0|off)/.test(rule))).toBe(true);
    });
  }

  test("inline code keeps the typed characters", () => {
    const html = page("guide/overview.html");
    expect(html).toContain("VARIANT_STEP_&lt;STEP&gt;=no");
    expect(textOf(html)).toContain("VARIANT_STEP_<STEP>=no");
    // AIDEV-NOTE: the page has invisible characters elsewhere (heading anchors), so only code is checked: a zero-width character would be copied with a command
    const code = [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((match) => match[1]).join("");
    expect(code.length).toBeGreaterThan(0);
    expect(code).not.toMatch(/[\u200b\u200c\u200d\u2060\ufeff]|&ZeroWidthSpace;|&#8203;|&#x200b;/i);
  });
});

type JsonSchema = { properties?: Record<string, JsonSchema>; additionalProperties?: JsonSchema | boolean };
const yamlSchema = JSON.parse(readFileSync(join(root, "packages/variant-config/variants.yaml.schema.json"), "utf8")) as JsonSchema;
// AIDEV-NOTE: a key chosen by the user is written with a placeholder in the heading, so the docs can name its options
const PLACEHOLDERS: Record<string, string> = { watches: "<key>", steps: "<name>" };

/** Every property path of the schema, parents before children, with `<key>` and `<name>` for user-chosen names. */
const schemaPaths = (node: JsonSchema, prefix: string[] = []): string[] => {
  const paths: string[] = [];
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    const path = [...prefix, key];
    paths.push(path.join("."), ...schemaPaths(child, path));
  }
  const extra = node.additionalProperties;
  if (typeof extra === "object" && extra.properties) {
    const placeholder = PLACEHOLDERS[prefix.at(-1) ?? ""];
    if (!placeholder) {
      throw new Error(`the schema has user-chosen keys below ${prefix.join(".")}; give them a placeholder`);
    }
    const path = [...prefix, placeholder];
    paths.push(path.join("."), ...schemaPaths(extra, path));
  }
  return paths;
};
/** The paths below the top-level sections `db`, `variant` and `chatRenamer`. */
const keyPaths = (section: string): string[] => schemaPaths(yamlSchema).filter((path) => path.startsWith(`${section}.`));

/** The HTML of a heading and what follows it, up to the next heading of the same or a higher level. */
const sectionOf = (html: string, id: string): string => {
  const start = html.search(new RegExp(`<h[1-6] id="${id}"`));
  expect(start, `heading #${id}`).toBeGreaterThanOrEqual(0);
  const level = Number(html[start + 2]);
  const rest = html.slice(start + 1);
  const next = rest.search(new RegExp(`<h[1-${level}] id=`));
  return next === -1 ? rest : rest.slice(0, next);
};

/** The internal links of an HTML fragment of a built page, resolved against that page, without `.html`. */
const linksOf = (html: string, from: string): { path: string; hash: string }[] =>
  [...html.matchAll(/href="([^"]+)"/g)]
    .filter((match) => !/^[a-z][a-z0-9+.-]*:/i.test(match[1]))
    .map((match) => {
      const url = new URL(match[1], `https://docs.test/${from}`);
      return { path: url.pathname.replace(/\.html$/, "").replace(/\/index$/, "/"), hash: url.hash.slice(1) };
    });

/** The text of the first cell of every body row of the tables in an HTML fragment. */
const firstCells = (html: string): string[] =>
  [...html.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) =>
    decodeEntities(match[1].replace(/<[^>]+>/g, "")).trim(),
  );

describe("configuration page, sub-keys and templates", () => {
  const configuration = () => page("guide/configuration.html");
  const headings = () => headingsOf(configuration());

  test("every sub-key of variant has a third-level heading of its full path", () => {
    const found = new Map(headings().map((heading) => [heading.text, heading.level]));
    const missing = keyPaths("variant").filter((path) => found.get(path) !== 3);
    expect(missing).toEqual([]);
  });

  test("every key of db and db.multi has a third-level heading of its full path, in a Database options section", () => {
    const found = new Map(headings().map((heading) => [heading.text, heading.level]));
    expect(keyPaths("db").filter((path) => found.get(path) !== 3)).toEqual([]);
    expect(headings().some((heading) => heading.level === 2 && heading.text === "Database options")).toBe(true);
    expect(headings().some((heading) => heading.level === 2 && heading.text === "db.multi")).toBe(false);
  });

  test("the headings of each section are in alphabetical order by full path", () => {
    for (const section of ["variant.", "db."]) {
      const names = headings()
        .map((heading) => heading.text)
        .filter((text) => text.startsWith(section));
      expect(names, section).toEqual([...names].sort());
    }
  });

  test("the sections are the variant, chat renamer and database options, the custom steps, templates, and unknown keys", () => {
    const sections = headings()
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text);
    expect(sections).toEqual([
      "Variant options",
      "Chat Renamer options",
      "Database options",
      "Custom Steps",
      "Custom multi-tenancy steps",
      "Templates",
      "Unknown keys and migration",
    ]);
  });

  test("the Chat Renamer options section links to the chat renamer configuration and has no key headings", () => {
    const id = headings().find((heading) => heading.text === "Chat Renamer options")?.id ?? "";
    const section = sectionOf(configuration(), id);
    expect(linksOf(section, "guide/configuration.html").some((link) => link.path === "/chat-renamer/configuration")).toBe(
      true,
    );
    expect(section).not.toMatch(/<h3\b/);
  });

  test("variant.steps links to the flow of steps in the Overview", () => {
    const links = linksOf(sectionOf(configuration(), "variant-steps"), "guide/configuration.html");
    expect(links).toContainEqual({ path: "/guide/overview", hash: "flow-of-steps" });
  });

  test("the templates are listed in a table", () => {
    const html = sectionOf(configuration(), "templates");
    const cells = firstCells(html);
    const expected = [
      "${slug}",
      "${schema}",
      "${storage}",
      "${worktree}",
      "${url}",
      "${port}",
      "${<watch>.port}",
      "${abbr}",
      "${multi.tenants}",
      "${multi.schemaPrefix}",
      "${NAME}",
      "${NAME:-default}",
      "$${",
    ];
    expect(expected.filter((item) => !cells.includes(item))).toEqual([]);
  });

  test("the templates table has the columns Item, Meaning, Usage example and Usage value, and a value in every row", () => {
    const html = sectionOf(configuration(), "templates");
    const text = (cell: string) => decodeEntities(cell.replace(/<[^>]+>/g, "")).trim();
    const header = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((match) => text(match[1]));
    expect(header).toEqual(["Item", "Meaning", "Usage example", "Usage value"]);
    const rows = [...html.matchAll(/<tr>(\s*<td[\s\S]*?)<\/tr>/g)].map((match) =>
      [...match[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => text(cell[1])),
    );
    expect(rows.length).toBeGreaterThanOrEqual(13);
    for (const row of rows) {
      expect(row.length, row[0]).toBe(4);
      expect(row[3], `${row[0]} has an example value`).not.toBe("");
    }
  });
});

describe("no earlier configuration shapes in the docs", () => {
  test("tracked docs name no earlier key, shape or state file", () => {
    const patterns = [
      /variant\.instances/,
      /reservedPorts/,
      /\{\{\.\.\.\}\}/,
      /`run` key/,
      /former shape/,
      /variants\.local\.yaml/,
      /\.cache\/variants\/(?!\$\{slug\}\.(sqlite|db)|[\w-]+\.sqlite)/,
    ];
    const hits = trackedDocs().flatMap((file) => {
      const text = readFileSync(join(root, file), "utf8");
      return patterns.filter((pattern) => pattern.test(text)).map((pattern) => `${file}: ${pattern}`);
    });
    expect(hits).toEqual([]);
  });
});

describe("runtime page, watching and up", () => {
  const headings = () => headingsOf(page("guide/runtime.html")).filter((heading) => heading.level <= 3);

  test("Watching holds the interactive keys, reattaching and exit status", () => {
    const all = headings();
    const watching = all.findIndex((heading) => heading.text === "Watching");
    expect(all[watching]?.level).toBe(2);
    expect(all.slice(watching + 1, watching + 4).map((heading) => [heading.level, heading.text])).toEqual([
      [3, "Interactive keys"],
      [3, "Reattaching"],
      [3, "Exit status"],
    ]);
  });

  test("Up is a section of its own after Watching and before the environment", () => {
    const texts = headings()
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text);
    expect(texts.indexOf("Up")).toBe(texts.indexOf("Watching") + 1);
    expect(texts.indexOf("Environment through Mise")).toBe(texts.indexOf("Up") + 1);
  });
});

type RegistryArg = {
  name: string;
  description: string;
  type: "string" | "number" | "boolean" | "choice";
  required: boolean;
  short?: string;
  values?: readonly string[];
};
type RegistryCommand = {
  name: string;
  section: string;
  args: RegistryArg[];
  mcpFixed?: Record<string, unknown>;
};
const { commands } = (await import(new URL("./commands.ts", import.meta.resolve("variant-api/bundle")).href)) as {
  commands: RegistryCommand[];
};
const { CLI_ONLY_COMMANDS } = (await import(new URL("./commands/index.ts", import.meta.resolve("variant-cli/bundle")).href)) as {
  CLI_ONLY_COMMANDS: readonly string[];
};
const { describeCli } = (await import(new URL("./commands/completions.ts", import.meta.resolve("variant-cli/bundle")).href)) as {
  describeCli: () => { name: string; flags: { long?: string; short?: string; takesValue: boolean }[] }[];
};

/** Third-level headings under one second-level heading, stopping at the next `h2`. */
const h3ObjectsUnder = (html: string, group: string): { level: number; id: string; text: string }[] => {
  const all = headingsOf(html);
  const start = all.findIndex((heading) => heading.level === 2 && heading.text === group);
  if (start < 0) return [];
  const rest = all.slice(start + 1);
  const end = rest.findIndex((heading) => heading.level <= 2);
  return (end === -1 ? rest : rest.slice(0, end)).filter((heading) => heading.level === 3);
};
const h3Under = (html: string, group: string): string[] => h3ObjectsUnder(html, group).map((heading) => heading.text);

describe("mcp tools have a heading each", () => {
  const html = () => page("vscode/mcp.html");
  const toolHeadings = () => [
    ...h3ObjectsUnder(html(), "Basic commands"),
    ...h3ObjectsUnder(html(), "Lifecycle commands"),
  ];

  test("groups tools under Basic commands and Lifecycle commands, with no Available tools", () => {
    const pageHtml = html();
    const names = (section: string) =>
      commands.filter((command) => command.section === section).map((command) => `variant_${command.name}`);
    expect({
      availableTools: h3Under(pageHtml, "Available tools"),
      basic: h3Under(pageHtml, "Basic commands"),
      lifecycle: h3Under(pageHtml, "Lifecycle commands"),
    }).toEqual({
      availableTools: [],
      basic: names("basic"),
      lifecycle: names("lifecycle"),
    });
  });

  for (const command of commands) {
    test(`variant_${command.name} links to ${command.name} in Commands and lists the parameters it takes`, () => {
      const heading = toolHeadings().find((candidate) => candidate.text === `variant_${command.name}`);
      expect(heading, `heading variant_${command.name}`).toBeDefined();
      const section = sectionOf(html(), heading?.id ?? "");
      expect(linksOf(section, "vscode/mcp.html")).toContainEqual({ path: "/guide/commands", hash: `variant-${command.name}` });
      const offered = command.args.map((arg) => arg.name).filter((name) => !(name in (command.mcpFixed ?? {})));
      expect(firstCells(section)).toEqual(offered);
    });
  }

  test("Chat follows Lifecycle commands and variant_chat_phase links to the CLI page", () => {
    const pageHtml = html();
    const h2 = headingsOf(pageHtml).filter((heading) => heading.level === 2).map((heading) => heading.text);
    expect(h2.indexOf("Chat")).toBeGreaterThan(h2.indexOf("Lifecycle commands"));
    expect(h3Under(pageHtml, "Chat")).toEqual(["variant_chat_phase"]);
    const heading = h3ObjectsUnder(pageHtml, "Chat")[0];
    const section = sectionOf(pageHtml, heading?.id ?? "");
    const anchor = [...section.matchAll(/<a\b[^>]*href="([^"]*#variant-chat)"[^>]*>([\s\S]*?)<\/a>/g)][0];
    expect(cellText(anchor?.[2] ?? "")).toBe("variant chat");
    expect(linksOf(section, "vscode/mcp.html")).toContainEqual({ path: "/guide/cli", hash: "variant-chat" });
    expect(section).toContain("does not include");
    expect(section).toContain("CURSOR_CONVERSATION_ID");
    const table = tableNamed(section, "Parameter", "missing variant_chat_phase table");
    expectRows(table, ["Parameter", "Type", "Description"], [
      { name: "slug", typeText: "string", required: false },
      { name: "phase", typeText: "string", required: true },
      { name: "chatId", typeText: "string", required: true },
      { name: "title", typeText: "string", required: false },
    ]);
    const chatId = table.rows.find((row) => row.text[0] === "chatId");
    expect(chatId?.text[2]).toContain("printenv CURSOR_CONVERSATION_ID");
    expect(chatId?.text[2]).toContain("printenv CLAUDE_CODE_SESSION_ID");
    expect(chatId?.text[2]).toContain("unchanged");
    expect(chatId?.text[2]).toContain("does not include");
  });
});

const cellText = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

type DocTable = { header: string[]; rows: { html: string[]; text: string[] }[] };

/** Body tables of an HTML fragment. Header cells come from `th`; body rows from `td`. */
const tablesIn = (html: string): DocTable[] =>
  [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)].map((match) => {
    const table = match[1] ?? "";
    const header = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((cell) => cellText(cell[1] ?? ""));
    const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)]
      .map((row) => [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => cell[1] ?? ""))
      .filter((cells) => cells.length > 0)
      .map((cells) => ({ html: cells, text: cells.map(cellText) }));
    return { header, rows };
  });

const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const optionLabel = (arg: { name: string; short?: string }): string =>
  arg.short === undefined ? `--${kebab(arg.name)}` : `-${arg.short}, --${kebab(arg.name)}`;

const typeTextOf = (arg: { type: string; values?: readonly string[] }): string =>
  arg.type === "choice" ? (arg.values ?? []).join(" or ") : arg.type;

/** Flags `describeCli()` appends for every command, plus the global output and help flags. */
const SHARED_LONG = new Set(["json", "yaml", "log-level", "help", "version"]);
const ownCliFlags = (name: string): { long?: string; short?: string; takesValue: boolean }[] => {
  const command = describeCli().find((entry) => entry.name === name);
  if (!command) throw new Error(`describeCli has no ${name}`);
  return command.flags.filter(
    (flag) => flag.short !== "C" && flag.short !== "v" && (flag.long === undefined || !SHARED_LONG.has(flag.long)),
  );
};

const cliOptionLabel = (flag: { long?: string; short?: string }): string => {
  const long = flag.long === undefined ? "" : `--${flag.long}`;
  const short = flag.short === undefined ? "" : `-${flag.short}`;
  return short !== "" && long !== "" ? `${short}, ${long}` : long || short;
};

type ExpectedRow = { name: string; typeText: string; required: boolean; choice?: readonly string[] };

const tableNamed = (section: string, firstHeader: string, missing: string): DocTable => {
  const table = tablesIn(section).find((candidate) => candidate.header[0] === firstHeader);
  expect(table, missing).toBeDefined();
  if (!table) throw new Error(missing);
  return table;
};

/** Row order, type text, and the mandatory span. A mismatch names the option. */
const expectRows = (table: DocTable, header: string[], rows: ExpectedRow[]): void => {
  expect(table.header, rows[0]?.name).toEqual(header);
  expect(table.header, rows[0]?.name).not.toContain("Required");
  expect(
    table.rows.map((row) => row.text[0]),
    rows.map((row) => row.name).join(" "),
  ).toEqual(rows.map((row) => row.name));
  for (const [index, row] of rows.entries()) {
    const cell = table.rows[index];
    const raw = cell?.html[1] ?? "";
    expect(cellText(raw).replace(/ \*$/, ""), row.name).toBe(row.typeText);
    if (row.required) expect(raw, row.name).toContain('<span class="mandatory">*</span>');
    else expect(raw, row.name).not.toContain("mandatory");
    for (const value of row.choice ?? []) expect(raw, row.name).toContain(`<code>${value}</code>`);
  }
};

const registryRows = (command: RegistryCommand): ExpectedRow[] =>
  command.args.map((arg) => ({
    name: optionLabel(arg),
    typeText: typeTextOf(arg),
    required: arg.required,
    ...(arg.type === "choice" ? { choice: arg.values } : {}),
  }));

const mcpRows = (command: RegistryCommand): ExpectedRow[] =>
  command.args
    .filter((arg) => !(arg.name in (command.mcpFixed ?? {})))
    .map((arg) => ({
      name: arg.name,
      typeText: typeTextOf(arg),
      required: arg.required,
      ...(arg.type === "choice" ? { choice: arg.values } : {}),
    }));

describe("command options and MCP parameters share one table shape", () => {
  const opening = (path: string): string => {
    const body = bodyOf(page(path));
    return body.slice(0, body.search(/<h2\b/));
  };

  test("each page opening names the mandatory mark", () => {
    const mark = '<span class="mandatory">*</span>';
    expect(opening("vscode/mcp.html"), "Parameters").toContain(`Parameters marked ${mark} are mandatory.`);
    expect(opening("guide/commands.html"), "Options").toContain(`Options marked ${mark} are mandatory.`);
    expect(opening("guide/cli.html"), "Options").toContain(`Options marked ${mark} are mandatory.`);
  });

  test("the mandatory mark is orange in both shells", () => {
    const css = linkedStylesheet(page("guide/commands.html"), "guide/commands.html");
    expect(css).toMatch(/\.vp-doc \.mandatory[^{]*\{[^}]*#c2410c/);
    expect(css).toMatch(/\.dark \.vp-doc \.mandatory[^{]*\{[^}]*#fb923c/);
  });

  test("each command has an options table in argument order", () => {
    const html = page("guide/commands.html");
    for (const command of commands) {
      const heading = headingsOf(html).find((item) => item.level === 3 && item.text === `variant ${command.name}`);
      expect(heading, command.name).toBeDefined();
      const rows = registryRows(command);
      const table = tableNamed(
        sectionOf(html, heading?.id ?? ""),
        "Option",
        `missing Commands table for ${rows[0]?.name ?? command.name}`,
      );
      expectRows(table, ["Option", "Type", "Description"], rows);
    }
  });

  test("each tool parameter table follows args order, without a fixed argument or a global flag", () => {
    const html = page("vscode/mcp.html");
    const globals = ["-C", "--json", "--yaml", "--log-level", "-v", "--help", "--version"];
    for (const command of commands) {
      const heading = headingsOf(html).find((item) => item.level === 3 && item.text === `variant_${command.name}`);
      expect(heading, command.name).toBeDefined();
      const rows = mcpRows(command);
      const names = rows.map((row) => row.name);
      if (names.includes("slug") && names.includes("verbose")) {
        expect(names[0], command.name).toBe("slug");
        expect(names.at(-1), command.name).toBe("verbose");
      }
      const table = tableNamed(sectionOf(html, heading?.id ?? ""), "Parameter", `missing MCP table for ${names[0] ?? command.name}`);
      expectRows(table, ["Parameter", "Type", "Description"], rows);
      expect(table.rows.map((row) => row.text[0]).some((name) => globals.includes(name)), command.name).toBe(false);
    }
  });

  test("each CLI-only command lists its own flags and not global flags or positionals", () => {
    const html = page("guide/cli.html");
    for (const name of CLI_ONLY_COMMANDS) {
      const heading = headingsOf(html).find((item) => item.level === 3 && item.text === `variant ${name}`);
      expect(heading, name).toBeDefined();
      const rows: ExpectedRow[] = ownCliFlags(name).map((flag) => ({
        name: cliOptionLabel(flag),
        typeText: flag.takesValue ? "string" : "boolean",
        required: false,
      }));
      const table = tableNamed(
        sectionOf(html, heading?.id ?? ""),
        "Option",
        `missing CLI table for ${rows[0]?.name ?? name}`,
      );
      expectRows(table, ["Option", "Type", "Description"], rows);
      const labels = table.rows.map((row) => row.text[0]);
      for (const global of ["-C", "--json", "--yaml", "--log-level", "-v", "--help", "--version", "phase", "zsh", "bash", "fish"]) {
        expect(labels, name).not.toContain(global);
      }
    }
  });
});

describe("chat renamer configuration page and schema coverage", () => {
  const chat = () => headingsOf(page("chat-renamer/configuration.html"));

  test("every chatRenamer key and sub-key has a third-level heading of its full path", () => {
    const found = new Map(chat().map((heading) => [heading.text, heading.level]));
    expect(keyPaths("chatRenamer").filter((path) => found.get(path) !== 3)).toEqual([]);
  });

  test("the chatRenamer headings are in alphabetical order by full path", () => {
    const names = chat()
      .map((heading) => heading.text)
      .filter((text) => text.startsWith("chatRenamer."));
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual([...names].sort());
  });

  test("the page opens with Options and ends with the editor settings", () => {
    const sections = chat()
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text);
    expect(sections[0]).toBe("Options");
    expect(sections.at(-1)).toBe("Editor settings");
  });

  test("every property path of the variants.yaml schema has a heading on a configuration page", () => {
    const documented = new Set(
      [...headingsOf(page("guide/configuration.html")), ...chat()].map((heading) => heading.text),
    );
    const missing = ["db", "variant", "chatRenamer"].flatMap(keyPaths).filter((path) => !documented.has(path));
    expect(missing).toEqual([]);
  });
});

const builtPages = (): string[] =>
  (readdirSync(dist, { recursive: true }) as string[]).filter((file) => file.endsWith(".html")).sort();

describe("option tables keep the first column on one line", () => {
  const NAME_HEADERS = new Set(["Option", "Parameter", "Flag", "Variable"]);

  test("only Option, Parameter, Flag and Variable tables nowrap the first column", () => {
    const css = linkedStylesheet(page("guide/commands.html"), "guide/commands.html");
    const classes = [
      ...new Set(
        [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
          .filter((match) => match[2].replace(/\s+/g, "").includes("white-space:nowrap"))
          .flatMap((match) => match[1].split(","))
          .filter((selector) => selector.includes(":first-child"))
          .flatMap((selector) => [...selector.matchAll(/\.([a-z0-9_-]+)/g)].map((match) => match[1]))
          .filter((name) => name !== "vp-doc"),
      ),
    ];
    expect(classes, "stylesheet nowrap for a table's first column").not.toEqual([]);

    let named = 0;
    let other = 0;
    for (const file of builtPages()) {
      for (const match of page(file).matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/g)) {
        const header = cellText((match[2].match(/<th\b[^>]*>([\s\S]*?)<\/th>/) ?? [])[1] ?? "");
        if (header === "") continue;
        const classAttr = /\bclass="([^"]*)"/.exec(match[1])?.[1] ?? "";
        const marked = classes.some((name) => classAttr.split(/\s+/).includes(name));
        if (NAME_HEADERS.has(header)) {
          expect(marked, `${file} ${header}`).toBe(true);
          named += 1;
        } else {
          expect(marked, `${file} ${header}`).toBe(false);
          other += 1;
        }
      }
    }
    expect(named).toBeGreaterThan(0);
    expect(other).toBeGreaterThan(0);
  });
});

type BuiltLink = { from: string; href: string; file: string; hash: string };

/** Every internal anchor of every built page, resolved to the file it names: `from` is the page that holds it. */
const internalLinks = (): BuiltLink[] =>
  builtPages().flatMap((from) =>
    [...page(from).matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)]
      .map((match) => decodeEntities(match[1]))
      .filter((href) => !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href))
      .map((href) => {
        const url = new URL(href, `https://docs.test/${from}`);
        const path = decodeURIComponent(url.pathname.slice(1));
        const file = path.endsWith("/") || path === "" ? `${path}index.html` : /\.[a-z0-9]+$/i.test(path) ? path : `${path}.html`;
        return { from, href, file, hash: decodeURIComponent(url.hash.slice(1)) };
      }),
  );

describe("internal links resolve", () => {
  const links = () => internalLinks();

  test("every internal href of every built page names a file of the build", () => {
    const dead = links()
      .filter((link) => !existsSync(join(dist, link.file)))
      .map((link) => `${link.from}: ${link.href}`);
    expect(dead).toEqual([]);
  });

  test("the check sees the navigation and the sidebar", () => {
    const all = links();
    const nav = page("guide/installation.html");
    const navStart = nav.indexOf("VPNavBarMenu menu");
    expect(navStart).toBeGreaterThan(-1);
    const fromNav = all.filter((link) => link.from === "guide/installation.html");
    expect(fromNav.some((link) => nav.slice(navStart, nav.indexOf("VPNavBarAppearance")).includes(`href="${link.href}"`))).toBe(true);
    const sidebar = nav.slice(nav.indexOf('class="VPSidebar'), nav.indexOf('class="VPContent'));
    expect(sidebar).toContain("href=");
    expect(fromNav.some((link) => sidebar.includes(`href="${link.href}"`))).toBe(true);
    expect(fromNav.some((link) => link.file === "guide/commands.html")).toBe(true);
  });

  test("every fragment of an internal link is an id of the page it names", () => {
    const ids = new Map<string, Set<string>>();
    const idsOf = (file: string): Set<string> => {
      let found = ids.get(file);
      if (!found) {
        found = new Set([...page(file).matchAll(/\s(?:id|name)="([^"]*)"/g)].map((match) => match[1]));
        ids.set(file, found);
      }
      return found;
    };
    const dead = links()
      .filter((link) => link.hash !== "" && existsSync(join(dist, link.file)) && link.file.endsWith(".html"))
      .filter((link) => !idsOf(link.file).has(link.hash))
      .map((link) => `${link.from}: ${link.href}`);
    expect([...new Set(dead)]).toEqual([]);
  });
});

/** The document body of a built page, without the sidebar, navigation and footer. */
const bodyOf = (html: string): string => {
  const start = html.indexOf('class="vp-doc');
  const end = html.indexOf("VPDocFooter", start);
  return html.slice(start, end === -1 ? undefined : end);
};
const wordsIn = (html: string): number =>
  decodeEntities(html.replace(/<[^>]+>/g, " "))
    .split(/\s+/)
    .filter(Boolean).length;
const GUIDE = "guide/";

describe("pages link into the heading that explains the topic", () => {
  const linksFrom = (path: string, html = bodyOf(page(path))) => linksOf(html, path);
  const has = (links: { path: string; hash: string }[], path: string, hash?: string) =>
    links.some((link) => link.path === path && (hash === undefined || link.hash === hash));

  test("Getting Started links to the flow of steps, and Configuration's variant.steps section does too", () => {
    expect(has(linksFrom("index.html"), "/guide/overview", "flow-of-steps")).toBe(true);
    const section = sectionOf(page("guide/configuration.html"), "variant-steps");
    expect(has(linksOf(section, "guide/configuration.html"), "/guide/overview", "flow-of-steps")).toBe(true);
  });

  test("Commands links to Configuration headings, never to the top of the page", () => {
    const toConfiguration = linksFrom(`${GUIDE}commands.html`).filter((link) => link.path === "/guide/configuration");
    expect(toConfiguration.length).toBeGreaterThan(0);
    expect(toConfiguration.filter((link) => link.hash === "")).toEqual([]);
  });

  test("the Extension page links to Watching and Socket IPC links to Runtime", () => {
    expect(has(linksFrom("vscode/extension.html"), "/guide/runtime", "watching")).toBe(true);
    expect(has(linksFrom("vscode/socket-ipc.html"), "/guide/runtime")).toBe(true);
  });
});

describe("configuration keys are links", () => {
  const targets = (): Map<string, string> => {
    const found = new Map<string, string>();
    for (const [file, prefix] of [
      ["guide/configuration.html", "/guide/configuration"],
      ["chat-renamer/configuration.html", "/chat-renamer/configuration"],
    ] as const) {
      for (const heading of headingsOf(page(file))) {
        if (/^(db|variant|chatRenamer)\.\S+$/.test(heading.text)) found.set(heading.text, `${prefix}#${heading.id}`);
      }
    }
    return found;
  };

  /** The inline code of a built page body outside headings and fenced code: text, and the link it sits in. */
  const mentions = (path: string): { text: string; href: string | undefined }[] => {
    const html = bodyOf(page(path))
      .replace(/<pre[\s\S]*?<\/pre>/g, "")
      .replace(/<h[1-6][\s\S]*?<\/h[1-6]>/g, "");
    return [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((match) => {
      const before = html.slice(0, match.index);
      const anchor = /<a\b[^>]*?\shref="([^"]*)"[^>]*>\s*$/.exec(before);
      const closes = html.slice(match.index + match[0].length).startsWith("</a>");
      const href = anchor && closes ? new URL(decodeEntities(anchor[1]), `https://docs.test/${path}`) : undefined;
      return {
        text: decodeEntities(match[1].replace(/<[^>]+>/g, "")).trim(),
        href: href ? `${href.pathname.replace(/\.html$/, "")}${href.hash}` : undefined,
      };
    });
  };

  const docPages = () => builtPages().filter((file) => file !== "404.html");

  test("each mention of a key with a heading is the content of a link to that heading", () => {
    const keys = targets();
    expect(keys.size).toBeGreaterThan(40);
    const unlinked: string[] = [];
    for (const file of docPages()) {
      for (const mention of mentions(file)) {
        const target = keys.get(mention.text);
        if (target && mention.href !== target) unlinked.push(`${file}: ${mention.text} (${mention.href ?? "no link"})`);
      }
    }
    expect(unlinked).toEqual([]);
  });

  test("Overview, Runtime, Commands, Library and Extension each have a linked mention", () => {
    const keys = targets();
    for (const file of ["guide/overview", "guide/runtime", "guide/commands", "development/library", "vscode/extension"].map((name) => `${name}.html`)) {
      expect(
        mentions(file).filter((mention) => keys.has(mention.text) && mention.href === keys.get(mention.text)).length,
        file,
      ).toBeGreaterThan(0);
    }
  });

  test("the Chat Renamer overview links chatRenamer.trigger to the Chat Renamer configuration", () => {
    const trigger = mentions("chat-renamer/index.html").filter((mention) => mention.text === "chatRenamer.trigger");
    expect(trigger.length).toBeGreaterThan(0);
    expect(trigger.every((mention) => mention.href === "/chat-renamer/configuration#chatrenamer-trigger")).toBe(true);
  });
});

describe("overview steps are short and link to commands", () => {
  const overview = () => page("guide/overview.html");

  for (const command of ["create", "provision", "watch", "down", "deprovision", "implode"]) {
    test(`the ${command} step is a short explanation that ends with a link to its Commands section`, () => {
      const section = sectionOf(overview(), command);
      expect(section, "no list, table or fenced code").not.toMatch(/<(ul|ol|table|pre)\b|class="language-/);
      const paragraphs = [...section.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((match) => match[1]);
      const last = paragraphs.at(-1) ?? "";
      const sentence = `More details at Commands variant ${command}.`;
      expect(decodeEntities(last.replace(/<[^>]+>/g, "")).trim().endsWith(sentence), "ends the last paragraph").toBe(true);
      expect(linksOf(last.slice(last.lastIndexOf("More details at Commands")), "guide/overview.html")).toEqual([
        { path: "/guide/commands", hash: `variant-${command}` },
      ]);
      const explanation = [...paragraphs.slice(0, -1), last.slice(0, last.lastIndexOf("More details at Commands"))].join(" ");
      expect(wordsIn(explanation)).toBeLessThanOrEqual(60);
      expect(wordsIn(explanation)).toBeGreaterThan(0);
      expect(decodeEntities(explanation.replace(/<[^>]+>/g, ""))).not.toMatch(/(^|\s)--?[a-z]/);
    });
  }

  test("the seed step keeps its explanation and example, links its keys and has no Commands link", () => {
    const section = sectionOf(overview(), "seed");
    expect(section).toContain("language-yaml");
    expect(section).not.toContain("More details at");
    const links = linksOf(section, "guide/overview.html").map((link) => `${link.path}#${link.hash}`);
    expect(links).toContain("/guide/configuration#variant-steps");
  });

  test("Commands carries what the Overview dropped", () => {
    const core = page("guide/commands.html");
    for (const command of ["provision", "deprovision"]) {
      const links = linksOf(sectionOf(core, `variant-${command}`), "guide/commands.html").map((link) => `${link.path}#${link.hash}`);
      expect(links, command).toContain("/guide/configuration#variant-steps");
      expect(links, command).toContain("/guide/configuration#db-multi");
    }
    expect(decodeEntities(sectionOf(core, "variant-watch").replace(/<[^>]+>/g, ""))).toContain("--reprovision");
  });
});

describe("overview starts with Installation and ends with next steps", () => {
  const overview = () => page("guide/overview.html");
  const keyOf = (link: { path: string; hash: string }) => `${link.path}${link.hash === "" ? "" : `#${link.hash}`}`;

  test("Installation is a second-level section directly before Flow of Steps and links to the Installation page", () => {
    const headings = headingsOf(overview());
    const installation = headings.findIndex((heading) => heading.id === "installation");
    expect(headings[installation]).toMatchObject({ level: 2, text: "Installation" });
    expect(headings[installation + 1]).toMatchObject({ level: 2, id: "flow-of-steps" });
    expect(linksOf(sectionOf(overview(), "installation"), "guide/overview.html").map(keyOf)).toContain("/guide/installation");
  });

  test("the Flow of Steps begins with create", () => {
    const headings = headingsOf(overview());
    const flow = headings.findIndex((heading) => heading.id === "flow-of-steps");
    expect(headings.slice(flow + 1).find((heading) => heading.level === 3)?.id).toBe("create");
    const line = decodeEntities(sectionOf(overview(), "flow-of-steps").replace(/<[^>]+>/g, ""));
    expect(line).toMatch(/create\s*→\s*provision/);
    expect(line).not.toMatch(/Installation\s*→/);
  });

  test("Next steps is the last second-level section and is a list of links onward", () => {
    const h2 = headingsOf(overview()).filter((heading) => heading.level === 2);
    expect(h2.at(-1)).toMatchObject({ id: "next-steps", text: "Next steps" });
    const section = sectionOf(overview(), "next-steps");
    const links = linksOf(section, "guide/overview.html").map(keyOf);
    for (const target of [
      "/vscode/extension",
      "/guide/workspace",
      "/guide/configuration#variant-options",
      "/guide/cli",
      "/guide/commands",
      "/guide/runtime",
    ]) {
      expect(links, target).toContain(target);
    }
    expect(section, "a list").toMatch(/<ul\b/);
    expect([...section.matchAll(/<li\b/g)].length).toBeGreaterThanOrEqual(5);
  });
});

describe("custom steps on the Configuration page", () => {
  const configuration = () => page("guide/configuration.html");
  const text = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

  test("Custom Steps shows the migrations example and links the keys it names", () => {
    const section = sectionOf(configuration(), "custom-steps");
    expect(section).toContain("language-yaml");
    expect(text(section)).toMatch(/runAfter\s*:\s*seed/);
    const links = linksOf(section, "guide/configuration.html").map((link) => `${link.path}#${link.hash}`);
    expect(links).toContain("/guide/configuration#variant-steps-name-runbefore");
    expect(links).toContain("/guide/configuration#variant-steps-name-runafter");
  });

  test("Custom Steps says that steps around one anchor run in the order they are defined", () => {
    const section = text(sectionOf(configuration(), "custom-steps"));
    expect(section).toMatch(/several steps with the same .*run in the order .*written in .*variants\.yaml/i);
  });

  test("Custom Steps shows custom1 with runAfter: watch and what variant watch runs", () => {
    const section = sectionOf(configuration(), "custom-steps");
    expect(text(section)).toMatch(/custom1\s*:/);
    expect(text(section)).toMatch(/runAfter\s*:\s*watch/);
    expect(text(section)).toMatch(/create, provision, seed, watch, custom1/);
  });

  test("Custom multi-tenancy steps keep their example and link db.multi", () => {
    const section = sectionOf(configuration(), "custom-multi-tenancy-steps");
    expect(section).toContain("language-yaml");
    const links = linksOf(section, "guide/configuration.html").map((link) => `${link.path}#${link.hash}`);
    expect(links).toContain("/guide/configuration#db-multi");
    expect(links).toContain("/guide/configuration#db-multi-schemaprefix");
  });

  test("db.multi links to the Custom multi-tenancy steps of the same page", () => {
    const links = linksOf(sectionOf(configuration(), "db-multi"), "guide/configuration.html");
    expect(links).toContainEqual({ path: "/guide/configuration", hash: "custom-multi-tenancy-steps" });
  });

  test("the Overview no longer has the custom step sections", () => {
    const ids = headingsOf(page("guide/overview.html")).map((heading) => heading.id);
    expect(ids).not.toContain("custom-steps");
    expect(ids).not.toContain("custom-multi-tenancy-steps");
  });
});

describe("library page links into Commands and Configuration", () => {
  const library = () => page("development/library.html");

  test("shows createVariantClient code and links to Commands", () => {
    expect(bodyOf(library())).toContain("createVariantClient");
    expect(bodyOf(library())).toContain("language-");
    expect(linksOf(bodyOf(library()), "development/library.html").some((link) => link.path === "/guide/commands")).toBe(true);
  });

  test("its Configuration section is deep links and has no code block", () => {
    const section = sectionOf(library(), "configuration");
    expect(section).not.toMatch(/<pre\b|class="language-/);
    const links = linksOf(section, "development/library.html").map((link) => `${link.path}#${link.hash}`);
    for (const target of ["variant-watches", "variant-steps", "variant-mise"]) {
      expect(links).toContain(`/guide/configuration#${target}`);
    }
  });
});

describe("follow-up edits of the pages", () => {
  test("the MCP page has no Testing section", () => {
    expect(headingsOf(page("vscode/mcp.html")).map((heading) => heading.text)).not.toContain("Testing");
  });

  /** The `###` headings below a `##` heading of a built page, as text. */
  const below = (path: string, group: string): string[] => {
    const headings = headingsOf(page(path)).filter((heading) => heading.level <= 3);
    const start = headings.findIndex((heading) => heading.level === 2 && heading.text === group);
    expect(start, group).toBeGreaterThanOrEqual(0);
    const rest = headings.slice(start + 1);
    const end = rest.findIndex((heading) => heading.level === 2);
    return (end === -1 ? rest : rest.slice(0, end)).map((heading) => heading.text);
  };
  const names = (section: string) => commands.filter((command) => command.section === section).map((c) => c.name);
  // AIDEV-NOTE: the flow of steps, which the docs follow; the registry order differs (watch comes after deprovision)
  const lifecycleOrder = ["create", "provision", "up", "watch", "down", "deprovision", "implode"];

  test("Commands has Basic commands and Lifecycle commands, with the headings of each section tag", () => {
    const h2 = headingsOf(page("guide/commands.html")).filter((heading) => heading.level === 2);
    expect(h2.map((heading) => heading.text)).toEqual(["Basic commands", "Lifecycle commands"]);
    expect(below("guide/commands.html", "Basic commands")).toEqual(names("basic").map((name) => `variant ${name}`));
    expect(below("guide/commands.html", "Lifecycle commands")).toEqual(lifecycleOrder.map((name) => `variant ${name}`));
    expect([...lifecycleOrder].sort()).toEqual(names("lifecycle").sort());
  });

  test("a command heading is the command line in code and has the id variant-<name>", () => {
    const create = headingsOf(page("guide/commands.html")).find((heading) => heading.text === "variant create");
    expect(create?.id).toBe("variant-create");
    expect(page("guide/commands.html")).toMatch(/<h3 id="variant-create"[^>]*><code>variant create<\/code>/);
  });

  test("the Commands intro points to the CLI page for the commands only the CLI offers", () => {
    const body = bodyOf(page("guide/commands.html"));
    const intro = body.slice(0, body.search(/<h2 /));
    expect(linksOf(intro, "guide/commands.html").some((link) => link.path === "/guide/cli")).toBe(true);
  });

  test("the bootstrap section explains its steps and links to the Workspace page and to init", () => {
    const section = sectionOf(page("guide/commands.html"), "variant-bootstrap");
    const plain = decodeEntities(section.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    for (const word of ["git clone", "--root", "--abbr", "--symlinks", "--url", "--mise-trust", "mise.local.toml"]) {
      expect(plain, word).toContain(word);
    }
    const links = linksOf(section, "guide/commands.html").map((link) => `${link.path}#${link.hash}`);
    expect(links).toContain("/guide/workspace#starting-from-this-layout");
    expect(links.some((link) => link.endsWith("#variant-init"))).toBe(true);
  });

  test("the Workspace page offers variant bootstrap and links to it", () => {
    const section = sectionOf(page("guide/workspace.html"), "starting-from-this-layout");
    expect(decodeEntities(section.replace(/<[^>]+>/g, " "))).toMatch(/variant\s+bootstrap\s+--url/);
    expect(linksOf(section, "guide/workspace.html")).toContainEqual({ path: "/guide/commands", hash: "variant-bootstrap" });
  });

  test("the init section explains workspace migration and links to the Workspace page", () => {
    const section = sectionOf(page("guide/commands.html"), "variant-init");
    const plain = decodeEntities(section.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    for (const word of ["--bootstrap", "--symlinks", "--main-dir", "--mise-trust", "mise.local.toml"]) {
      expect(plain, word).toContain(word);
    }
    expect(plain).toContain("not renamed");
    expect(plain).toMatch(/\.specstory\b/);
    expect(plain).toMatch(/_ref\b/);
    expect(plain).toContain("_reference");
    expect(plain).toMatch(/starts with _v-/);
    expect(plain).toContain("linked git worktrees move next to");
    expect(plain).toContain("keep their names");
    expect(plain).toContain("locked");
    expect(plain).toContain("before anything moves");
    expect(linksOf(section, "guide/commands.html").map((link) => link.path)).toContain("/guide/workspace");
  });

  test("the Workspace page explains init --bootstrap and does not rename the open folder", () => {
    const section = sectionOf(page("guide/workspace.html"), "starting-from-this-layout");
    const plain = decodeEntities(section.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    expect(plain).toContain("variant init --bootstrap=yes");
    expect(plain).toContain("open folder is not renamed");
    expect(plain).toContain("linked git worktrees move next to");
    expect(linksOf(section, "guide/workspace.html")).toContainEqual({ path: "/guide/commands", hash: "variant-init" });
  });

  test("the variant_init section says layout includes linked worktrees", () => {
    const html = page("vscode/mcp.html");
    const heading = headingsOf(html).find((item) => item.text === "variant_init");
    const section = sectionOf(html, heading?.id ?? "");
    const paragraphs = [...section.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((match) =>
      decodeEntities(match[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " "),
    );
    const layout = paragraphs.find((paragraph) => paragraph.includes("layout"));

    expect(layout).toContain("linked worktrees");
  });

  test("the wrapup-done cell of the CLI chat table names the present and the quiet mark", () => {
    const html = sectionOf(page("guide/cli.html"), "variant-chat");
    const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((match) =>
      [...(match[1] ?? "").matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) =>
        decodeEntities((cell[1] ?? "").replace(/<[^>]+>/g, "")).trim(),
      ),
    );
    const row = rows.find((cells) => cells.includes("wrapup-done") || cells.some((cell) => cell.includes("wrapup-done")));
    expect(row, "wrapup-done row").toBeDefined();
    expect(row?.at(-1) ?? "").toContain("🎁");
    expect(row?.at(-1) ?? "").toContain("✔️");
    expect(row?.indexOf("wrapup-done") ?? -1).toBeGreaterThan(1);
  });

  test("the CLI page ends with the command lists, CLI-only commands and Global flags, and has no Slug section", () => {
    const h2 = headingsOf(page("guide/cli.html"))
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text);
    expect(h2.slice(-4)).toEqual(["Basic commands", "Lifecycle commands", "CLI-only commands", "Global flags"]);
    expect(h2).not.toContain("Slug");
    expect(h2).not.toContain("MCP server");
    expect(h2).not.toContain("Completions");
  });

  test("the Global flags table has a row for every global flag and keeps the hidden alias out", () => {
    const html = sectionOf(page("guide/cli.html"), "global-flags");
    const rows = new Map(
      [...html.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => [
        decodeEntities(match[1].replace(/<[^>]+>/g, "")).trim(),
        decodeEntities(match[2].replace(/<[^>]+>/g, "")).trim(),
      ]),
    );
    const flag = (start: string): string => {
      const key = [...rows.keys()].find((name) => name.startsWith(start));
      expect(key, start).toBeDefined();
      return rows.get(key as string) as string;
    };
    for (const start of ["-C", "-s", "--json", "--yaml", "--log-level", "-v", "--help", "--version"]) flag(start);
    expect([...rows.keys()].find((name) => name.startsWith("-s"))).toContain("--slug");
    expect(flag("-s")).toMatch(/ignore/i);
    expect(flag("-s")).toContain("worktree");
    const verbosity = [...rows.keys()].find((name) => name.startsWith("-v")) as string;
    expect(verbosity).toContain("-vv");
    expect(verbosity).toContain("-vvv");
    expect(flag("-v")).toMatch(/info.*debug.*trace/);
    expect(flag("--log-level")).not.toContain("warning");
  });

  test("the Global flags table has a --chat-phase row right after -s that names the phases and the failure rule", () => {
    const html = sectionOf(page("guide/cli.html"), "global-flags");
    const rows = [...html.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => ({
      name: decodeEntities(match[1].replace(/<[^>]+>/g, "")).trim(),
      text: decodeEntities(match[2].replace(/<[^>]+>/g, "")).trim(),
    }));
    const slug = rows.findIndex((row) => row.name.startsWith("-s"));
    const row = rows[slug + 1];
    expect(row?.name).toContain("--chat-phase");
    for (const phase of ["start", "start-done", "iterate", "iterate-done", "pipeline", "pipeline-done", "wrapup", "wrapup-done"]) {
      expect(row?.text, phase).toContain(phase);
    }
    expect(row?.text).toContain("worktree");
    expect(row?.text).toMatch(/fail/i);
    expect(row?.text).toContain("--json");
  });

  test("the options tables of the Commands page have no --chat-phase row", () => {
    const html = page("guide/commands.html");
    const first = [...html.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) =>
      decodeEntities(match[1].replace(/<[^>]+>/g, "")).trim(),
    );
    expect(first.length).toBeGreaterThan(0);
    expect(first.filter((name) => name.includes("--chat-phase"))).toEqual([]);
  });

  test("every example of the text of variant create shows maintree: under worktree:", () => {
    const examples = [...trackedDocs(), "README.md"]
      .filter((file) => file.endsWith(".md"))
      .flatMap((file) =>
        [...readFileSync(join(root, file), "utf8").matchAll(/^Created \S+\n(worktree: .*)\n(.*)$/gm)].map((match) => ({
          file,
          next: match[2],
        })),
      );
    expect(examples.length).toBeGreaterThanOrEqual(4);
    expect(examples.filter(({ next }) => !next.startsWith("maintree:"))).toEqual([]);
  });

  test("no documentation shows a slug as a positional argument", () => {
    const positional =
      /\bvariant (?:-\S+ +)*(create|provision|up|watch|down|deprovision|implode|status) +(?!-)(?!(?:a|the|and|or|in|is|to|for|when|with|that|it|as|on|of|also|still|only|from|but|has|does|no|every|one|stops|runs|your)\b)[a-z][\w-]*/;
    const hits = [...trackedDocs(), "README.md"]
      .filter((file) => file.endsWith(".md"))
      .flatMap((file) =>
        readFileSync(join(root, file), "utf8")
          .split("\n")
          .filter((line) => line.startsWith("variant ") || line.includes("`variant "))
          .filter((line) => positional.test(line.replace(/^.*?(?=variant )/, "")))
          .map((line) => `${file}: ${line.trim()}`),
      );
    expect(hits).toEqual([]);
  });

  test("the CLI-only commands are headings of the CLI page, not of the Commands page", () => {
    const cliOnly = below("guide/cli.html", "CLI-only commands");
    expect([...cliOnly].sort()).toEqual([...CLI_ONLY_COMMANDS].map((name) => `variant ${name}`).sort());
    const ids = headingsOf(page("guide/cli.html")).map((heading) => heading.id);
    for (const name of CLI_ONLY_COMMANDS) expect(ids).toContain(`variant-${name}`);
    const onCommands = headingsOf(page("guide/commands.html")).map((heading) => heading.text);
    for (const name of CLI_ONLY_COMMANDS) expect(onCommands).not.toContain(`variant ${name}`);
  });

  for (const [group, listed] of [
    ["basic-commands", names("basic")],
    ["lifecycle-commands", lifecycleOrder],
  ] as const) {
    test(`the CLI page ${group} is only deep links into Commands, in order`, () => {
      const section = sectionOf(page("guide/cli.html"), group);
      const body = section.slice(section.indexOf("</h2>"));
      expect(body, "only a list").not.toMatch(/<p>|<h[3-6]/);
      expect(linksOf(body, "guide/cli.html")).toEqual(
        listed.map((name) => ({ path: "/guide/commands", hash: `variant-${name}` })),
      );
      expect(
        [...body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((item) => decodeEntities(item[1].replace(/<[^>]+>/g, "")).trim()),
      ).toEqual(listed.map((name) => `variant ${name}`));
    });
  }

  test("a link to a command heading is the code of that heading", () => {
    const wrong: string[] = [];
    let seen = 0;
    for (const from of builtPages().filter((file) => file !== "404.html")) {
      // AIDEV-NOTE: the permalink of a heading is not a reference to it
      const body = bodyOf(page(from)).replace(/<a class="header-anchor"[^>]*>[\s\S]*?<\/a>/g, "");
      for (const match of body.matchAll(/<a\b[^>]*?\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const url = new URL(decodeEntities(match[1]), `https://docs.test/${from}`);
        const path = url.pathname.replace(/\.html$/, "");
        const hash = url.hash.slice(1);
        if (!["/guide/commands", "/guide/cli"].includes(path) || !hash.startsWith("variant-")) continue;
        const target = headingsOf(page(`${path.slice(1)}.html`)).find((heading) => heading.id === hash);
        if (!target) continue;
        seen += 1;
        const label = match[2].replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, "");
        if (!/^<code>[^<]*<\/code>$/.test(match[2].trim()) || decodeEntities(match[2].replace(/<[^>]+>/g, "")).trim() !== target.text) {
          wrong.push(`${from}: ${label} -> ${path}#${hash}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(wrong).toEqual([]);
  });

  test("no tracked doc or README links a bare command anchor", () => {
    const bare =
      /\bcommands#(bootstrap|init|config|create|list|status|provision|up|down|deprovision|watch|implode|ui|mcp|completions)\b|\bcli#(mcp-server|completions)\b/;
    const hits = [...trackedDocs(), "README.md"].filter((file) => file.endsWith(".md") && bare.test(readFileSync(join(root, file), "utf8")));
    expect(hits).toEqual([]);
  });

  test("the activationPatterns section lists the default patterns of chat-renamer-config", () => {
    const section = sectionOf(page("chat-renamer/configuration.html"), "chatrenamer-activationpatterns");
    const blocks = [...section.matchAll(/<pre[\s\S]*?<\/pre>/g)].map((match) => decodeEntities(match[0].replace(/<[^>]+>/g, "")));
    expect(blocks.length).toBeGreaterThan(0);
    const parsed = (globalThis as unknown as { Bun: { YAML: { parse: (text: string) => unknown } } }).Bun.YAML.parse(blocks[0]);
    expect(parsed).toEqual({ chatRenamer: { activationPatterns: [...DEFAULT_ACTIVATION_PATTERNS] } });
  });

  test("the Up section goes through create, provision and seed like watch and holds an info panel", () => {
    const up = sectionOf(page("guide/runtime.html"), "up");
    const text = decodeEntities(up.replace(/<[^>]+>/g, " "));
    for (const step of ["create", "provision", "seed"]) expect(text, step).toContain(step);
    expect(text).not.toMatch(/recreates the database/);
    expect(up).toMatch(/class="info custom-block"/);
    expect(up).toContain("not thoroughly tested");
  });
});

describe("README links into the documentation site", () => {
  const ids = (file: string) => new Set([...page(file).matchAll(/\s(?:id|name)="([^"]*)"/g)].map((match) => match[1]));

  test("every link to the site names a built page and, with a fragment, an id of it", () => {
    const dead: string[] = [];
    let seen = 0;
    for (const readme of READMES) {
      for (const link of readmeLinks(readFileSync(join(root, readme), "utf8"))) {
        if (!link.url.startsWith(SITE)) continue;
        seen++;
        const [path, hash] = decodeURIComponent(link.url.slice(SITE.length)).split("#");
        const file = path === "" || path.endsWith("/") ? `${path}index.html` : /\.[a-z0-9]+$/i.test(path) ? path : `${path}.html`;
        if (!existsSync(join(dist, file))) dead.push(`${readme}:${link.line} ${link.url}`);
        else if (hash && file.endsWith(".html") && !ids(file).has(hash)) dead.push(`${readme}:${link.line} ${link.url}`);
      }
    }
    expect(seen).toBeGreaterThan(8);
    expect(dead).toEqual([]);
  });
});

describe("the variants page layout", () => {
  const prose = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

  test("the Extension page names the panel panes, the live URL, the output channel and @ui", () => {
    const text = prose(bodyOf(page("vscode/extension.html")));

    expect(text).toContain("variants list");
    expect(text).toContain("content frame");
    expect(text).toContain("watch log");
    expect(text).toContain("shown only while that watch is running");
    expect(text).toContain("Variant Worktrees - <slug>");
    expect(text).toContain("removed when that variant is imploded");
    expect(text).toContain("ends with @ui");
  });

  test("the variant ui section names the favicon and the panes", () => {
    const text = prose(sectionOf(page("guide/cli.html"), "variant-ui"));

    expect(text).toContain("favicon");
    expect(text).toContain("variants list");
    expect(text).toContain("content frame");
    expect(text).toContain("watch log");
    expect(text).toContain("list header shows the product icon and the app version");
  });
});

// Specification: openspec/specs/docs/site/spec.md (Bun standalone slim size tables)
describe("bun standalone slim size tables", () => {
  const targets = ["linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64"];

  beforeAll(() => {
    const html = join(dist, "development/bun-standalone-slim.html");
    const source = join(root, "docs/development/bun-standalone-slim.md");
    if (existsSync(html) && statSync(html).mtimeMs >= statSync(source).mtimeMs) return;
    const built = spawnSync("task", ["docs:build"], { cwd: root, encoding: "utf8" });
    if (built.status !== 0) throw new Error(built.stderr || built.stdout);
  }, 180_000);

  test("shows two tables in one shape and drops the single-platform kilobyte table", () => {
    const html = page("development/bun-standalone-slim.html");
    const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/g)]
      .map((match) => match[0])
      .filter((table) => table.includes("Upstream Bun") && table.includes("bun-slim"));

    expect(tables).toHaveLength(2);
    for (const table of tables) {
      const indexes = targets.map((target) => table.indexOf(`>${target}<`));
      expect(indexes.every((index) => index >= 0)).toBe(true);
      expect([...indexes].sort((left, right) => left - right)).toEqual(indexes);
    }
    expect(html).not.toContain("Saved vs. default Bun");
    expect(html).toContain("https://github.com/jubr/bun-slim");
    expect(html).toContain("docs/slim/compiler.md");
    expect(html).toContain("docs/slim/bun-standalone.md");
    expect(html).toContain("docs/slim/bun-slim.md");
  });
});
