#!/usr/bin/env bun
/**
 * Rewrite the bun-slim and variant size tables in the docs page and the README from the current slim release.
 *
 * Specification: openspec/specs/meta/release-artifacts/spec.md (Release commits the slim and variant size tables)
 *
 * Usage: bun scripts/slim-variant-sizes.ts
 * Prints the selected `bun-slim-v<X.Y.Z>-<N>` tag. Reads `out/runtime-*.json` records of the executables just compiled.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type Gh,
  latestSlimRelease,
  miseBunVersion,
  releaseTags,
  SLIM_REPOSITORY,
  type SlimRelease,
} from "./bun-slim.ts";

export interface SlimTargetSizes {
  orig: number | null;
  alone: number;
  slim: number;
}

/** `bun-dist-standalone-slim-sizes.json`: byte sizes of the stripped runtimes, per target. */
export interface SlimSizesFile {
  targets: Record<string, SlimTargetSizes>;
}

/** One compiled executable: `out/runtime-<target>.json`. `tag` is set when the embedded runtime is a slim release. */
export interface RuntimeRecord {
  target: string;
  bytes: number;
  source: "external" | "slim" | "default";
  tag?: string;
}

const BUN_SLIM_START = "<!-- bun-slim-sizes:start -->";
const BUN_SLIM_END = "<!-- bun-slim-sizes:end -->";
const VARIANT_START = "<!-- variant-sizes:start -->";
const VARIANT_END = "<!-- variant-sizes:end -->";
const MIB = 1048576;
const SIZES_ASSET = "bun-dist-standalone-slim-sizes.json";

/** The newest `jubr/bun-slim` release of the Bun version `mise.toml` pins. */
export const selectedSlimRelease = (tags: string[], toml: string): SlimRelease => {
  const version = miseBunVersion(toml);
  const release = latestSlimRelease(tags, version);
  if (release === undefined) {
    throw new Error(`${SLIM_REPOSITORY} has no release for Bun ${version}`);
  }
  return release;
};

/** The first `| Target | Upstream Bun |` table in the release notes, unchanged. */
export const cutSizeTable = (notes: string): string => {
  const lines = notes.split("\n");
  const start = lines.findIndex((line) => line.startsWith("| Target | Upstream Bun |"));
  if (start < 0) {
    throw new Error("release notes have no size table");
  }
  const table: string[] = [];
  for (let index = start; index < lines.length; index++) {
    const line = lines[index] as string;
    if (!line.startsWith("|")) {
      break;
    }
    table.push(line);
  }
  if (table.length < 3) {
    throw new Error("release notes have no size table");
  }
  return table.join("\n");
};

const platformOf = (target: string): string => target.replace(/^bun-/, "");

const mib = (bytes: number): string => `${(bytes / MIB).toFixed(1)} MiB`;

const percent = (bytes: number, upstream: number): string => `${(((bytes - upstream) / upstream) * 100).toFixed(1)}%`;

const targetsOf = (table: string): string[] =>
  table
    .split("\n")
    .slice(2)
    .map((line) => /^\| ([^|]+?) \|/.exec(line)?.[1])
    .filter((target): target is string => target !== undefined);

const variantRow = (platform: string, sizes: SlimSizesFile, records: RuntimeRecord[], tag: string): string => {
  const record = records.find((entry) => platformOf(entry.target) === platform && entry.tag === tag);
  if (record === undefined) {
    return `| ${platform} | - | - | - | - | - |`;
  }
  const runtime = sizes.targets[platform];
  if (runtime === undefined || typeof runtime.slim !== "number" || typeof runtime.alone !== "number") {
    throw new Error(`${SIZES_ASSET} has no slim runtime for ${platform}`);
  }
  // AIDEV-NOTE: code bundle is the executable minus the slim runtime; each cell is that runtime plus the bundle
  const bundle = record.bytes - runtime.slim;
  const alone = runtime.alone + bundle;
  const slim = runtime.slim + bundle;
  if (typeof runtime.orig !== "number") {
    return `| ${platform} | - | ${mib(alone)} | - | ${mib(slim)} | - |`;
  }
  const upstream = runtime.orig + bundle;
  const cells = [platform, mib(upstream), mib(alone), percent(alone, upstream), mib(slim), percent(slim, upstream)];
  return `| ${cells.join(" | ")} |`;
};

