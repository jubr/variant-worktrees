import type { CatalogTitleChange, Logger } from "chat-renamer";
import { withoutLeadingEmoji } from "chat-renamer";
import type { ChatEditor, VariantClient } from "variant-api";
import { highestPhase, type SpecPhase, specPhaseEmoji, specPhaseOfEmoji } from "variant-config";

/** The part of the library the harvest uses. */
export type HarvestClient = Pick<VariantClient, "list" | "chatPhase" | "config">;

/** The queue that writes the variant state. Trackers of two editors share one, so two writes never overlap. */
export type WriteQueue = { tail: Promise<void> };

export const createWriteQueue = (): WriteQueue => ({ tail: Promise.resolve() });

/** What the harvest needs of its surroundings; the extension supplies the real ones. */
export type HarvestHost = {
  /** The editor whose chats are harvested. Default `cursor`. Lines about another editor carry it as `editor`. */
  editor?: ChatEditor;
  /** The queue the state is written through. Default: one of this tracker. */
  queue?: WriteQueue;
  client: () => Promise<HarvestClient>;
  /** What the user said in a chat, oldest first. */
  readPrompts: (sessionId: string) => Promise<string[]>;
  /** When the first prompt of a chat was sent (ms since the epoch), or none when it cannot be read. */
  firstPromptAt: (sessionId: string) => Promise<number | undefined>;
  /** Puts an emoji in front of a chat title; may answer the title it wrote. */
  setEmoji: (chatId: string, emoji: string) => Promise<{ title?: string } | undefined>;
  /** The log of the extension. Harvest lines go to its child `harvest`; a `setChatEmoji` recording goes to `phase`. */
  log: Pick<Logger, "child">;
};

/** The category of a `setChatEmoji` recording. */
export const PHASE_LOG_CATEGORY = "phase";

/** The category of the harvest. */
export const HARVEST_LOG_CATEGORY = "harvest";

/** The phase a spec skill starts: `/<name>-spec-start` and its siblings. `archive` is the last step, so `wrapup`. */
const SPEC_COMMAND =
  /^(?:<user_query>|<command-name>)?\s*\/([\w.-]*-spec-(start|iterate|pipeline|wrapup|archive))(?![\w-])/;

/** The spec skill a prompt starts: its command name without the slash, and the phase it starts. */
export const skillOfPrompt = (prompt: string): { command: string; phase: SpecPhase } | undefined => {
  const match = SPEC_COMMAND.exec(prompt);
  if (match?.[1] === undefined || match[2] === undefined) {
    return undefined;
  }
  return { command: match[1], phase: (match[2] === "archive" ? "wrapup" : match[2]) as SpecPhase };
};

/** The phase one prompt starts, or none when it does not begin with a spec skill command. */
export const phaseOfPrompt = (prompt: string): SpecPhase | undefined => skillOfPrompt(prompt)?.phase;

/** The spec skills the prompts start, and the highest of them (the first one at that phase). */
export const skillsOfPrompts = (
  prompts: readonly string[],
): { refs: number; highest?: { command: string; phase: SpecPhase } } => {
  let refs = 0;
  let highest: { command: string; phase: SpecPhase } | undefined;
  for (const prompt of prompts) {
    const skill = skillOfPrompt(prompt);
    if (skill === undefined) {
      continue;
    }
    refs += 1;
    if (highest === undefined || highestPhase(highest.phase, skill.phase) !== highest.phase) {
      highest = skill;
    }
  }
  return highest === undefined ? { refs } : { refs, highest };
};

/** The highest phase any prompt starts. Only a start is known from a prompt, never that a skill finished. */
export const phaseOfPrompts = (prompts: readonly string[]): SpecPhase | undefined =>
  skillsOfPrompts(prompts).highest?.phase;

/** The emoji a title starts with, or an empty string. */
const leadingEmoji = (title: string): string => title.slice(0, title.length - withoutLeadingEmoji(title).length).trim();

type Listed = Awaited<ReturnType<HarvestClient["list"]>>;

/** A title the harvest cannot use: missing, blank, or already carrying an emoji. */
const untitled = (title: string | undefined): boolean =>
  title === undefined || title.trim() === "" || withoutLeadingEmoji(title) !== title;

/** The active variant a chat title names: its slug, or the slug with trailing digits added by the renamer. */
const activeVariantOf = (records: Listed, bareTitle: string): string | undefined => {
  const title = bareTitle.trim();
  const base = title.replace(/\d+$/, "");
  return records.find(
    (record) =>
      record.exists &&
      record.dbOnly !== true &&
      record.slug !== "main" &&
      (record.slug === title || record.slug === base),
  )?.slug;
};

/** The window of an existing-chats run: the chats whose first prompt came at or after `notBeforeMs`. */
export type HarvestWindow = { notBeforeMs: number; days: number; trigger: string };

