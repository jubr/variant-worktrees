/**
 * Specification: openspec/specs/meta/spec-skills/spec.md
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

const skillText = (skill: string): string => readFileSync(join(root, ".agents", "skills", skill, "SKILL.md"), "utf8");

/** The numbered steps of a skill: each starts with `N. ` at the left margin and runs to the next one or heading. */
const stepsOf = (skill: string): string[] => {
  const lines = skillText(skill).split("\n");
  const steps: string[] = [];
  let inStep = false;
  for (const line of lines) {
    if (/^\d+\.\s/.test(line)) {
      steps.push(line);
      inStep = true;
    } else if (/^#/.test(line)) {
      inStep = false;
    } else if (inStep) {
      steps[steps.length - 1] += `\n${line}`;
    }
  }
  return steps;
};

/** The numbers at the start of the numbered steps, in order. */
const numbersOf = (skill: string): number[] =>
  skillText(skill)
    .split("\n")
    .flatMap((line) => {
      const match = /^(\d+)\.\s/.exec(line);
      return match?.[1] === undefined ? [] : [Number(match[1])];
    });

/** The text of the section `## Done when`, up to the next section. */
const doneWhenOf = (skill: string): string => {
  const text = skillText(skill);
  const start = text.indexOf("\n## Done when");
  expect(start, `${skill} has a Done when section`).toBeGreaterThanOrEqual(0);
  const rest = text.slice(start + 1);
  const next = rest.indexOf("\n## ", 1);
  return next === -1 ? rest : rest.slice(0, next);
};

const reporting = (phase: string): RegExp => new RegExp(`variant -s \\$slug chat phase ${phase}(?![-\\w])`);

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

/** The bullet of `Done when` that reports `phase`-done. */
const doneBulletOf = (skill: string, phase: string): string => {
  const bullets = doneWhenOf(skill)
    .split("\n")
    .filter((line) => reporting(`${phase}-done`).test(line));
  expect(bullets).toHaveLength(1);
  return bullets[0] as string;
};

/** The skill whose done report is a numbered step: it must come before the step that removes the state. */
const DONE_AS_STEP = "vw-spec-wrapup";

/** The report of `phase`-done: a bullet of `Done when`, or for `vw-spec-wrapup` a numbered step. */
const doneReportOf = (skill: string, phase: string): string => {
  const steps = stepsOf(skill);
  return skill === DONE_AS_STEP ? (steps[reportOf(steps, `${phase}-done`)] as string) : doneBulletOf(skill, phase);
};

const SKILLS = [
  ["vw-spec-start", "start"],
  ["vw-spec-iterate", "iterate"],
  ["vw-spec-pipeline", "pipeline"],
  ["vw-spec-wrapup", "wrapup"],
] as const;

/** The skills that report their own phase with a numbered `chat phase` step; `vw-spec-start` reports through `create`. */
const STEP_SKILLS = SKILLS.filter(([skill]) => skill !== "vw-spec-start");

