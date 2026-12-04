import { closeSync, existsSync, openSync, readSync, statSync } from "node:fs";
import type { LogEvent, LogLevel } from "variant-api";
import * as vscode from "vscode";
import { formatVariantLog, isListCommandLog } from "./format-log.ts";

/** The channel shows at most this many lines of the watch log when it starts, and again after the file shrinks. */
const MAX_TAIL_LINES = 2000;
const WINDOW_BYTES = 4 * 1024 * 1024;

/** The last {@link MAX_TAIL_LINES} lines, or nothing when the file cannot be read. */
const readTail = (path: string, lines = MAX_TAIL_LINES): string | undefined => {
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

const channelName = (slug: string): string => `Variant Worktrees - ${slug}`;

export interface WatchLogChannel {
  append(value: string): void;
  clear(): void;
  dispose(): void;
}

/** One output channel per variant, fed by `watch.log` and by library events that name the slug. */
export interface WatchLogChannels {
  sync(records: readonly { slug: string; log?: string }[]): void;
  note(slug: string | undefined, line: string): void;
  /**
   * The watch-log text already read for `slug`, then each later addition, including a replacement after the file shrinks.
   * A slug with no log delivers nothing and creates no channel. Unsubscribing leaves the channel.
   */
  subscribe(slug: string, listener: (text: string) => void): () => void;
  dispose(): void;
}

const openChannel = (name: string): WatchLogChannel => vscode.window.createOutputChannel(name);

/**
 * Specification: openspec/specs/variant-vscode/variants-tree/spec.md
 */
export const createWatchLogChannels = (options?: {
  createChannel?: (name: string) => WatchLogChannel;
  pollMs?: number;
}): WatchLogChannels => {
  const createChannel = options?.createChannel ?? openChannel;
  const pollMs = options?.pollMs ?? 50;
  let stopped = false;
  const channels = new Map<string, WatchLogChannel>();
  const follows = new Map<string, { path: string; offset: number; timer: ReturnType<typeof setInterval> }>();
  const fileText = new Map<string, string>();
  const listeners = new Map<string, Set<(text: string) => void>>();

  const deliver = (slug: string, text: string): void => {
    if (text === "") {
      return;
    }
    for (const listener of listeners.get(slug) ?? []) {
      listener(text);
    }
  };

  const publish = (slug: string, text: string): void => {
    if (text === "") {
      return;
    }
    fileText.set(slug, (fileText.get(slug) ?? "") + text);
    deliver(slug, text);
  };

  const replace = (slug: string, text: string): void => {
    fileText.set(slug, text);
    deliver(slug, text);
  };

  const ensure = (slug: string): WatchLogChannel => {
    const existing = channels.get(slug);
    if (existing !== undefined) {
      return existing;
    }
    const channel = createChannel(channelName(slug));
    channels.set(slug, channel);
    return channel;
  };

  const readFrom = (path: string, offset: number, size: number): string => {
    const length = size - offset;
    const buffer = Buffer.alloc(length);
    const descriptor = openSync(path, "r");
    try {
      readSync(descriptor, buffer, 0, length, offset);
    } finally {
      closeSync(descriptor);
    }
    return buffer.toString("utf8");
  };

  const drop = (slug: string): void => {
    const followState = follows.get(slug);
    if (followState !== undefined) {
      clearInterval(followState.timer);
      follows.delete(slug);
    }
    channels.get(slug)?.dispose();
    channels.delete(slug);
    fileText.delete(slug);
  };

  const follow = (slug: string, path: string): void => {
    if (follows.has(slug)) {
      return;
    }
    const channel = ensure(slug);
    const tail = readTail(path);
    if (tail !== undefined && tail !== "" && tail !== "\n") {
      channel.append(tail);
      replace(slug, tail);
    }
    const state = { path, offset: 0, timer: undefined as unknown as ReturnType<typeof setInterval> };
    try {
      state.offset = statSync(path).size;
    } catch {
      state.offset = 0;
    }
    state.timer = setInterval(() => {
      try {
        const size = statSync(path).size;
        if (size < state.offset) {
          channel.clear();
          const next = readTail(path);
          const text = next !== undefined && next !== "" && next !== "\n" ? next : "";
          if (text !== "") {
            channel.append(text);
          }
          replace(slug, text);
          state.offset = size;
          return;
        }
        if (size <= state.offset) {
          return;
        }
        const text = readFrom(path, state.offset, size);
        state.offset = size;
        if (text !== "") {
          channel.append(text);
          publish(slug, text);
        }
      } catch {
        // The file went away between polls. The next poll tries again.
      }
    }, pollMs);
    state.timer.unref?.();
    follows.set(slug, state);
  };

  return {
    sync: (records) => {
      if (stopped) {
        return;
      }
      const present = new Set(records.map((record) => record.slug));
      for (const slug of [...channels.keys()]) {
        if (!present.has(slug)) {
          drop(slug);
        }
      }
      for (const record of records) {
        const path = record.log;
        if (path === undefined || path === "" || !existsSync(path)) {
          continue;
        }
        follow(record.slug, path);
      }
    },
    subscribe: (slug, listener) => {
      let group = listeners.get(slug);
      if (group === undefined) {
        group = new Set();
        listeners.set(slug, group);
      }
      group.add(listener);
      const current = fileText.get(slug);
      if (current !== undefined && current !== "") {
        listener(current);
      }
      return () => {
        group.delete(listener);
        if (group.size === 0) {
          listeners.delete(slug);
        }
      };
    },
    note: (slug, line) => {
      if (stopped || slug === undefined || slug === "") {
        return;
      }
      const channel = ensure(slug);
      channel.append(line.endsWith("\n") ? line : `${line}\n`);
    },
    dispose: () => {
      if (stopped) {
        return;
      }
      stopped = true;
      for (const slug of [...channels.keys()]) {
        drop(slug);
      }
    },
  };
};

/** The formatted line on the main channel, and the same line on `Variant Worktrees - <slug>` when the event names one. */
export const writeLibraryEvent = (
  event: LogEvent,
  writeMain: (level: LogLevel, line: string) => void,
  channels: WatchLogChannels,
): void => {
  if (isListCommandLog(event.message)) {
    return;
  }
  const line = event.origin === undefined ? formatVariantLog(event) : `${formatVariantLog(event)} @${event.origin}`;
  writeMain(event.level, line);
  channels.note(event.slug, line);
};
