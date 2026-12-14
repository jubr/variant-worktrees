import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import type { AwakeProcess } from "chat-renamer-api";

export type AwakeTimer = { cancel(): void };

export type ActivityWatch = {
  /** Reads once when polling is on. Returns whether any chat is in a turn. */
  sync(): Promise<boolean>;
  dispose(): void;
};

/**
 * Polls composer status about once a second. The grace delay lives in the caffeinate controller, not here.
 */
export const createActivityWatch = ({
  read,
  everyMs = 1000,
  schedule,
  shouldPoll,
  onActive,
  trace,
}: {
  /** A boolean, or the ids of the composers that count: active when the list is not empty. */
  read: () => Promise<boolean | readonly string[]>;
  everyMs?: number;
  schedule: (ms: number, run: () => void) => AwakeTimer;
  shouldPoll: () => boolean;
  /** Called with each sample, including a forced idle sample when polling stops. */
  onActive?: (active: boolean) => void;
  /** Trace when the poll stops, the read fails, or the sample flips. A steady sample is silent. Absent in tests. */
  trace?: (message: string, fields: Record<string, unknown>) => void;
}): ActivityWatch => {
  let timer: AwakeTimer | null = null;
  let stopped = false;
  let lastActive = false;

  const arm = (): void => {
    timer?.cancel();
    timer = null;
    if (stopped || !shouldPoll()) {
      return;
    }
    timer = schedule(everyMs, () => {
      void sync();
    });
  };

  const sync = async (): Promise<boolean> => {
    if (stopped) {
      timer?.cancel();
      timer = null;
      return false;
    }
    if (!shouldPoll()) {
      timer?.cancel();
      timer = null;
      // AIDEV-NOTE: a host with no Cursor input never polls, so only a poll that stops while active is traced.
      if (lastActive) {
        trace?.("activity", { active: false, reason: "poll off" });
      }
      lastActive = false;
      onActive?.(false);
      return false;
    }
    let active = false;
    let composers: readonly string[] | undefined;
    let failed = false;
    try {
      const sample = await read();
      composers = typeof sample === "boolean" ? undefined : sample;
      active = typeof sample === "boolean" ? sample : sample.length > 0;
    } catch (error) {
      failed = true;
      trace?.("activity", {
        active: false,
        reason: "read failed",
        detail: error instanceof Error ? error.message : String(error),
      });
    }
    if (stopped) {
      return false;
    }
    if (!shouldPoll()) {
      timer?.cancel();
      timer = null;
      if (lastActive) {
        trace?.("activity", { active: false, reason: "poll off" });
      }
      lastActive = false;
      onActive?.(false);
      return false;
    }
    if (active !== lastActive && !failed) {
      // AIDEV-NOTE: a flip is the only poll line. A steady sample writes nothing, so a stuck hold shows as one line naming its composers.
      trace?.(
        "activity",
        active ? { active, reason: "poll", ...(composers ? { composers } : {}) } : { active, reason: "poll" },
      );
    }
    lastActive = active;
    onActive?.(active);
    arm();
    return active;
  };

  return {
    sync,
    dispose: () => {
      stopped = true;
      timer?.cancel();
      timer = null;
    },
  };
};

/** `caffeinate` on macOS. Missing file means the platform cannot run it. */
export const caffeinateOnPath = (): boolean => existsSync("/usr/bin/caffeinate");

/**
 * Not detached, so dispose can signal the child. `argv[0]` is the program from `awake.cmd`.
 *
 * AIDEV-NOTE: a program that cannot be executed is an `error` event on Node and a synchronous throw on Bun. Both reach `once("error")`, so the controller sees one failed-start path.
 */
export const spawnCaffeinate = (argv: readonly string[]): AwakeProcess => {
  const [command, ...args] = argv;
  if (!command) {
    throw new Error("awake command is empty");
  }
  const errorListeners: Array<(error?: Error) => void> = [];
  const exitListeners: Array<(error?: Error) => void> = [];
  let child: ChildProcess | undefined;
  let failed = false;
  const fail = (error: unknown): void => {
    if (failed) {
      return;
    }
    failed = true;
    const cause = error instanceof Error ? error : new Error(String(error));
    for (const listener of errorListeners) {
      listener(cause);
    }
  };
  try {
    child = spawn(command, args, { stdio: "ignore" });
    child.once("error", fail);
    child.once("exit", () => {
      if (!failed) {
        for (const listener of exitListeners) {
          listener();
        }
      }
    });
  } catch (error) {
    // Listeners attach after this returns, so report on the next turn.
    queueMicrotask(() => fail(error));
  }
  return {
    pid: child?.pid ?? -1,
    kill: (signal = "SIGTERM") => child?.kill(signal) ?? false,
    once: (event, listener) => {
      (event === "error" ? errorListeners : exitListeners).push(listener);
    },
  };
};