describe("every spec skill", () => {
  test.each(STEP_SKILLS)(
    "%s reports its phase (%s) as a numbered step and its done phase under Done when",
    (skill, phase) => {
      const steps = stepsOf(skill);

      reportOf(steps, phase);
      if (skill === DONE_AS_STEP) {
        expect(doneWhenOf(skill)).not.toMatch(reporting(`${phase}-done`));
      } else {
        expect(steps.filter((step) => reporting(`${phase}-done`).test(step))).toEqual([]);
      }
      expect(doneReportOf(skill, phase)).toContain(`variant -s $slug chat phase ${phase}-done`);
    },
  );

  test("vw-spec-start reports start through --chat-phase=start on create and start-done under Done when", () => {
    const steps = stepsOf("vw-spec-start");
    const create = steps[indexOf(steps, "variant -s $slug create")] as string;

    expect(create).toContain("--chat-phase=start");
    expect(steps.filter((step) => reporting("start").test(step))).toEqual([]);
    expect(steps.filter((step) => /chat phase start(?![-\w])/.test(step))).toEqual([]);
    expect(doneReportOf("vw-spec-start", "start")).toContain("variant -s $slug chat phase start-done");
  });

  test.each(SKILLS)("%s numbers its steps one after the other", (skill) => {
    const numbers = numbersOf(skill);

    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  });

  test.each(STEP_SKILLS)("%s reports its phase (%s) and its done phase fire-n-forget", (skill, phase) => {
    const steps = stepsOf(skill);

    expect(steps[reportOf(steps, phase)]).toContain("fire-n-forget, no chat output");
    expect(doneReportOf(skill, phase)).toContain("` fire-n-forget, no chat output");
  });

  test("vw-spec-start reports start-done fire-n-forget", () => {
    expect(doneReportOf("vw-spec-start", "start")).toContain("` fire-n-forget, no chat output");
  });

  test.each(STEP_SKILLS)("%s names the variant by slug and never passes a chat id", (skill, phase) => {
    const steps = stepsOf(skill);
    const reports = [steps[reportOf(steps, phase)] as string, doneReportOf(skill, phase)];

    expect(reports[0]).toContain(`variant -s $slug chat phase ${phase}`);
    expect(reports[1]).toContain(`variant -s $slug chat phase ${phase}-done`);
    for (const report of reports) {
      expect(report).not.toContain("--chat-id");
    }
  });

  test("vw-spec-start names the variant by slug and never passes a chat id", () => {
    const steps = stepsOf("vw-spec-start");
    const reports = [steps[indexOf(steps, "variant -s $slug create")] as string, doneReportOf("vw-spec-start", "start")];

    expect(reports[1]).toContain("variant -s $slug chat phase start-done");
    for (const report of reports) {
      expect(report).not.toContain("--chat-id");
    }
  });
});

describe("vw-spec-start", () => {
  const steps = stepsOf("vw-spec-start");

  test("creates the variant before it proposes anything, reporting start through the same command", () => {
    const create = indexOf(steps, "variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start");

    expect(create).toBeLessThan(indexOf(steps, "openspec-propose"));
  });

  test("runs create from the main tree through ai-exec, and no discovery first", () => {
    const create = steps[indexOf(steps, "--chat-phase=start")] as string;

    expect(create).toContain(
      'cd $workspace/$main && eval "$(mise hook-env -s bash)"; ai-exec variant -s $slug create --pull-ff --mise-install=bg --chat-phase=start',
    );
    expect(create).toMatch(/no discovery/);
    expect(create).toContain("maintree:");
    expect(create).toContain("worktree:");
  });

  test("reports start-done once the change artifacts are committed", () => {
    const done = doneWhenOf("vw-spec-start");

    expect(done.indexOf("committed")).toBeGreaterThanOrEqual(0);
    expect(done.indexOf("committed")).toBeLessThan(done.indexOf("variant -s $slug chat phase start-done"));
    expect(indexOf(steps, /Conventional Commit/, "the commit of the change")).toBeGreaterThanOrEqual(0);
  });
});

describe("vw-spec-iterate", () => {
  const steps = stepsOf("vw-spec-iterate");

  test("reports iterate before it commits or implements anything", () => {
    expect(reportOf(steps, "iterate")).toBeLessThan(indexOf(steps, "openspec-apply-change"));
    expect(reportOf(steps, "iterate")).toBeLessThan(indexOf(steps, /commit/i, "a commit"));
  });

  test("reports iterate-done after check:full has succeeded", () => {
    const done = doneWhenOf("vw-spec-iterate");

    expect(done.indexOf("`task check:full`")).toBeGreaterThanOrEqual(0);
    expect(done.indexOf("`task check:full`")).toBeLessThan(done.indexOf("variant -s $slug chat phase iterate-done"));
  });
});

describe("vw-spec-pipeline", () => {
  const steps = stepsOf("vw-spec-pipeline");

  test("reports pipeline before it pushes", () => {
    expect(reportOf(steps, "pipeline")).toBeLessThan(indexOf(steps, "git push"));
  });

  test("reports pipeline-done only when the checks of the pull request succeeded", () => {
    const done = doneWhenOf("vw-spec-pipeline");

    expect(done).toContain("success");
    expect(done.indexOf("success")).toBeLessThan(done.indexOf("variant -s $slug chat phase pipeline-done"));
  });
});

