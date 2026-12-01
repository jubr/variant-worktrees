/**
 * Specification: openspec/specs/meta/release-artifacts/spec.md (Docs deploy on release)
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

type Step = {
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
};

type Job = {
  needs?: string | string[];
  environment?: { name?: string };
  steps?: Step[];
};

type Docs = {
  on?: Record<string, unknown> & {
    workflow_dispatch?: { inputs?: Record<string, { type?: string; required?: boolean }> };
  };
  permissions?: Record<string, string>;
  concurrency?: { group?: string; "cancel-in-progress"?: boolean };
  jobs?: Record<string, Job>;
};

const docs = (): Docs =>
  parse(readFileSync(join(import.meta.dir, "..", ".github", "workflows", "docs.yml"), "utf8")) as Docs;

describe("docs workflow", () => {
  test("starts only by manual dispatch, not on a push, a workflow run, or a release event", () => {
    const triggers = docs().on ?? {};

    expect(Object.keys(triggers)).toEqual(["workflow_dispatch"]);
  });

  test("takes an optional ref input and builds that ref, or the dispatched ref when it is empty", () => {
    const input = docs().on?.workflow_dispatch?.inputs?.ref;
    const checkout = docs().jobs?.build?.steps?.find((step) => step.uses?.startsWith("actions/checkout"));

    expect(input?.type).toBe("string");
    expect(input?.required).not.toBe(true);
    expect(checkout?.with?.ref).toBe("${{ inputs.ref }}");
  });

  test("keeps the pages concurrency group, the permissions, and the github-pages environment", () => {
    const file = docs();

    expect(file.concurrency).toEqual({ group: "pages", "cancel-in-progress": false });
    expect(file.permissions).toEqual({ contents: "read", pages: "write", "id-token": "write" });
    expect(file.jobs?.deploy?.needs).toBe("build");
    expect(file.jobs?.deploy?.environment?.name).toBe("github-pages");
  });
});
