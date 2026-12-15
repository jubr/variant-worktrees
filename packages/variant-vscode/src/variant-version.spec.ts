import { describe, expect, it } from "bun:test";
import {
  createVariantVersionCheck,
  isOlderVersion,
  minimumVariantVersion,
  type VariantVersionDeps,
} from "./variant-version.ts";

const MISE = "/opt/bin/mise";
const WORKSPACE = "/work/vw";
const TOOL = "packslip:jubr/variant-worktrees";

type Call = { binary: string; args: string[]; cwd: string };

/** Answers per command; a value that is an Error rejects. Anything not listed fails like a missing command. */
const harness = (
  answers: { version?: string | Error; ls?: string | Error; upgrade?: string | Error },
  overrides: Partial<VariantVersionDeps> = {},
) => {
  const calls: Call[] = [];
  const warnings: Array<{ message: string; buttons: string[] }> = [];
  const infos: string[] = [];
  const errors: string[] = [];
  const logs: Array<{ level: "info" | "error"; message: string; fields?: Record<string, unknown>; cause?: unknown }> =
    [];
  let press: string | undefined;
  const deps: VariantVersionDeps = {
    directory: WORKSPACE,
    minimum: "0.1.3",
    binary: () => MISE,
    run: async (binary, args, cwd) => {
      calls.push({ binary, args, cwd });
      const key = args[0] === "x" ? "version" : args[0] === "ls" ? "ls" : "upgrade";
      const answer = answers[key];
      if (answer === undefined) {
        throw new Error("command not found");
      }
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    },
    showWarning: async (message, ...buttons) => {
      warnings.push({ message, buttons });
      return press;
    },
    showInfo: async (message) => {
      infos.push(message);
    },
    showError: async (message) => {
      errors.push(message);
    },
    log: {
      info: (message, fields) => {
        logs.push({ level: "info", message, ...(fields ? { fields } : {}) });
      },
      error: (message, cause, fields) => {
        logs.push({ level: "error", message, cause, ...(fields ? { fields } : {}) });
      },
    },
    ...overrides,
  };
  return {
    check: createVariantVersionCheck(deps),
    calls,
    warnings,
    infos,
    errors,
    logs,
    pressButton: (label: string) => {
      press = label;
    },
  };
};

const OLD = "0.1.2 (2026-12-11)\nmacos-arm64, bun-slim-v1.4.5-3\n";

describe("isOlderVersion", () => {
  it("is true for a lower patch, minor or major", () => {
    expect(isOlderVersion("0.1.2", "0.1.3")).toBe(true);
    expect(isOlderVersion("0.0.9", "0.1.0")).toBe(true);
    expect(isOlderVersion("1.9.9", "2.0.0")).toBe(true);
  });

  it("is false for an equal or a higher version", () => {
    expect(isOlderVersion("0.1.3", "0.1.3")).toBe(false);
    expect(isOlderVersion("0.2.0", "0.1.3")).toBe(false);
  });

  it("compares the numbers and not the text", () => {
    expect(isOlderVersion("0.9.0", "0.10.0")).toBe(true);
    expect(isOlderVersion("0.10.0", "0.9.0")).toBe(false);
  });

  it("ignores a branch or build suffix", () => {
    expect(isOlderVersion("0.1.3-fix-ipc-sock-length-4-ab12", "0.1.3")).toBe(false);
    expect(isOlderVersion("0.1.2-feature-4-ab12", "0.1.3")).toBe(true);
  });
});