const variantTable = (notesTable: string, sizes: SlimSizesFile, records: RuntimeRecord[], tag: string): string => {
  const [header, align] = notesTable.split("\n") as [string, string];
  const rows = targetsOf(notesTable).map((platform) => variantRow(platform, sizes, records, tag));
  return [header, align, ...rows].join("\n");
};

const releaseLink = (tag: string): string => `https://github.com/${SLIM_REPOSITORY}/releases/tag/${tag}`;

const runtimeBody = (tag: string, table: string): string =>
  [`**Latest build: [${tag}](${releaseLink(tag)})** (size of the stripped executable)`, "", table].join("\n");

const variantBody = (tag: string, table: string): string =>
  [`\`variant\` with [${tag}](${releaseLink(tag)}): the runtime plus the compiled program.`, "", table].join("\n");

const replacePair = (text: string, start: string, end: string, body: string): string => {
  const from = text.indexOf(start);
  const to = text.indexOf(end);
  if (from < 0 || to < from) {
    throw new Error(`missing marker pair ${start} / ${end}`);
  }
  return `${text.slice(0, from + start.length)}\n${body}\n${text.slice(to)}`;
};

/** Replace both marker regions. Throws, before returning, when the notes or a marker pair is unusable. */
export const applySizeTables = (input: {
  notes: string;
  sizes: SlimSizesFile;
  records: RuntimeRecord[];
  tag: string;
  documents: readonly string[];
}): string[] => {
  const notesTable = cutSizeTable(input.notes);
  const runtime = runtimeBody(input.tag, notesTable);
  const variant = variantBody(input.tag, variantTable(notesTable, input.sizes, input.records, input.tag));
  return input.documents.map((document) =>
    replacePair(replacePair(document, BUN_SLIM_START, BUN_SLIM_END, runtime), VARIANT_START, VARIANT_END, variant),
  );
};

/** Replace both regions in each file. A missing table or marker pair leaves every file untouched. */
export const writeSizeTables = (
  paths: readonly string[],
  input: { notes: string; sizes: SlimSizesFile; records: RuntimeRecord[]; tag: string },
): void => {
  const documents = paths.map((path) => readFileSync(path, "utf8"));
  const updated = applySizeTables({ ...input, documents });
  paths.forEach((path, index) => {
    writeFileSync(path, updated[index] as string);
  });
};

const ghCli: Gh = (args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const readSizes = (text: string): SlimSizesFile => {
  const parsed = JSON.parse(text) as SlimSizesFile;
  if (parsed.targets === undefined || typeof parsed.targets !== "object") {
    throw new Error(`${SIZES_ASSET} has no targets`);
  }
  return parsed;
};

const readRecords = (directory: string): RuntimeRecord[] => {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.name.startsWith("runtime-") && entry.name.endsWith(".json")) {
        found.push(path);
      }
    }
  };
  try {
    walk(directory);
  } catch (error) {
    throw new Error(`no runtime records in ${directory}`, { cause: error });
  }
  if (found.length === 0) {
    throw new Error(`no runtime records in ${directory}`);
  }
  return found.map((path) => JSON.parse(readFileSync(path, "utf8")) as RuntimeRecord);
};

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  const release = selectedSlimRelease(releaseTags(ghCli), readFileSync(join(root, "mise.toml"), "utf8"));
  const viewed = JSON.parse(ghCli(["release", "view", release.tag, "-R", SLIM_REPOSITORY, "--json", "body"])) as {
    body: string;
  };
  const notes = viewed.body;
  const directory = mkdtempSync(join(tmpdir(), "bun-slim-sizes-"));
  try {
    ghCli(["release", "download", release.tag, "-R", SLIM_REPOSITORY, "-p", SIZES_ASSET, "-D", directory, "--clobber"]);
    writeSizeTables([join(root, "docs/development/bun-standalone-slim.md"), join(root, "README.md")], {
      notes,
      sizes: readSizes(readFileSync(join(directory, SIZES_ASSET), "utf8")),
      records: readRecords(join(root, "out")),
      tag: release.tag,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  process.stdout.write(`${release.tag}\n`);
}
