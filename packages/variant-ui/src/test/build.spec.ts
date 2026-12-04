import { describe, expect, it } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { buildApp } from "../../scripts/build.js";

describe("the app build", () => {
  it("produces a static index.html with its script and styles", async () => {
    const outdir = mkdtempSync(join("/tmp", "variant-ui-build-"));
    try {
      await buildApp(outdir);

      const files = readdirSync(outdir);
      const html = readFileSync(join(outdir, "index.html"), "utf8");
      expect(files.some((file) => file.endsWith(".js"))).toBe(true);
      expect(files.some((file) => file.endsWith(".css"))).toBe(true);
      expect(html).toContain('id="root"');
      expect(html).toMatch(/<script[^>]+src="\.\/[^"]+\.js"/);
    } finally {
      rmSync(outdir, { recursive: true, force: true });
    }
  });

  it("embeds the product icon in the script and still links the favicon files", async () => {
    const outdir = mkdtempSync(join("/tmp", "variant-ui-build-"));
    try {
      await buildApp(outdir);

      const png = readFileSync(new URL("../favicon-32.png", import.meta.url));
      const script = readdirSync(outdir)
        .filter((file) => file.endsWith(".js"))
        .map((file) => readFileSync(join(outdir, file), "utf8"))
        .join("\n");
      expect(script).toContain(`data:image/png;base64,${png.toString("base64")}`);
      expect(script).not.toContain('"./favicon-32.png"');

      const html = readFileSync(join(outdir, "index.html"), "utf8");
      const href = /href="\.\/(favicon-32-[^"]+\.png)"/.exec(html);
      expect(href).not.toBeNull();
      expect(readFileSync(join(outdir, href?.[1] ?? "")).equals(png)).toBe(true);
    } finally {
      rmSync(outdir, { recursive: true, force: true });
    }
  });
});