describe("minimumVariantVersion", () => {
  it("is a numeric major.minor.patch", () => {
    expect(minimumVariantVersion).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("variant version check", () => {
  it("warns once with both versions when the command is older", async () => {
    const { check, calls, warnings } = harness({ version: OLD, ls: "[]" });

    await check();

    expect(calls[0]).toEqual({ binary: MISE, args: ["x", "--", "variant", "--version"], cwd: WORKSPACE });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain("0.1.2");
    expect(warnings[0]?.message).toContain("0.1.3");
    expect(warnings[0]?.buttons).toEqual(["mise upgrade"]);
    expect(warnings[0]?.message).not.toContain("bleed");
  });

  it("shows nothing for a branch build of the minimum", async () => {
    const { check, warnings } = harness({ version: "0.1.3-fix-ipc-sock-length-4-ab12 (2026-12-14 10:00:00)\n" });
    await check();
    expect(warnings).toEqual([]);
  });

  it("shows nothing for a newer command", async () => {
    const { check, warnings } = harness({ version: "0.2.0 (2026-12-20)\n" });
    await check();
    expect(warnings).toEqual([]);
  });

  it("shows nothing and runs nothing when no Mise is found", async () => {
    const { check, calls, warnings } = harness({ version: OLD }, { binary: () => undefined });
    await check();
    expect(calls).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it("shows nothing when the Mise setting is not an executable", async () => {
    const { check, calls, warnings } = harness(
      { version: OLD },
      {
        binary: () => {
          throw new Error("variant.mise.binPath setting /nope is not an executable file");
        },
      },
    );
    await check();
    expect(calls).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it("shows nothing when Mise finds no variant command", async () => {
    const { check, warnings } = harness({ version: new Error("mise ERROR command not found: variant") });
    await check();
    expect(warnings).toEqual([]);
  });

  it("shows nothing when the output has no version", async () => {
    const { check, warnings } = harness({ version: "something else entirely\n" });
    await check();
    expect(warnings).toEqual([]);
  });

  it("shows at most one notification per activation", async () => {
    const { check, calls, warnings } = harness({ version: OLD, ls: "[]" });
    await check();
    await check();
    expect(warnings).toHaveLength(1);
    expect(calls.filter((call) => call.args[0] === "x")).toHaveLength(1);
  });

  it("says that a bleed build is active when Mise resolves the tool to bleed", async () => {
    const ls = JSON.stringify([{ version: "bleed", requested_version: "latest", active: true }]);
    const { check, calls, warnings } = harness({ version: OLD, ls });

    await check();

    expect(calls).toContainEqual({ binary: MISE, args: ["ls", "--current", "--json", TOOL], cwd: WORKSPACE });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain("bleed build is the active one");
    expect(warnings[0]?.message).toContain("does not replace it");
    expect(warnings[0]?.buttons).toEqual(["mise upgrade"]);
  });

  it("does not mention bleed for a release version or when Mise cannot say", async () => {
    const release = harness({ version: OLD, ls: JSON.stringify([{ version: "0.1.2" }]) });
    await release.check();
    expect(release.warnings[0]?.message).not.toContain("bleed");

    const unknown = harness({ version: OLD, ls: new Error("boom") });
    await unknown.check();
    expect(unknown.warnings).toHaveLength(1);
    expect(unknown.warnings[0]?.message).not.toContain("bleed");
  });

  it("runs mise upgrade in the workspace when the button is pressed and confirms it", async () => {
    const { check, calls, infos, errors, pressButton } = harness({ version: OLD, ls: "[]", upgrade: "" });
    pressButton("mise upgrade");

    await check();

    expect(calls).toContainEqual({
      binary: MISE,
      args: ["upgrade", "--bump", "--no-global", TOOL],
      cwd: WORKSPACE,
    });
    expect(infos).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it("shows the message of Mise when the upgrade fails", async () => {
    const { check, infos, errors, pressButton } = harness({
      version: OLD,
      ls: "[]",
      upgrade: new Error("mise ERROR no matching release"),
    });
    pressButton("mise upgrade");

    await check();

    expect(infos).toEqual([]);
    expect(errors).toEqual(["mise ERROR no matching release"]);
  });

  it("logs that the notification is shown, with both versions and the bleed state", async () => {
    const { check, logs } = harness({ version: OLD, ls: JSON.stringify([{ version: "bleed" }]) });

    await check();

    expect(logs).toEqual([
      {
        level: "info",
        message: "variant cli is older than the extension needs: showing the mise upgrade button",
        fields: { found: "0.1.2", minimum: "0.1.3", bleed: true },
      },
    ]);
  });

  it("logs the start and the result of the upgrade when the button is pressed", async () => {
    const { check, logs, pressButton } = harness({ version: OLD, ls: "[]", upgrade: "" });
    pressButton("mise upgrade");

    await check();

    expect(logs.slice(1)).toEqual([
      {
        level: "info",
        message: "mise upgrade started",
        fields: { directory: WORKSPACE, command: `mise upgrade --bump --no-global ${TOOL}` },
      },
      { level: "info", message: "mise upgrade succeeded", fields: { directory: WORKSPACE } },
    ]);
  });

  it("logs a failed upgrade as an error with the cause", async () => {
    const failure = new Error("mise ERROR no matching release");
    const { check, logs, pressButton } = harness({ version: OLD, ls: "[]", upgrade: failure });
    pressButton("mise upgrade");

    await check();

    expect(logs.at(-1)).toEqual({
      level: "error",
      message: "mise upgrade failed",
      cause: failure,
      fields: { directory: WORKSPACE },
    });
  });

  it("logs no start when the notification is dismissed", async () => {
    const { check, logs } = harness({ version: OLD, ls: "[]", upgrade: "" });
    await check();
    expect(logs.map((entry) => entry.message)).not.toContain("mise upgrade started");
  });

  it("runs no upgrade when the notification is dismissed", async () => {
    const { check, calls } = harness({ version: OLD, ls: "[]", upgrade: "" });
    await check();
    expect(calls.some((call) => call.args[0] === "upgrade")).toBe(false);
  });
});