/**
 * What the extension does with chat phases: `harvest` for a chat of a title event and `harvestWithin` for the chats of
 * the existing-chats window, both for chats that predate the recording; `record` after a `setChatEmoji`.
 */
export type ChatPhaseTracker = {
  harvest: (change: CatalogTitleChange) => Promise<void>;
  harvestWithin: (chats: readonly CatalogTitleChange[], window: HarvestWindow) => Promise<void>;
  record: (chat: { chatId: string; emoji: string; title: string }) => Promise<void>;
};

/**
 * Gives chats a phase after the fact. `harvest`, for a title event, decides in the order that costs least:
 * a title with an emoji is done; with `variant.phase.titleEmoji: ignore` nothing is touched; the title (without its
 * trailing digits, which the renamer adds to a second chat) must be the slug of an active variant; then the prompts
 * are read and the highest spec skill in them is recorded with `backfill`, which puts the emoji on the title, adds
 * the chat to the variant and raises its phase. `record` does the same for a chat that was just marked with an emoji:
 * the emoji gives the phase and the title is already written. A chat is harvested once per session, and all work is
 * done one chat at a time because each writes the same state file. `harvestWithin` does the same for the chats of an
 * existing-chats run, with the cutoff of that run after the variant is found: a chat whose first prompt is older, or
 * unreadable, is left for a later window. The variants are listed once per window, and a title with an emoji or no
 * title never reaches that list. A title that names no active variant is not logged. A failure is logged and never
 * reaches the caller. Harvest lines are in the category `harvest`, at `trace` except the `done` line (`debug`) and a
 * failure (`error`). A `setChatEmoji` recording stays in `phase`.
 * Specification: openspec/specs/variant-vscode/chat-phase-harvest/spec.md
 */
