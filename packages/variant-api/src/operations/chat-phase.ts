import {
  highestPhase,
  type ResolvedRuntime,
  readRuntime,
  SPEC_PHASES,
  type SpecPhase,
  specPhaseEmoji,
} from "variant-config";
import { detectChatEditor } from "../chat-editor.js";
import { locateWorktree } from "../locate.js";
import { logD } from "../log.js";
import { variantConfigDir, writeVariantRuntime } from "../runtime-state.js";
import { resolveSlug } from "../slug.js";
import type { ChatEmojiOutcome, ChatPhaseOptions, ChatPhaseResult } from "../types.js";
import type { OperationContext } from "./types.js";

type Chat = NonNullable<NonNullable<ResolvedRuntime["chats"]>["cursor"]>[number];

const assertPhase = (phase: string): SpecPhase => {
  if (!(SPEC_PHASES as readonly string[]).includes(phase)) {
    throw new Error(`Unknown phase: ${phase}. Use one of ${SPEC_PHASES.join(", ")}`);
  }
  return phase as SpecPhase;
};

/**
 * The chat list with `id` holding the highest phase that chat reported: at the front, or with `backfill` where it
 * already is, and after the others when it is new.
 */
const withChat = (
  chats: readonly Chat[],
  id: string,
  reported: SpecPhase,
  title: string | undefined,
  backfill: boolean,
): { list: Chat[]; entry: Chat } => {
  const existing = chats.find((chat) => chat.id === id);
  const phase = highestPhase(existing?.phase, reported) as SpecPhase;
  const kept = title ?? existing?.title;
  const entry: Chat = { id, ...(kept === undefined ? {} : { title: kept }), phase };
  if (backfill) {
    return {
      list: existing === undefined ? [...chats, entry] : chats.map((chat) => (chat === existing ? entry : chat)),
      entry,
    };
  }
  return { list: [entry, ...chats.filter((chat) => chat.id !== id)], entry };
};

/**
 * Records a phase of the spec workflow for a variant: `runtime.phase` becomes the highest of its value and `reported`,
 * and the chat that reported it moves to the front of `runtime.chats.cursor` (`runtime.chats.claudeCode` for
 * `options.editor` `claudeCode`, which is detected from the chat id when omitted; the other list is left as it is); with `options.backfill` the chat keeps
 * its place or goes last, and the emoji of its own phase is asked for even when `runtime.phase` did not change. When the
 * reported phase is the chat's phase (it landed) and `variant.phase.titleEmoji` is `update`, `options.setEmoji` is
 * asked once to put that phase's emoji on the chat's title, also when `runtime.phase` did not change. A report below
 * the chat's phase asks for nothing. A failure of the hook never undoes what was recorded.
 * Specification: openspec/specs/variant-api/chat-phase/spec.md
 */
