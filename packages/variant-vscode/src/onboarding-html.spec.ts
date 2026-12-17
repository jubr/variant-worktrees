import { describe, expect, it } from "bun:test";
import { buildOnboardingHtml, prefixProblem } from "./onboarding-html.ts";

/** Specification: onboarding (Onboarding command and dialog) */

const page = (hasConfig = false) =>
  buildOnboardingHtml({
    nonce: "N0NCE",
    cspSource: "vscode-webview-resource:",
    iconUri: "vscode-resource:/media/icon-128.png",
    hasConfig,
  });

describe("buildOnboardingHtml", () => {
  it("allows scripts and styles only with the nonce and loads nothing from outside", () => {
    const html = page();
    const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'nonce-N0NCE'");
    expect(policy).toContain("style-src 'nonce-N0NCE'");
    expect(policy).toContain("img-src vscode-webview-resource:");
    expect(policy).not.toMatch(/https?:/);
    expect(html).not.toMatch(/<script(?![^>]*nonce="N0NCE")/);
    expect(html).not.toMatch(/<style(?![^>]*nonce="N0NCE")/);
    expect(html).not.toMatch(/\ssrc="https?:/);
  });

  it("shows the intro, the icon, the prefix, three checked checkboxes and the buttons", () => {
    const html = page();

    expect(html).toContain("Initialize into workspace");
    expect(html).not.toContain("Initialize Variant");
    expect(html).toContain('<img class="icon" src="vscode-resource:/media/icon-128.png"');
    expect(html).toMatch(/<input id="prefix" type="text" value="_v-"/);
    expect(html).toContain("Write variants.yaml with autodetected values");
    expect(html).toContain('Add <span id="pattern">_v-*</span> to .gitignore');
    expect(html).toContain("Add variant-cli to mise.toml");
    expect(html.match(/type="checkbox"[^>]* checked/g)).toHaveLength(3);
    expect(html).toContain(">Cancel</button>");
    expect(html).toContain(">Initialize</button>");
    expect(html).not.toContain(">Init</button>");
    expect(html).toMatch(/\.buttons \{[^}]*justify-content: flex-end/);
  });

  it("keeps Prefix inside a collapsed Advanced disclosure immediately above the buttons", () => {
    const html = page();
    const summary = html.indexOf("<summary>Advanced</summary>");
    const prefix = html.indexOf('id="prefix"');
    const advancedEnd = html.indexOf("</details>", summary);
    const problem = html.indexOf('id="problem"');
    const buttons = html.indexOf('class="buttons"');

    expect(html).not.toContain("<details open");
    expect(prefix).toBeGreaterThan(summary);
    expect(advancedEnd).toBeGreaterThan(prefix);
    expect(advancedEnd).toBeLessThan(buttons);
    expect(problem).toBeGreaterThan(-1);
    expect(problem).toBeLessThan(summary);
  });

  it("puts the icon at the top right of a narrow single column", () => {
    const html = page();

    expect(html).toMatch(/header \{[^}]*justify-content: space-between/);
    expect(html).toMatch(/main \{[^}]*flex-direction: column/);
    expect(html).toMatch(/\.icon \{[^}]*width: 40px/);
    expect(html).toMatch(/\.icon \{[^}]*height: 40px/);
  });

  it("uses the editor theme variables for its colors", () => {
    expect(page()).toContain("var(--vscode-foreground)");
    expect(page()).toContain("var(--vscode-button-background)");
  });

  it("unchecks and disables the first checkbox when a variants.yaml exists, and says why", () => {
    const html = page(true);

    expect(html).toMatch(/<input id="file" type="checkbox" disabled \/>/);
    expect(html.match(/type="checkbox"[^>]* checked/g)).toHaveLength(2);
    expect(html).toContain("already has a variants.yaml");
    expect(html).not.toMatch(/id="file-note"[^>]*hidden/);
  });

  it("hides the note about an existing variants.yaml otherwise", () => {
    expect(page()).toMatch(/id="file-note"[^>]*hidden/);
  });

  it("names only ports when nothing was detected", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      detection: { abbr: "w", baseBranch: null, watches: [] },
    });

    expect(html).toContain(
      "Variant Worktrees gives every git worktree its own ports. This sets up this workspace from what it detects.",
    );
  });

  it("says database and watches without naming them", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      detection: {
        abbr: "w",
        baseBranch: "main",
        database: "postgres",
        watches: [
          { key: "fe", kind: "vite" },
          { key: "be", kind: "nestjs" },
        ],
      },
    });

    expect(html).toContain(
      "Variant Worktrees gives every git worktree its own database, watches, and ports. This sets up this workspace from what it detects.",
    );
  });

  it("says watches and no database when only watches were detected", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      detection: { abbr: "w", baseBranch: null, watches: [{ key: "web" }] },
    });

    expect(html).toContain(
      "Variant Worktrees gives every git worktree its own watches and ports. This sets up this workspace from what it detects.",
    );
  });

  it("says database and no watches when only a database was detected", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      detection: { abbr: "w", baseBranch: null, database: "sqlite", watches: [] },
    });

    expect(html).toContain(
      "Variant Worktrees gives every git worktree its own database and ports. This sets up this workspace from what it detects.",
    );
  });

  it("shows the failure in Detected values and keeps the ports intro", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      detection: { failure: "mise is untrusted" },
    });

    expect(html).toContain(
      "Variant Worktrees gives every git worktree its own ports. This sets up this workspace from what it detects.",
    );
    expect(html).toContain("mise is untrusted");
    expect(html).not.toContain("Abbreviation:");
  });

  it("lists detected values under the variants.yaml checkbox, collapsed", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: true,
      detection: {
        abbr: "w",
        baseBranch: "main",
        database: "postgres",
        watches: [{ key: "fe", kind: "vite" }],
      },
    });
    const checkbox = html.indexOf('id="file"');
    const note = html.indexOf('id="file-note"');
    const summary = html.indexOf("<summary>Detected values</summary>");
    const gitignore = html.indexOf('id="gitignore"');

    expect(html).not.toContain("<details open");
    expect(note).toBeGreaterThan(checkbox);
    expect(summary).toBeGreaterThan(note);
    expect(gitignore).toBeGreaterThan(summary);
    expect(html).toContain("Abbreviation: w");
    expect(html).toContain("Prefix: _v-");
    expect(html).toContain("Branch: main");
    expect(html).toContain("Database: postgres");
    expect(html).toContain("Watch: fe (vite)");
    expect(html).not.toContain("password");
  });

  it("omits the database line when none was detected", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      detection: { abbr: "w", baseBranch: null, watches: [{ key: "web" }] },
    });

    expect(html).toContain("Watch: web");
    expect(html).not.toContain("Database:");
    expect(html).not.toContain("Branch:");
  });

  it("puts Prefix and its input on one row", () => {
    const html = page();

    expect(html).toMatch(/label\.field \{[^}]*flex-direction: row/);
    expect(html).toMatch(/label\.field input\[type=text\] \{[^}]*flex: 1/);
  });

  it("has the messages of the dialog in its script", () => {
    const html = page();

    for (const type of ["cancel", "init", "trust", "failed", "config"]) {
      expect(html).toContain(`"${type}"`);
    }
  });

  it("puts an unchecked migrate checkbox first, then variants.yaml, variant-cli, and .gitignore", () => {
    const html = page();
    const migrate = html.indexOf("Migrate to ");
    const file = html.indexOf("Write variants.yaml with autodetected values");
    const cli = html.indexOf("Add variant-cli to mise.toml");
    const gitignore = html.indexOf('Add <span id="pattern">_v-*</span> to .gitignore');

    expect(migrate).toBeGreaterThan(-1);
    expect(file).toBeGreaterThan(migrate);
    expect(cli).toBeGreaterThan(file);
    expect(gitignore).toBeGreaterThan(cli);
    expect(html).toMatch(/<input id="migrate" type="checkbox"(?! checked)/);
    expect(html).toContain('href="https://jubr.github.io/variant-worktrees/guide/workspace"');
    expect(html).toContain(">workspace</a>");
    expect(html.match(/type="checkbox"[^>]* checked/g)).toHaveLength(3);
  });

  it("hides the layout rows and lines each label with its control", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      migrate: { symlinks: "AGENTS.md,CONTRIBUTING.md", mainDir: "shop-api" },
    });
    const block = html.indexOf('id="migrate-options"');
    const file = html.indexOf('id="file"');

    expect(html).toMatch(/id="migrate-options"[^>]*hidden/);
    expect(block).toBeGreaterThan(html.indexOf('id="migrate"'));
    expect(block).toBeLessThan(file);
    expect(html).toMatch(/#migrate-options \{[^}]*(margin-left|padding-left)/);
    expect(html).toContain('id="symlinks" type="text" value="AGENTS.md,CONTRIBUTING.md"');
    expect(html).toContain('id="main-dir" type="text" value="shop-api"');
    expect(html).toContain("Moves this checkout into shop-api and leaves this folder in place.");
    expect(html).toMatch(/id="symlinks"[\s\S]*label class="field"/);
    expect(html).toContain("don't trust");
    expect(html).toMatch(/id="mise-trust-no"[^>]*checked/);
    expect(html).not.toMatch(/id="mise-trust-yes"[^>]*checked/);
  });

  it("keeps a one-sentence note when no linked worktree exists", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      migrate: { symlinks: "", mainDir: "shop-api" },
    });

    expect(html).toContain("Moves this checkout into shop-api and leaves this folder in place.");
    expect(html).toMatch(
      /id="migrate-note"[^>]*>Moves this checkout into shop-api and leaves this folder in place\.<\/p>/,
    );
    expect(html).not.toMatch(/id="migrate-note"[^>]*>[^<]*Existing git worktrees/);
  });

  it("names linked worktrees in the note and rewrites both sentences from main-dir", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      migrate: { symlinks: "", mainDir: "shop-api", linked: true },
    });
    const body = /<script nonce="N0NCE">([\s\S]*)<\/script>/.exec(html)?.[1] ?? "";
    const rule = /const noteOf = \(value, linked\) => \{[\s\S]*?\n {2}\};/.exec(body)?.[0] ?? "";
    const noteOf = new Function(`${rule}\nreturn noteOf;`)() as (value: string, linked: boolean) => string;

    expect(html).toContain(
      "Moves this checkout into shop-api and leaves this folder in place. Existing git worktrees move next to shop-api and keep their names.",
    );
    expect(noteOf("api", true)).toBe(
      "Moves this checkout into api and leaves this folder in place. Existing git worktrees move next to api and keep their names.",
    );
    expect(noteOf("shop-api", false)).toBe("Moves this checkout into shop-api and leaves this folder in place.");
  });

  it("disables migrate and shows why the folder cannot move", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      migrate: {
        reason: "Migrate to workspace layout needs a git checkout at this folder.",
        symlinks: "",
        mainDir: "var-work",
      },
    });

    expect(html).toMatch(/<input id="migrate" type="checkbox" disabled/);
    expect(html).toContain("Migrate to workspace layout needs a git checkout at this folder.");
    expect(html).toMatch(/id="migrate-options"[^>]*hidden/);
  });

  it("keeps migrate enabled when the derived directory exists and names that path", () => {
    const html = buildOnboardingHtml({
      nonce: "N0NCE",
      cspSource: "vscode-webview-resource:",
      iconUri: "vscode-resource:/media/icon-128.png",
      hasConfig: false,
      migrate: { symlinks: "AGENTS.md", mainDir: "shop-api", occupied: "/work/var-work/shop-api" },
    });

    expect(html).not.toMatch(/<input id="migrate" type="checkbox" disabled/);
    expect(html).toContain("Cannot migrate: /work/var-work/shop-api already exists.");
  });

  it("posts the workspace URL without navigating, and sends the layout fields when checked", () => {
    const html = page();

    expect(html).toContain('"open"');
    expect(html).toContain("preventDefault");
    expect(html).toContain("bootstrap");
    expect(html).toContain("mainDir");
    expect(html).toContain("miseTrust");
  });
});

