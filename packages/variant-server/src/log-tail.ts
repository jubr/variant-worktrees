import { closeSync, openSync, readSync, statSync } from "node:fs";

export const DEFAULT_TAIL_LINES = 200;
export const MAX_TAIL_LINES = 2000;

/** The `lines` query: a positive integer, at most 2000; anything else is the default of 200. */
export const linesFrom = (value: string | null): number => {
  const lines = value !== null && /^\d+$/.test(value) ? Number(value) : 0;
  return lines < 1 ? DEFAULT_TAIL_LINES : Math.min(lines, MAX_TAIL_LINES);
};

/** How much of the end of a log is read: enough for the most lines of a normal log without reading a huge file whole. */
const WINDOW_BYTES = 4 * 1024 * 1024;

/**
 * Sends the current tail, at most the last 2000 lines, then each later addition. A file that shrinks is read again
 * from the start. Stops when `signal` aborts.
 */
export const followFile = (path: string, send: (text: string) => void, signal: AbortSignal, pollMs = 50): void => {
  const tail = readTail(path, MAX_TAIL_LINES);
  if (tail === undefined) {
    return;
  }
  if (tail !== "\n") {
    send(tail);
  }
  let offset = 0;
  try {
    offset = statSync(path).size;
  } catch {
    return;
  }
  const timer = setInterval(() => {
    if (signal.aborted) {
      return;
    }
    try {
      const size = statSync(path).size;
      if (size < offset) {
        offset = 0;
      }
      if (size <= offset) {
        return;
      }
      const descriptor = openSync(path, "r");
      try {
        const length = size - offset;
        const buffer = Buffer.alloc(length);
        readSync(descriptor, buffer, 0, length, offset);
        offset = size;
        const text = buffer.toString("utf8");
        if (text !== "") {
          send(text);
        }
      } finally {
        closeSync(descriptor);
      }
    } catch {
      // The file went away between polls. The next poll tries again.
    }
  }, pollMs);
  signal.addEventListener("abort", () => clearInterval(timer), { once: true });
};

/** The last `lines` lines of the file, or nothing when it cannot be read. */
export const readTail = (path: string, lines: number): string | undefined => {
  try {
    const size = statSync(path).size;
    const length = Math.min(size, WINDOW_BYTES);
    const buffer = Buffer.alloc(length);
    const descriptor = openSync(path, "r");
    try {
      readSync(descriptor, buffer, 0, length, size - length);
    } finally {
      closeSync(descriptor);
    }
    const all = buffer.toString("utf8").split("\n");
    if (all.at(-1) === "") {
      all.pop();
    }
    const kept = size > length ? all.slice(1) : all;
    return `${kept.slice(-lines).join("\n")}\n`;
  } catch {
    return undefined;
  }
};
