/**
 * Specification: openspec/specs/meta/release-artifacts/spec.md (Release commits the slim and variant size tables)
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { selectedSlimRelease, writeSizeTables, type RuntimeRecord, type SlimSizesFile } from "./slim-variant-sizes.ts";

const TAG = "bun-slim-v1.4.5-3";
const LINK = `https://github.com/jubr/bun-slim/releases/tag/${TAG}`;

const TABLE = [
  "| Target | Upstream Bun | `bun-alone` | vs. upstream | `bun-slim` | vs. upstream |",
  "| --- | ---: | ---: | ---: | ---: | ---: |",
  "| linux-x64 | 102.7 MiB | 75.1 MiB | -26.9% | 58.0 MiB | -43.6% |",
  "| linux-arm64 | 102.7 MiB | 73.2 MiB | -28.7% | 55.6 MiB | -45.8% |",
  "| darwin-x64 | 93.3 MiB | 65.0 MiB | -30.4% | 47.8 MiB | -48.7% |",
  "| darwin-arm64 | 85.2 MiB | 55.7 MiB | -34.7% | 41.5 MiB | -51.3% |",
].join("\n");

const NOTES = `Size of the stripped executable.\n\n${TABLE}\n\nEach zip holds one executable.\n`;

const SIZES: SlimSizesFile = {
  targets: {
    "linux-x64": { orig: 209715200, alone: 157286400, slim: 104857600 },
  },
};

const slimLinux = (bytes = 115343360): RuntimeRecord => ({
  target: "bun-linux-x64",
  bytes,
  source: "slim",
  tag: TAG,
});

const withMarkers = (before: string, after: string): string =>
  [
    before,
    "<!-- bun-slim-sizes:start -->",
    "old runtime",
    "<!-- bun-slim-sizes:end -->",
    "",
    "<!-- variant-sizes:start -->",
    "old variant",
    "<!-- variant-sizes:end -->",
    after,
  ].join("\n");

const between = (text: string, start: string, end: string): string => {
  const from = text.indexOf(start);
  const to = text.indexOf(end);
  return text.slice(from, to + end.length);
};

const fill = (
  records: RuntimeRecord[],
  sizes: SlimSizesFile = SIZES,
): { page: string; readme: string } => {
  const directory = mkdtempSync(join("/tmp", "variant-sizes-"));
  const page = join(directory, "bun-standalone-slim.md");
  const readme = join(directory, "README.md");
  writeFileSync(page, withMarkers("# Page\n", "\npage tail\n"));
  writeFileSync(readme, withMarkers("# Readme\n", "\nreadme tail\n"));
  try {
    writeSizeTables([page, readme], { notes: NOTES, sizes, records, tag: TAG });
    return { page: readFileSync(page, "utf8"), readme: readFileSync(readme, "utf8") };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

describe("selected slim release", () => {
  test("picks the highest build of the Bun version mise.toml pins", () => {
    const release = selectedSlimRelease(
      ["bun-slim-v1.4.5-1", "bun-slim-v1.4.4-9", "bun-slim-v1.4.5-3", "not-a-tag"],
      'bun = "1.4.5"\n',
    );

    expect(release.tag).toBe(TAG);
  });
});

describe("size tables", () => {
  test("keeps the release-notes table character for character and names the release", () => {
    const { page, readme } = fill([slimLinux()]);
    const runtime = between(page, "<!-- bun-slim-sizes:start -->", "<!-- bun-slim-sizes:end -->");

    expect(runtime).toContain(TABLE);
    expect(runtime).toContain("65.0");
    expect(runtime).toContain("-26.9%");
    expect(runtime).toContain(LINK);
    expect(runtime).toBe(between(readme, "<!-- bun-slim-sizes:start -->", "<!-- bun-slim-sizes:end -->"));
    expect(page.startsWith("# Page\n")).toBe(true);
    expect(page.endsWith("\npage tail\n")).toBe(true);
    expect(readme.startsWith("# Readme\n")).toBe(true);
  });

  test("adds the code bundle to each runtime for a slim-embedded executable", () => {
    const { page, readme } = fill([slimLinux()]);
    const variant = between(page, "<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->");

    expect(variant).toContain("| linux-x64 | 210.0 MiB | 160.0 MiB | -23.8% | 110.0 MiB | -47.6% |");
    expect(variant).toContain(LINK);
    expect(variant).toContain("the runtime plus the compiled program");
    expect(variant.startsWith("<!-- variant-sizes:start -->")).toBe(true);
    const tableAt = variant.indexOf("| Target | Upstream Bun |");
    expect(variant.slice(tableAt, tableAt + TABLE.split("\n")[0].length + 1 + TABLE.split("\n")[1].length)).toBe(
      `${TABLE.split("\n")[0]}\n${TABLE.split("\n")[1]}`,
    );
    expect(variant).toBe(between(readme, "<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->"));
  });

  test("leaves the upstream cell and both percents as a dash when the release has no upstream size", () => {
    const sizes: SlimSizesFile = {
      targets: { "linux-x64": { orig: null, alone: 157286400, slim: 104857600 } },
    };

    const { page } = fill([slimLinux()], sizes);

    expect(between(page, "<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->")).toContain(
      "| linux-x64 | - | 160.0 MiB | - | 110.0 MiB | - |",
    );
  });

  test("dashes a target whose compile embedded the default runtime", () => {
    const { page } = fill([{ target: "bun-linux-x64", bytes: 115343360, source: "default" }]);

    expect(between(page, "<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->")).toContain(
      "| linux-x64 | - | - | - | - | - |",
    );
    expect(between(page, "<!-- bun-slim-sizes:start -->", "<!-- bun-slim-sizes:end -->")).toContain(TABLE);
  });

  test("dashes a target whose slim tag is not the selected release", () => {
    const { page } = fill([{ target: "bun-linux-x64", bytes: 115343360, source: "slim", tag: "bun-slim-v1.4.5-0" }]);

    expect(between(page, "<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->")).toContain(
      "| linux-x64 | - | - | - | - | - |",
    );
  });

  test("adds no row for a Windows executable", () => {
    const { page } = fill([
      slimLinux(),
      { target: "bun-windows-x64", bytes: 1, source: "slim", tag: TAG },
    ]);
    const variant = between(page, "<!-- variant-sizes:start -->", "<!-- variant-sizes:end -->");

    expect(variant).not.toContain("windows");
    expect(variant).toContain("| linux-x64 | 210.0 MiB | 160.0 MiB | -23.8% | 110.0 MiB | -47.6% |");
    expect(variant).toContain("| darwin-arm64 | - | - | - | - | - |");
  });

  test("fails when the release notes have no size table", () => {
    const directory = mkdtempSync(join("/tmp", "variant-sizes-"));
    const page = join(directory, "page.md");
    writeFileSync(page, withMarkers("page\n", "\n"));
    try {
      expect(() => writeSizeTables([page], { notes: "no table here\n", sizes: SIZES, records: [], tag: TAG })).toThrow(
        /size table/,
      );
      expect(readFileSync(page, "utf8")).toBe(withMarkers("page\n", "\n"));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("fails when a marker pair is missing and writes nothing", () => {
    const directory = mkdtempSync(join("/tmp", "variant-sizes-"));
    const page = join(directory, "page.md");
    const readme = join(directory, "README.md");
    const pageText = withMarkers("page\n", "\n");
    writeFileSync(page, pageText);
    writeFileSync(readme, "no markers\n");
    try {
      expect(() =>
        writeSizeTables([page, readme], { notes: NOTES, sizes: SIZES, records: [slimLinux()], tag: TAG }),
      ).toThrow(/marker/);
      expect(readFileSync(page, "utf8")).toBe(pageText);
      expect(readFileSync(readme, "utf8")).toBe("no markers\n");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