describe("prefixProblem", () => {
  it("accepts a prefix with a connector", () => {
    expect(prefixProblem("_v-")).toBeUndefined();
    expect(prefixProblem("wt-")).toBeUndefined();
  });

  it("rejects an empty prefix and a path separator, giving the reason", () => {
    expect(prefixProblem("")).toMatch(/empty/);
    expect(prefixProblem("a/b")).toMatch(/path separator/);
    expect(prefixProblem("a\\b")).toMatch(/path separator/);
  });
});

describe("the page script", () => {
  const script = (): string => /<script nonce="N0NCE">([\s\S]*)<\/script>/.exec(page())?.[1] ?? "";

  it("is valid JavaScript", () => {
    expect(() => new Function(script())).not.toThrow();
  });

  it("rewrites the detected prefix line as the field changes", () => {
    const rule = /const prefixLine = \(value\) => \{[\s\S]*?\n {2}\};/.exec(script())?.[0] ?? "";
    const prefixLine = new Function(`${rule}\nreturn prefixLine;`)() as (value: string) => string;

    expect(prefixLine("wt-")).toBe("Prefix: wt-");
    expect(prefixLine("_v-")).toBe("Prefix: _v-");
  });

  it("applies the same prefix rule as the host", () => {
    const rule = /const problemOf = \(value\) => \{[\s\S]*?\n {2}\};/.exec(script())?.[0] ?? "";
    const problemOf = new Function(`${rule}\nreturn problemOf;`)() as (value: string) => string | undefined;

    for (const value of ["", "_v-", "a/b", "a\\b", "wt-"]) {
      expect(problemOf(value)).toBe(prefixProblem(value));
    }
  });
});
