/**
 * Specification: openspec/specs/meta/release-artifacts/spec.md (Release executables use the published slim runtime)
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { miseBunVersion } from "./bun-slim.ts";

type Step = {
  id?: string;
  name?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  "continue-on-error"?: boolean;
};

type Job = {
  name?: string;
  needs?: string | string[];
  if?: string;
  permissions?: Record<string, string>;
  env?: Record<string, string>;
  "runs-on"?: string;
  uses?: string;
  with?: Record<string, unknown>;
  strategy?: { matrix?: { include?: { target: string }[] } };
  steps?: Step[];
};

type Release = {
  jobs?: Record<string, Job>;
};

const release = (): Release =>
  parse(readFileSync(join(import.meta.dir, "..", ".github", "workflows", "ci-release.yaml"), "utf8")) as Release;
const executables = (): Job | undefined => release().jobs?.executables;
const steps = (): Step[] => executables()?.steps ?? [];
const needsOf = (job: Job | undefined): string[] =>
  Array.isArray(job?.needs) ? job.needs : job?.needs ? [job.needs] : [];

describe("release workflow executables", () => {
  test("compiles one platform per job, all six, after the CI call and the version check", () => {
    const job = executables();
    const targets = job?.strategy?.matrix?.include?.map((entry) => entry.target);

    expect(targets).toEqual([
      "bun-linux-x64",
      "bun-linux-arm64",
      "bun-darwin-x64",
      "bun-darwin-arm64",
      "bun-windows-x64",
      "bun-windows-arm64",
    ]);
    expect(needsOf(job).sort()).toEqual(["ci", "version"]);
    expect(steps().map((step) => step.run)).toContain("task package:cli TARGET=${{ matrix.target }}");
    expect(steps().map((step) => step.run)).not.toContain("task package:cli:all");
  });

  test("keeps the release assets: both vsix, the executables and the checksums in release-assets", () => {
    const jobs = release().jobs ?? {};
    const gather = jobs.build;
    const text = JSON.stringify(gather?.steps);

    expect(needsOf(gather).sort()).toEqual(["executables", "vsix"]);
    expect(text).toContain("SHA256SUMS");
    expect(text).toContain("release-assets");
    expect(JSON.stringify(jobs.vsix?.steps)).toContain("task package:vsix");
    expect(needsOf(jobs.release)).toContain("build");
  });
});

describe("release workflow docs deploy", () => {
  const docs = (): Job | undefined => release().jobs?.docs;

  test("dispatches the docs workflow for the new tag, only after this run created the release", () => {
    const jobs = release().jobs ?? {};
    const dispatch = docs()?.steps?.find((step) => step.run?.includes("gh workflow run docs.yml"));

    expect(needsOf(docs()).sort()).toEqual(["release", "version"]);
    expect(docs()?.if).toBe(jobs.packslip?.if);
    expect(dispatch?.run).toContain('-f ref="v${VERSION}"');
    expect(docs()?.env?.VERSION).toBe("${{ needs.version.outputs.version }}");
    expect(docs()?.env?.GH_TOKEN).toBe("${{ github.token }}");
  });

  test("holds actions: write and nothing else, and does not fail the release run when the dispatch fails", () => {
    const dispatch = docs()?.steps?.find((step) => step.run?.includes("gh workflow run docs.yml"));

    expect(docs()?.permissions).toEqual({ actions: "write" });
    expect(dispatch?.["continue-on-error"]).toBe(true);
  });
});

describe("release workflow slim runtime", () => {
  const workflowsDirectory = join(import.meta.dir, "..", ".github", "workflows");

  test("lets task package:cli fetch the slim runtime: it gets the token, after mise and the install", () => {
    const all = steps();
    const compile = all.findIndex((step) => step.run?.startsWith("task package:cli"));

    expect(all[compile]?.env?.GH_TOKEN).toBe("${{ github.token }}");
    expect(compile).toBeGreaterThan(all.findIndex((step) => step.uses?.startsWith("jdx/mise-action")));
    expect(compile).toBeGreaterThan(all.findIndex((step) => step.run === "task install:ci"));
  });

  test("writes the size table of each executable to the step summary after the compile, without failing the job", () => {
    const all = steps();
    const compile = all.findIndex((step) => step.run?.startsWith("task package:cli"));
    const table = all.find((step) => step.run?.includes("bun scripts/runtime-sizes.ts"));

    expect(all.indexOf(table as Step)).toBeGreaterThan(compile);
    expect(table?.run).toContain("${{ matrix.target }}");
    expect(table?.run).toContain('>> "$GITHUB_STEP_SUMMARY"');
    expect(table?.env?.GH_TOKEN).toBe("${{ github.token }}");
    expect(table?.["continue-on-error"]).toBe(true);
  });

  test("has no fetch step and sets no runtime variable of its own", () => {
    expect(steps().some((step) => step.run?.includes("fetch-bun-slim"))).toBe(false);
    expect(JSON.stringify(release())).not.toContain("VARIANT_BUN_RUNTIME");
    expect(executables()?.strategy?.matrix?.include?.every((entry) => Object.keys(entry).join() === "target")).toBe(true);
  });

  test("compiles with the Bun that mise.toml pins exactly, the version the slim runtime is picked by", () => {
    expect(miseBunVersion(readFileSync(join(import.meta.dir, "..", "mise.toml"), "utf8"))).toMatch(/^\d+\.\d+\.\d+$/);
    expect(steps().some((step) => step.uses?.startsWith("jdx/mise-action"))).toBe(true);
    expect(steps().some((step) => step.uses?.startsWith("oven-sh/setup-bun"))).toBe(false);
  });

  test("does not build Bun itself or cache a runtime", () => {
    expect(readdirSync(workflowsDirectory)).not.toContain("bun-standalone.yaml");
    expect(JSON.stringify(release())).not.toContain("actions/cache");
    // AIDEV-NOTE: bun-standalone-slim.md is the page this job commits; the lookahead keeps a bun-standalone build out
    expect(JSON.stringify(release())).not.toMatch(/bun-standalone(?!-slim)/);
  });
});

describe("release workflow size tables", () => {
  const sizes = (): Job | undefined =>
    Object.values(release().jobs ?? {}).find((job) => job.steps?.some((step) => step.run?.includes("scripts/slim-variant-sizes.ts")));

  test("commits the two size tables only when this run publishes, before the tag exists", () => {
    const job = sizes();
    const publish = release().jobs?.release;
    const run = job?.steps?.find((step) => step.run?.includes("scripts/slim-variant-sizes.ts"))?.run ?? "";
    const create = publish?.steps?.find((step) => step.run?.includes("gh release create"));

    expect(job?.if).toBe(publish?.if);
    expect(needsOf(job)).toEqual(expect.arrayContaining(["executables", "version"]));
    expect(job?.permissions).toEqual({ contents: "write" });
    expect(needsOf(publish)).toContain("sizes");
    expect(run).toContain("scripts/slim-variant-sizes.ts");
    expect(run).toContain("git add -- docs/development/bun-standalone-slim.md README.md");
    expect(run).toContain("[skip ci]");
    expect(run).toContain("docs: size tables of");
    expect(run).toContain("github-actions[bot]");
    expect(run).toContain("git pull --rebase");
    expect(run).toContain("git diff --cached --quiet");
    expect(run).toContain("GITHUB_SHA");
    expect(run).not.toContain("git add -A");
    expect(run).not.toContain("git add .");
    expect(create?.run).toContain('gh release create "v${VERSION}" --target');
    expect(JSON.stringify(create)).toContain("needs.sizes.outputs.sha");
    expect(job?.steps?.some((step) => step.uses?.startsWith("actions/download-artifact") && String(step.with?.pattern ?? "").includes("runtime-"))).toBe(
      true,
    );
  });

  test("uploads each runtime record and still writes the kilobyte table to the step summary", () => {
    const upload = steps().find((step) => String(step.with?.path ?? "").includes("runtime-"));

    expect(upload?.uses).toBe("actions/upload-artifact@v7");
    expect(upload?.with?.["if-no-files-found"]).toBe("error");
    expect(steps().some((step) => step.run?.includes("bun scripts/runtime-sizes.ts"))).toBe(true);
  });
});