describe("vw-spec-wrapup", () => {
  const steps = stepsOf("vw-spec-wrapup");

  test("reports wrapup before it stops the watch", () => {
    expect(reportOf(steps, "wrapup")).toBeLessThan(indexOf(steps, "variant -s $slug down"));
  });

  test("reports wrapup-done before variant implode, which removes the state", () => {
    expect(reportOf(steps, "wrapup-done")).toBeLessThan(indexOf(steps, "variant -s $slug implode"));
    expect(reportOf(steps, "wrapup-done")).toBeGreaterThan(indexOf(steps, "--ff-only"));
  });
});

describe("the shell prefix agents run", () => {
  const documents = [
    "AGENTS.md",
    "CONTRIBUTING.md",
    ...readdirSync(join(root, ".agents", "skills")).map((skill) => `.agents/skills/${skill}/SKILL.md`),
  ].filter((file) => {
    try {
      readFileSync(join(root, file), "utf8");
      return true;
    } catch {
      return false;
    }
  });

  test("gives the prefix and the definition of ai-exec in AGENTS.md, writing the command and its exit status to stderr", () => {
    const text = readFileSync(join(root, "AGENTS.md"), "utf8");
    const start = text.indexOf('cd path/to/folder && eval "$(mise hook-env -s bash)"; ai-exec() {');
    const definition = start === -1 ? "" : text.slice(start, text.indexOf("```", start));

    expect(start, "the prefix is followed by the definition of ai-exec").toBeGreaterThanOrEqual(0);
    expect(definition).not.toContain("set -x");
    expect(definition).toContain('echo -e "\\n〉${@}" >&2');
    expect(definition).toContain('eval "${@}"');
    expect(definition).toMatch(/echo "[^"]*\$\?[^"]*" >&2/);
  });

  test("tells agents in AGENTS.md to run commands as ai-exec, and in another directory with mise -C", () => {
    const text = readFileSync(join(root, "AGENTS.md"), "utf8");

    expect(text).toContain("`ai-exec cmd args`");
    expect(text).toContain("`mise -C path/to/folder x -- cmd`");
  });

  test.each(["start", "iterate", "pipeline", "wrapup"])("vw-spec-%s runs commands through ai-exec", (skill) => {
    expect(skillText(`vw-spec-${skill}`)).toContain("`ai-exec cmd args`");
  });

  test.each(["start", "iterate", "pipeline", "wrapup"])(
    "vw-spec-%s defines ai-exec once and never cds, evals or redefines after that",
    (skill) => {
      const text = skillText(`vw-spec-${skill}`);

      expect(text).toContain("define `ai-exec` once");
      expect(text).toContain("only `ai-exec cmd args`");
      expect(text).toContain("Never `cd`/`eval`/redefine");
    },
  );

  test("tells agents in AGENTS.md to define ai-exec once and then only run ai-exec", () => {
    const text = readFileSync(join(root, "AGENTS.md"), "utf8");

    expect(text).toContain("define `ai-exec` once");
    expect(text).toContain("only `ai-exec cmd args`");
    expect(text).toContain("Never `cd`/`eval`/redefine");
  });

  test("warns in AGENTS.md that set -x in the main shell dumps unintended shell definition output", () => {
    const text = readFileSync(join(root, "AGENTS.md"), "utf8");

    expect(text).toContain("`set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output");
  });

  test.each(["start", "iterate", "pipeline", "wrapup"])(
    "vw-spec-%s warns that set -x in the main shell dumps unintended shell definition output",
    (skill) => {
      expect(skillText(`vw-spec-${skill}`)).toContain(
        "`set -x` in main shell (unprotected by subshell) WILL result in many lines of unintended shell definition output",
      );
    },
  );

  test.each(documents)("%s never traces inside the substitution or the eval string", (file) => {
    const text = readFileSync(join(root, file), "utf8");

    expect(text).not.toContain("hook-env -s bash; set -x)");
    expect(text).not.toContain('hook-env -s bash); set -x"');
    for (const match of text.matchAll(/hook-env -s bash/g)) {
      expect(text.slice(match.index + match[0].length, match.index + match[0].length + 2), file).toBe(')"');
      expect(text.slice(match.index + match[0].length, match.index + match[0].length + 12), file).not.toStartWith(
        ')"; set -x',
      );
    }
  });
});