export const chatPhaseVariant = async (
  context: OperationContext,
  requestedSlug: string | undefined,
  options: ChatPhaseOptions,
): Promise<ChatPhaseResult> => {
  const reported = assertPhase(options.phase);
  const { config } = context;
  const slug = resolveSlug(requestedSlug, context.cwd, config.variant.branchPrefixes, config.variant);
  const worktree = locateWorktree(context, slug);
  if (worktree === undefined) {
    throw new Error(`Variant ${slug} has no worktree`);
  }
  // AIDEV-NOTE: the environment is not applied here: `VARIANT_<KEY>_*` overrides would be written back as facts.
  const previous = readRuntime(variantConfigDir(config, worktree), {});
  const phase = highestPhase(previous?.phase, reported) as SpecPhase;
  const changed = phase !== previous?.phase;
  const given = options.chatId !== undefined && options.chatId !== "";
  const detected =
    options.editor === undefined
      ? detectChatEditor(given ? options.chatId : undefined, previous?.chats, options.claudeConfigHome)
      : undefined;
  const editor = options.editor ?? detected?.editor ?? "cursor";
  if (detected !== undefined) {
    logD(`editor=${editor} from ${detected.reason}`, { step: "chat", slug });
  }
  const chats = previous?.chats?.[editor] ?? [];
  const chatId = given ? options.chatId : chats[0]?.id;
  if (!given && chatId !== undefined) {
    logD(`chatId=${chatId} from the last chat of the variant`, { step: "chat", slug });
  }
  const backfill = options.backfill === true;
  const recorded = chatId === undefined ? undefined : withChat(chats, chatId, reported, options.title, backfill);
  const write = (list: Chat[] | undefined): void => {
    writeVariantRuntime(config, worktree, {
      ...previous,
      slug: previous?.slug ?? slug,
      phase,
      ...(list === undefined ? {} : { chats: { ...previous?.chats, [editor]: list } }),
    });
  };
  write(recorded?.list);

  const emoji = specPhaseEmoji(phase, config.variant.phase.emoji);
  // AIDEV-NOTE: the title gets the emoji of the chat's own phase. A backfill may be below `runtime.phase`; a report
  // that landed is equal to the chat's phase, so the title is updated even when `runtime.phase` did not change.
  const chatEmoji = specPhaseEmoji(
    (recorded?.entry.phase as SpecPhase | undefined) ?? phase,
    config.variant.phase.emoji,
  );
  const reportLanded = recorded !== undefined && reported === recorded.entry.phase;
  let outcome: ChatEmojiOutcome = { status: "skipped" };
  let title = recorded?.entry.title;
  if (
    config.variant.phase.titleEmoji === "update" &&
    (reportLanded || backfill) &&
    chatId !== undefined &&
    recorded !== undefined &&
    options.setEmoji !== undefined
  ) {
    try {
      const answer = await options.setEmoji(chatId, chatEmoji);
      outcome = { status: "set" };
      if (answer?.title !== undefined && answer.title !== title) {
        title = answer.title;
        write(recorded.list.map((chat) => (chat.id === chatId ? { ...chat, title } : chat)));
      }
    } catch (error) {
      outcome = { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  }
  if (
    reported === "wrapup-done" &&
    config.variant.phase.titleEmoji === "update" &&
    config.variant.phase.finalEmoji === "update" &&
    options.setEmoji !== undefined
  ) {
    let cursor =
      editor === "cursor" ? (recorded?.list ?? previous?.chats?.cursor ?? []) : (previous?.chats?.cursor ?? []);
    let claude =
      editor === "claudeCode"
        ? (recorded?.list ?? previous?.chats?.claudeCode ?? [])
        : (previous?.chats?.claudeCode ?? []);
    if (title !== undefined && chatId !== undefined) {
      cursor = cursor.map((chat) => (chat.id === chatId ? { ...chat, title } : chat));
      claude = claude.map((chat) => (chat.id === chatId ? { ...chat, title } : chat));
    }
    let titlesChanged = false;
    const quiet = async (list: Chat[]): Promise<Chat[]> => {
      const next = [...list];
      for (let index = 0; index < next.length; index += 1) {
        const chat = next[index];
        if (chat === undefined || chat.id === chatId) {
          continue;
        }
        try {
          const answer = await options.setEmoji?.(chat.id, config.variant.phase.emoji.final);
          if (answer?.title !== undefined && answer.title !== chat.title) {
            next[index] = { ...chat, title: answer.title };
            titlesChanged = true;
          }
        } catch {
          // A failed quiet does not undo wrapup-done.
        }
      }
      return next;
    };
    cursor = await quiet(cursor);
    claude = await quiet(claude);
    if (titlesChanged) {
      writeVariantRuntime(config, worktree, {
        ...previous,
        slug: previous?.slug ?? slug,
        phase,
        chats: {
          ...(cursor.length === 0 ? {} : { cursor }),
          ...(claude.length === 0 ? {} : { claudeCode: claude }),
        },
      });
    }
  }
  return {
    slug,
    reported,
    ...(previous?.phase === undefined ? {} : { previous: previous.phase }),
    phase,
    phaseEmoji: emoji,
    changed,
    ...(chatId === undefined ? {} : { chat: { id: chatId, ...(title === undefined ? {} : { title }) } }),
    emoji: outcome,
  };
};
