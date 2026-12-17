import { readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { BunPlugin } from "bun";

/**
 * The editor panel rewrites only HTML `src` and `href`. An image path inside the script stays a relative URL and the
 * header draws a broken image. Imports from the script become data URLs. The HTML favicon links stay files.
 */
const inlineIcons: BunPlugin = {
  name: "inline-icons",
  setup(build) {
    build.onResolve({ filter: /\.(png|svg)$/ }, (args) => {
      if (!args.importer || args.importer.endsWith(".html") || args.namespace === "icon-data") {
        return undefined;
      }
      const path = args.path.startsWith(".") ? resolve(dirname(args.importer), args.path) : args.path;
      return { path, namespace: "icon-data" };
    });
    build.onLoad({ filter: /.*/, namespace: "icon-data" }, (args) => {
      const bytes = readFileSync(args.path);
      const mime = args.path.endsWith(".svg") ? "image/svg+xml" : "image/png";
      return {
        contents: `export default ${JSON.stringify(`data:${mime};base64,${bytes.toString("base64")}`)};`,
        loader: "js",
      };
    });
  },
};

/** Bundles `src/index.html` with its script, styles and the codicon font into a static directory. */
export const buildApp = async (outdir: string): Promise<void> => {
  const result = await Bun.build({
    entrypoints: [join(import.meta.dir, "../src/index.html")],
    outdir,
    target: "browser",
    minify: true,
    sourcemap: "none",
    plugins: [inlineIcons],
  });
  if (!result.success) {
    throw new Error(result.logs.map((log) => log.message).join("\n"));
  }
};

if (import.meta.main) {
  const outdir = join(import.meta.dir, "../dist");
  rmSync(outdir, { recursive: true, force: true });
  await buildApp(outdir);
}
