import { describe, expect, it } from "bun:test";

import { createActivityWatch, spawnCaffeinate } from "./awake-watch";

describe("createActivityWatch", () => {
  it("reports a generating session and stays quiet when polling is off", async () => {
    let polling = true;
    let generating = true;
    const reads: number[] = [];
    const timers: Array<{ run: () => void; cancelled: boolean }> = [];
    const watch = createActivityWatch({
      read: async () => {
        reads.push(1);
        return generating;
      },
      everyMs: 1000,
      shouldPoll: () => polling,
      schedule: (_ms, run) => {
        const timer = { run, cancelled: false };
        timers.push(timer);
        return {
          cancel: () => {
            timer.cancelled = true;
          },
        };
      },
    });

    expect(await watch.sync()).toBe(true);
    expect(reads).toHaveLength(1);
    expect(timers).toHaveLength(1);

    generating = false;
    timers[0]?.run();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reads).toHaveLength(2);

    polling = false;
    expect(await watch.sync()).toBe(false);
    expect(reads).toHaveLength(2);
    watch.dispose();
  });
});

// openspec/specs/chat-renamer/awake/spec.md
describe("createActivityWatch poll trace", () => {
  const watchOf = (samples: Array<boolean | readonly string[] | Error>) => {
    const traces: Array<{ message: string; fields: Record<string, unknown> }> = [];
    const seen: boolean[] = [];
    let index = 0;
    const watch = createActivityWatch({
      read: async () => {
        const sample = samples[Math.min(index, samples.length - 1)];
        index += 1;
        if (sample instanceof Error) {
          throw sample;
        }
        return sample as boolean | readonly string[];
      },
      schedule: () => ({ cancel: () => {} }),
      shouldPoll: () => true,
      onActive: (active) => seen.push(active),
      trace: (message, fields) => traces.push({ message, fields }),
    });
    return { watch, traces, seen };
  };

  it("traces a flip to active with the composer id and a flip back to idle, and nothing in between", async () => {
    const { watch, traces, seen } = watchOf([[], ["abc-1"], ["abc-1"], []]);

    for (let poll = 0; poll < 4; poll += 1) {
      await watch.sync();
    }

    expect(seen).toEqual([false, true, true, false]);
    expect(traces).toEqual([
      { message: "activity", fields: { active: true, reason: "poll", composers: ["abc-1"] } },
      { message: "activity", fields: { active: false, reason: "poll" } },
    ]);
    watch.dispose();
  });

  it("traces a boolean sample without composer ids", async () => {
    const { watch, traces } = watchOf([true, true, false]);

    await watch.sync();
    await watch.sync();
    await watch.sync();

    expect(traces).toEqual([
      { message: "activity", fields: { active: true, reason: "poll" } },
      { message: "activity", fields: { active: false, reason: "poll" } },
    ]);
    watch.dispose();
  });

  it("does not add a flip line to the read-failed line", async () => {
    const { watch, traces } = watchOf([["abc-1"], new Error("locked")]);

    await watch.sync();
    await watch.sync();

    expect(traces.map((trace) => trace.fields)).toEqual([
      { active: true, reason: "poll", composers: ["abc-1"] },
      { active: false, reason: "read failed", detail: "locked" },
    ]);
    watch.dispose();
  });
});

describe("spawnCaffeinate", () => {
  it("reports a program that cannot be executed through once('error') instead of throwing", async () => {
    const child = spawnCaffeinate(["/nonexistent/keep-awake", "--pid", "5151"]);

    const error = await new Promise<Error | undefined>((resolve) => child.once("error", resolve));

    expect(error?.message).toContain("/nonexistent/keep-awake");
  });

  it("reports a process that ends through once('exit')", async () => {
    const child = spawnCaffeinate([process.execPath, "-e", "process.exit(0)"]);

    await new Promise<void>((resolve) => child.once("exit", () => resolve()));

    expect(child.pid).toBeGreaterThan(0);
  });

  it("still throws for an empty command", () => {
    expect(() => spawnCaffeinate([])).toThrow("awake command is empty");
  });
});
