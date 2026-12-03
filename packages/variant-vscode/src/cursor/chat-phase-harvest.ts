import type { CatalogTitleChange, Logger } from "chat-renamer";
import { withoutLeadingEmoji } from "chat-renamer";
import type { VariantClient } from "variant-api";
import { highestPhase, type SpecPhase, specPhaseEmoji, specPhaseOfEmoji } from "variant-config";

/** The part of the library the harvest uses. */
export type HarvestClient = Pick<VariantClient, "list" | "chatPhase" | "config">;

/** What the harvest needs of its surroundings; the extension supplies the real ones. */
export type HarvestHost = {
  client: () => Promise<HarvestClient>;
  /** What the user said in a chat, oldest first. */
  readPrompts: (sessionId: string) => Promise<string[]>;
  /** When the first prompt of a chat was sent (ms since the epoch), or none when it cannot be read. */
  firstPromptAt: (sessionId: string) => Promise<number | undefined>;
  /** Puts an emoji in front of a chat title; may answer the title it wrote. */
  setEmoji: (chatId: string, emoji: string) => Promise<{ title?: string } | undefined>;
  /** The log of the extension; everything of this feature goes to its child `phase`. */
  log: Pick<Logger, "child">;
};

/** The category of every log line of this feature. */
export const PHASE_LOG_CATEGORY = "phase";

/** The phase a spec skill starts: `/<name>-spec-start` and its siblings. `archive` is the last step, so `wrapup`. */
const SPEC_COMMAND = /^(?:<user_query>)?\s*\/([\w.-]*-spec-(start|iterate|pipeline|wrapup|archive))(?![\w-])/;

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

/** The active variant a chat title names: its slug, or the slug with trailing digits added by the renamer. */
const activeVariantOf = async (client: HarvestClient, bareTitle: string): Promise<string | undefined> => {
  const title = bareTitle.trim();
  const base = title.replace(/\d+$/, "");
  const records = await client.list();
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
 * unreadable, is left for a later window. A failure is logged and never reaches the caller.
 * Every log line is in the category `phase`.
 * Specification: openspec/specs/variant-vscode/chat-phase-harvest/spec.md
 */
export const createChatPhaseTracker = (host: HarvestHost): ChatPhaseTracker => {
  const log = host.log.child(PHASE_LOG_CATEGORY);
  const seen = new Set<string>();
  let queue: Promise<void> = Promise.resolve();

  const enqueue = (work: () => Promise<void>, fields: Record<string, unknown>): Promise<void> => {
    const run = queue.then(() =>
      work().catch((error: unknown) => {
        log.error("failed", error, fields);
      }),
    );
    queue = run;
    return run;
  };

  /** Logs what is decided about the chat, then records it; the hook only runs when the title has to change. */
  const backfill = async (
    client: HarvestClient,
    chat: { slug: string; chatId: string; title: string; phase: SpecPhase; edit: boolean },
  ): Promise<void> => {
    const { emoji: table, titleEmoji } = client.config().variant.phase;
    const titlePhase = specPhaseOfEmoji(leadingEmoji(chat.title), table);
    const update = chat.edit && titleEmoji === "update" && titlePhase !== chat.phase;
    log.debug("chatBackfill", {
      title: chat.title,
      chatId: chat.chatId,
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
      ...(update ? { setEmoji: host.setEmoji } : {}),
    });
    log.info(`${chat.slug} chat ${chat.chatId} recorded at ${chat.phase}`);
  };

  /** Resolves `"later"` when the chat is left for a later window: only then may it be examined again. */
  const examine = async (change: CatalogTitleChange, window?: HarvestWindow): Promise<"later" | undefined> => {
    const { sessionId, title } = change;
    if (title === undefined || title.trim() === "" || withoutLeadingEmoji(title) !== title) {
      log.debug("skip: no title, or it has an emoji", { chatId: sessionId });
      return undefined;
    }
    const client = await host.client();
    if (client.config().variant.phase.titleEmoji === "ignore") {
      log.debug("skip: variant.phase.titleEmoji is ignore", { chatId: sessionId });
      return undefined;
    }
    const slug = await activeVariantOf(client, title);
    if (slug === undefined) {
      log.debug("skip: the title is no active variant", { chatId: sessionId, title });
      return undefined;
    }
    if (window !== undefined) {
      const firstAt = await host.firstPromptAt(sessionId);
      if (firstAt === undefined || firstAt < window.notBeforeMs) {
        log.debug("skip: the first prompt is unreadable or before the window", {
          chatId: sessionId,
          title,
          firstPrompt: firstAt === undefined ? "none" : new Date(firstAt).toISOString(),
        });
        return "later";
      }
    }
    const { refs, highest } = skillsOfPrompts(await host.readPrompts(sessionId));
    log.debug("harvested", {
      title,
      chatId: sessionId,
      skillRefs: refs,
      highestSkill: highest?.command ?? "none",
      phase: highest?.phase ?? "none",
    });
    if (highest === undefined) {
      return undefined;
    }
    await backfill(client, { slug, chatId: sessionId, title, phase: highest.phase, edit: true });
    return undefined;
  };

  const record = async (chat: { chatId: string; emoji: string; title: string }): Promise<void> => {
    const client = await host.client();
    const phase = specPhaseOfEmoji(chat.emoji, client.config().variant.phase.emoji);
    if (phase === undefined) {
      log.debug("skip: the emoji is no phase emoji", { chatId: chat.chatId, emoji: chat.emoji });
      return;
    }
    const slug = await activeVariantOf(client, withoutLeadingEmoji(chat.title));
    if (slug === undefined) {
      log.debug("skip: the title is no active variant", { chatId: chat.chatId, title: chat.title });
      return;
    }
    await backfill(client, { slug, chatId: chat.chatId, title: chat.title, phase, edit: false });
  };

  /** One chat of a title event or a window, once: a chat is final unless it was left for a later window. */
  const examineOnce = (change: CatalogTitleChange, window?: HarvestWindow): Promise<void> => {
    if (seen.has(change.sessionId)) {
      return Promise.resolve();
    }
    return enqueue(
      async () => {
        if (seen.has(change.sessionId)) {
          return;
        }
        let later = false;
        try {
          later = (await examine(change, window)) === "later";
        } finally {
          if (!later) {
            seen.add(change.sessionId);
          }
        }
      },
      { chatId: change.sessionId },
    );
  };

  return {
    harvest: (change) => examineOnce(change),
    harvestWithin: async (chats, window) => {
      log.debug("window", {
        trigger: window.trigger,
        days: window.days,
        notBefore: new Date(window.notBeforeMs).toISOString(),
        chats: chats.length,
      });
      await Promise.all(chats.map((chat) => examineOnce(chat, window)));
    },
    record: (chat) => enqueue(() => record(chat), { chatId: chat.chatId }),
  };
};
