import type { CatalogTitleChange, Logger } from "chat-renamer";
import { withoutLeadingEmoji } from "chat-renamer";
import type { VariantClient } from "variant-api";
import { highestPhase, type SpecPhase } from "variant-config";

/** The part of the library the harvest uses. */
export type HarvestClient = Pick<VariantClient, "list" | "chatPhase" | "config">;

/** What the harvest needs of its surroundings; the extension supplies the real ones. */
export type HarvestHost = {
  client: () => Promise<HarvestClient>;
  /** What the user said in a chat, oldest first. */
  readPrompts: (sessionId: string) => Promise<string[]>;
  /** Puts an emoji in front of a chat title; may answer the title it wrote. */
  setEmoji: (chatId: string, emoji: string) => Promise<{ title?: string } | undefined>;
  log: Pick<Logger, "debug" | "info" | "warn" | "error">;
};

/** The phase a spec skill starts: `/<name>-spec-start` and its siblings. `archive` is the last step, so `wrapup`. */
const SPEC_COMMAND = /^(?:<user_query>)?\s*\/[\w.-]*-spec-(start|iterate|pipeline|wrapup|archive)(?![\w-])/;

/** The phase one prompt starts, or none when it does not begin with a spec skill command. */
export const phaseOfPrompt = (prompt: string): SpecPhase | undefined => {
  const name = SPEC_COMMAND.exec(prompt)?.[1];
  return name === undefined ? undefined : ((name === "archive" ? "wrapup" : name) as SpecPhase);
};

/** The highest phase any prompt starts. Only a start is known from a prompt, never that a skill finished. */
export const phaseOfPrompts = (prompts: readonly string[]): SpecPhase | undefined =>
  prompts.reduce<SpecPhase | undefined>((highest, prompt) => {
    const phase = phaseOfPrompt(prompt);
    return phase === undefined ? highest : (highestPhase(highest, phase) as SpecPhase);
  }, undefined);

/**
 * Gives a chat that predates the recording its phase. For a title event it decides in the order that costs least:
 * a title with an emoji is done; with `variant.phase.titleEmoji: ignore` nothing is touched; the title (without its
 * trailing digits, which the renamer adds to a second chat) must be the slug of an active variant; then the prompts
 * are read and the highest spec skill in them is recorded with `backfill`, which puts the emoji on the title, adds
 * the chat to the variant and raises its phase. A chat is examined once per session, and chats are handled one at a
 * time because each writes the same state file. A failure is logged and never reaches the caller.
 * Specification: openspec/specs/variant-vscode/chat-phase-harvest/spec.md
 */
export const createChatPhaseHarvest = (host: HarvestHost): ((change: CatalogTitleChange) => Promise<void>) => {
  const seen = new Set<string>();
  let queue: Promise<void> = Promise.resolve();

  const examine = async (change: CatalogTitleChange): Promise<void> => {
    const { sessionId, title } = change;
    if (title === undefined || title.trim() === "" || withoutLeadingEmoji(title) !== title) {
      host.log.debug("harvest skip: no title, or it has an emoji", { session: sessionId });
      return;
    }
    const client = await host.client();
    if (client.config().variant.phase.titleEmoji === "ignore") {
      host.log.debug("harvest skip: variant.phase.titleEmoji is ignore", { session: sessionId });
      return;
    }
    const base = title.trim().replace(/\d+$/, "");
    const active = (await client.list()).find(
      (record) =>
        record.exists &&
        record.dbOnly !== true &&
        record.slug !== "main" &&
        (record.slug === title.trim() || record.slug === base),
    );
    if (active === undefined) {
      host.log.debug("harvest skip: the title is no active variant", { session: sessionId, title });
      return;
    }
    const phase = phaseOfPrompts(await host.readPrompts(sessionId));
    if (phase === undefined) {
      host.log.debug("harvest skip: no spec skill in the prompts", { session: sessionId, slug: active.slug });
      return;
    }
    await client.chatPhase(active.slug, {
      phase,
      chatId: sessionId,
      title,
      backfill: true,
      setEmoji: host.setEmoji,
    });
    host.log.info(`harvest: ${active.slug} chat ${sessionId} was at ${phase}`);
  };

  return (change) => {
    if (seen.has(change.sessionId)) {
      return Promise.resolve();
    }
    seen.add(change.sessionId);
    const run = queue.then(() =>
      examine(change).catch((error: unknown) => {
        host.log.error("harvest failed", error, { session: change.sessionId });
      }),
    );
    queue = run;
    return run;
  };
};
