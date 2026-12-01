/**
 * Specification: openspec/specs/meta/spec-skills/spec.md
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

/** The numbered steps of a skill: each starts with `N. ` at the left margin and runs to the next one or heading. */
const stepsOf = (skill: string): string[] => {
  const lines = readFileSync(join(root, ".agents", "skills", skill, "SKILL.md"), "utf8").split("\n");
  const steps: string[] = [];
  for (const line of lines) {
    if (/^\d+\.\s/.test(line)) {
      steps.push(line);
    } else if (/^#/.test(line)) {
      steps.push("");
    } else if (steps.length > 0) {
      steps[steps.length - 1] += `\n${line}`;
    }
  }
  return steps.filter((step) => step !== "");
};

const reporting = (phase: string): RegExp => new RegExp(`variant chat phase ${phase}(?![-\\w])`);

/** The index of the only step that reports `phase`. */
const reportOf = (steps: string[], phase: string): number => {
  const found = steps.flatMap((step, index) => (reporting(phase).test(step) ? [index] : []));
  expect(found).toHaveLength(1);
  return found[0] as number;
};

const indexOf = (steps: string[], needle: string | RegExp, label = String(needle)): number => {
  const index = steps.findIndex((step) => (typeof needle === "string" ? step.includes(needle) : needle.test(step)));
  expect(index, `a step with ${label}`).toBeGreaterThanOrEqual(0);
  return index;
};

const SKILLS = [
  ["vw-spec-start", "start"],
  ["vw-spec-iterate", "iterate"],
  ["vw-spec-pipeline", "pipeline"],
  ["vw-spec-wrapup", "wrapup"],
] as const;

describe("every spec skill", () => {
  test.each(SKILLS)("%s reports %s and %s-done as numbered steps", (skill, phase) => {
    const steps = stepsOf(skill);

    const started = reportOf(steps, phase);
    const done = reportOf(steps, `${phase}-done`);

    expect(started).toBeLessThan(done);
  });

  test.each(SKILLS)("%s says to continue and to mention it when the report fails", (skill, phase) => {
    const steps = stepsOf(skill);

    for (const name of [phase, `${phase}-done`]) {
      const step = steps[reportOf(steps, name)] as string;
      expect(step).toMatch(/fails/i);
      expect(step).toMatch(/continue/i);
      expect(step).toMatch(/chat/i);
    }
  });

  test.each(SKILLS)("%s names the variant by slug and never passes a chat id", (skill, phase) => {
    const steps = stepsOf(skill);

    for (const name of [phase, `${phase}-done`]) {
      const step = steps[reportOf(steps, name)] as string;
      expect(step).toContain(`variant chat phase ${name} -s $slug`);
      expect(step).not.toContain("--chat-id");
    }
  });
});

describe("vw-spec-start", () => {
  const steps = stepsOf("vw-spec-start");

  test("reports start once the worktree exists, before it proposes anything", () => {
    const start = reportOf(steps, "start");

    expect(start).toBeGreaterThan(indexOf(steps, "variant create"));
    expect(start).toBeLessThan(indexOf(steps, "openspec-propose"));
  });

  test("reports start-done after the commit of the change artifacts", () => {
    expect(reportOf(steps, "start-done")).toBeGreaterThan(indexOf(steps, /\*\*Commit the change\.\*\*/, "Commit the change"));
  });
});

describe("vw-spec-iterate", () => {
  const steps = stepsOf("vw-spec-iterate");

  test("reports iterate before it commits or implements anything", () => {
    expect(reportOf(steps, "iterate")).toBeLessThan(indexOf(steps, "Follow `openspec-apply-change`"));
    expect(reportOf(steps, "iterate")).toBeLessThan(indexOf(steps, "is not commited"));
  });

  test("reports iterate-done after the step that runs task check:full", () => {
    const gate = indexOf(steps, "task check:full");

    expect(gate).not.toBe(reportOf(steps, "iterate-done"));
    expect(reportOf(steps, "iterate-done")).toBeGreaterThan(gate);
  });
});

describe("vw-spec-pipeline", () => {
  const steps = stepsOf("vw-spec-pipeline");

  test("reports pipeline before it pushes", () => {
    expect(reportOf(steps, "pipeline")).toBeLessThan(indexOf(steps, "git push"));
  });

  test("reports pipeline-done after the checks of the pull request succeed", () => {
    expect(reportOf(steps, "pipeline-done")).toBeGreaterThan(indexOf(steps, "Repeat until overall result is **success**"));
  });
});

describe("vw-spec-wrapup", () => {
  const steps = stepsOf("vw-spec-wrapup");

  test("reports wrapup before it stops the watch", () => {
    expect(reportOf(steps, "wrapup")).toBeLessThan(indexOf(steps, "**Stop watch.**"));
  });

  test("reports wrapup-done before variant implode, which removes the state", () => {
    const implode = indexOf(steps, "**Implode the worktree**");

    expect(reportOf(steps, "wrapup-done")).toBeLessThan(implode);
    expect(reportOf(steps, "wrapup-done")).toBeGreaterThan(indexOf(steps, "**Fast-forward the main checkout**"));
  });
});