export const createChatPhaseTracker = (host: HarvestHost): ChatPhaseTracker => {
  const log = host.log.child(HARVEST_LOG_CATEGORY);
  const phaseLog = host.log.child(PHASE_LOG_CATEGORY);
  const seen = new Set<string>();
  const editor = host.editor ?? "cursor";
  // AIDEV-NOTE: lines about Cursor chats stay as they were; only another editor adds the field `editor`.
  const tag: { editor?: ChatEditor } = editor === "cursor" ? {} : { editor };
  const queue = host.queue ?? createWriteQueue();

  type Outcome = "emoji" | "ignore" | "unmatched" | "later" | "noskill" | "recorded";

  const enqueue = <T>(
    work: () => Promise<T>,
    fields: Record<string, unknown>,
    sink: typeof log,
  ): Promise<T | undefined> => {
    const run = queue.tail.then(async () => {
      try {
        return await work();
      } catch (error: unknown) {
        sink.error("failed", error, fields);
        return undefined;
      }
    });
    queue.tail = run.then(() => undefined);
    return run;
  };

  /** Logs what is decided about the chat, then records it; the hook only runs when the title has to change. */
  const backfill = async (
    sink: typeof log,
    client: HarvestClient,
    chat: { slug: string; chatId: string; title: string; phase: SpecPhase; edit: boolean },
  ): Promise<void> => {
    const { emoji: table, titleEmoji } = client.config().variant.phase;
    const titlePhase = specPhaseOfEmoji(leadingEmoji(chat.title), table);
    const update = chat.edit && titleEmoji === "update" && titlePhase !== chat.phase;
    sink.trace("chatBackfill", {
      title: chat.title,
      chatId: chat.chatId,
      ...tag,
      phase: chat.phase,
      titlePhase: titlePhase ?? "none",
      action: update ? "updateTitle" : "none",
      ...(update ? { setTitleEmoji: specPhaseEmoji(chat.phase, table) } : {}),
    });
    await client.chatPhase(chat.slug, {
      phase: chat.phase,
      chatId: chat.chatId,
      title: chat.title,
      backfill: true,
      ...(editor === "cursor" ? {} : { editor }),
      ...(update ? { setEmoji: host.setEmoji } : {}),
    });
    sink.trace(`${chat.slug} chat ${chat.chatId} recorded at ${chat.phase}`);
  };

  /**
   * Resolves `"later"` when the chat is left for a later window. `records` is the one list of a window, so a chat
   * that is not a variant never lists again.
   */
  const examine = async (change: CatalogTitleChange, window?: HarvestWindow, records?: Listed): Promise<Outcome> => {
    const { sessionId, title } = change;
    if (title === undefined || untitled(title)) {
      return "emoji";
    }
    const client = await host.client();
    if (client.config().variant.phase.titleEmoji === "ignore") {
      log.trace("skip: variant.phase.titleEmoji is ignore", { chatId: sessionId, ...tag });
      return "ignore";
    }
    const slug = activeVariantOf(records ?? (await client.list()), title);
    if (slug === undefined) {
      return "unmatched";
    }
    if (window !== undefined) {
      const firstAt = await host.firstPromptAt(sessionId);
      if (firstAt === undefined || firstAt < window.notBeforeMs) {
        log.trace("skip: the first prompt is unreadable or before the window", {
          chatId: sessionId,
          ...tag,
          title,
          firstPrompt: firstAt === undefined ? "none" : new Date(firstAt).toISOString(),
        });
        return "later";
      }
    }
    const { refs, highest } = skillsOfPrompts(await host.readPrompts(sessionId));
    log.trace("harvested", {
      title,
      chatId: sessionId,
      ...tag,
      skillRefs: refs,
      highestSkill: highest?.command ?? "none",
      phase: highest?.phase ?? "none",
    });
    if (highest === undefined) {
      return "noskill";
    }
    await backfill(log, client, { slug, chatId: sessionId, title, phase: highest.phase, edit: true });
    return "recorded";
  };

  const record = async (chat: { chatId: string; emoji: string; title: string }): Promise<void> => {
    const client = await host.client();
    const phase = specPhaseOfEmoji(chat.emoji, client.config().variant.phase.emoji);
    if (phase === undefined) {
      phaseLog.trace("skip: the emoji is no phase emoji", { chatId: chat.chatId, ...tag, emoji: chat.emoji });
      return;
    }
    const slug = activeVariantOf(await client.list(), withoutLeadingEmoji(chat.title));
    if (slug === undefined) {
      return;
    }
    await backfill(phaseLog, client, { slug, chatId: chat.chatId, title: chat.title, phase, edit: false });
  };

  /** One chat of a title event or a window, once: a chat is final unless it was left for a later window. */
  const examineOnce = (
    change: CatalogTitleChange,
    window?: HarvestWindow,
    records?: Listed,
  ): Promise<Outcome | undefined> => {
    if (seen.has(change.sessionId)) {
      return Promise.resolve("emoji");
    }
    return enqueue(
      async () => {
        if (seen.has(change.sessionId)) {
          return "emoji" as Outcome;
        }
        let outcome: Outcome = "unmatched";
        try {
          outcome = await examine(change, window, records);
          return outcome;
        } finally {
          if (outcome !== "later") {
            seen.add(change.sessionId);
          }
        }
      },
      { chatId: change.sessionId, ...tag },
      log,
    );
  };

  return {
    harvest: (change) => {
      if (!seen.has(change.sessionId) && untitled(change.title)) {
        seen.add(change.sessionId);
        return Promise.resolve();
      }
      return examineOnce(change).then(() => undefined);
    },
    harvestWithin: async (chats, window) => {
      const started = Date.now();
      log.trace("window", {
        trigger: window.trigger,
        ...tag,
        days: window.days,
        notBefore: new Date(window.notBeforeMs).toISOString(),
        chats: chats.length,
      });
      const stats = { emoji: 0, unmatched: 0, outside: 0, noskill: 0, recorded: 0, failed: 0, ignored: 0 };
      const open: CatalogTitleChange[] = [];
      for (const chat of chats) {
        if (seen.has(chat.sessionId)) {
          continue;
        }
        if (untitled(chat.title)) {
          seen.add(chat.sessionId);
          stats.emoji += 1;
          continue;
        }
        open.push(chat);
      }
      if (open.length > 0) {
        try {
          const client = await host.client();
          if (client.config().variant.phase.titleEmoji === "ignore") {
            log.trace("skip: variant.phase.titleEmoji is ignore", tag);
            for (const chat of open) {
              seen.add(chat.sessionId);
            }
            stats.ignored = open.length;
          } else {
            const records = await client.list();
            const matched: CatalogTitleChange[] = [];
            for (const chat of open) {
              if (activeVariantOf(records, chat.title ?? "") === undefined) {
                seen.add(chat.sessionId);
                stats.unmatched += 1;
              } else {
                matched.push(chat);
              }
            }
            const outcomes = await Promise.all(matched.map((chat) => examineOnce(chat, window, records)));
            for (const outcome of outcomes) {
              if (outcome === "later") {
                stats.outside += 1;
              } else if (outcome === "noskill") {
                stats.noskill += 1;
              } else if (outcome === "recorded") {
                stats.recorded += 1;
              } else if (outcome === undefined) {
                stats.failed += 1;
              }
            }
          }
        } catch (error) {
          log.error("failed", error, { trigger: window.trigger, ...tag });
          stats.failed += 1;
        }
      }
      log.debug("done", {
        trigger: window.trigger,
        ...tag,
        days: window.days,
        chats: chats.length,
        ...stats,
        ms: Date.now() - started,
      });
    },
    record: (chat) => enqueue(() => record(chat), { chatId: chat.chatId, ...tag }, phaseLog).then(() => undefined),
  };
};
