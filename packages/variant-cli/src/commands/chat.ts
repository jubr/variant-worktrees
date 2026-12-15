import { command } from "cleye";
import { type ChatEditor, type ChatPhaseResult, createVariantClient, logD, logI, logW, type VariantClient } from "variant-api";
import { SPEC_PHASES, type SpecPhase } from "variant-config";
import { requestChatEmoji } from "variant-ipc";
import { renderHelp } from "../help.js";
import { type OutputFormat, renderOutput, stdoutColor } from "../output.js";
import { printWarnings } from "../warnings.js";

/** The description and flags of `variant chat`, shared by the command and the shell completion scripts. */
export const CHAT_DESCRIPTION = "Report the spec phase of the chat: variant chat phase iterate";
export const CHAT_FLAGS = {
  chatId: {
    type: String,
    description:
      "Chat id; omitted, CURSOR_CONVERSATION_ID, else CLAUDE_CODE_SESSION_ID, else the last chat of the variant",
  },
  editor: { type: String, description: "Where the chat lives: cursor (default) or claudeCode" },
  title: { type: String, description: "Title of the chat to record" },
} as const;

const EDITORS = ["cursor", "claudeCode"] as const;

/** A flag or variable that is missing or empty counts as unset. */
const given = (value: string | undefined): string | undefined =>
  value === undefined || value === "" ? undefined : value;

/** What {@link reportChatPhase} needs besides the client: the variant, the phase and, optionally, the chat. */
export interface ChatPhaseReport {
  slug?: string;
  phase: SpecPhase;
  chatId?: string;
  title?: string;
  editor?: ChatEditor;
}

/**
 * The report of `variant chat phase <phase>` and of the global `--chat-phase` option: finds the chat (`chatId`, else
 * `CURSOR_CONVERSATION_ID`, else `CLAUDE_CODE_SESSION_ID`, else the last chat of the variant), records the phase, asks
 * the editor for the emoji and logs what is missing. The chat is a Claude Code session when `editor` is `claudeCode`
 * or the id came from `CLAUDE_CODE_SESSION_ID`. Returns the result so the caller decides whether to print it.
 */
export const reportChatPhase = async (client: VariantClient, options: ChatPhaseReport): Promise<ChatPhaseResult> => {
  const fromFlag = given(options.chatId);
  const fromCursor = given(process.env.CURSOR_CONVERSATION_ID);
  const fromClaude = given(process.env.CLAUDE_CODE_SESSION_ID);
  const source =
    fromFlag !== undefined
      ? "--chat-id"
      : fromCursor !== undefined
        ? "CURSOR_CONVERSATION_ID"
        : fromClaude !== undefined
          ? "CLAUDE_CODE_SESSION_ID"
          : undefined;
  const chatId = fromFlag ?? fromCursor ?? fromClaude;
  const editor = options.editor ?? (source === "CLAUDE_CODE_SESSION_ID" ? "claudeCode" : "cursor");
  if (chatId !== undefined) {
    logD(`chatId=${chatId} from ${source}${editor === "claudeCode" ? " editor=claudeCode" : ""}`, {
      step: "chat",
    });
  }
  const title = given(options.title);
  const result = await client.chatPhase(options.slug, {
    phase: options.phase,
    editor,
    ...(chatId === undefined ? {} : { chatId }),
    ...(title === undefined ? {} : { title }),
    setEmoji: requestChatEmoji(process.cwd()),
  });
  if (result.chat === undefined) {
    logW(
      "no chat found: set --chat-id, CURSOR_CONVERSATION_ID or CLAUDE_CODE_SESSION_ID; the phase is recorded for the variant only",
      {
        step: "chat",
        slug: result.slug,
      },
    );
  }
  if (result.emoji.status === "failed") {
    logI(`chat emoji not set: ${result.emoji.reason}`, { step: "chat", slug: result.slug });
  }
  return result;
};

/**
 * `variant chat phase <phase>`: records the highest spec phase of the variant and the chat that reported it, and, when
 * the reported phase is that chat's phase and title emoji updates are allowed, asks the editor on the project socket to
 * put that emoji on the chat title. The editor is best
 * effort: without one the command still succeeds.
 *
 * The chat is a Cursor chat, or a Claude Code session when `--editor claudeCode` is given or the id came from
 * `CLAUDE_CODE_SESSION_ID`.
 *
 * Specification: openspec/specs/variant-cli/chat-phase/spec.md
 */
export const chatCommand = (format: OutputFormat, slug?: string) =>
  command(
    {
      name: "chat",
      parameters: ["[action]", "[phase]"],
      help: { description: CHAT_DESCRIPTION, render: renderHelp },
      flags: CHAT_FLAGS,
    },
    async (argv) => {
      const { action, phase } = argv._;
      if (action !== "phase") {
        throw new Error(`Usage: variant chat phase <phase>. Phases: ${SPEC_PHASES.join(", ")}.`);
      }
      if (phase === undefined) {
        throw new Error(`Missing phase. Use one of ${SPEC_PHASES.join(", ")}.`);
      }
      const known = SPEC_PHASES.find((candidate) => candidate === phase);
      if (known === undefined) {
        throw new Error(`Unknown phase: ${phase}. Use one of ${SPEC_PHASES.join(", ")}.`);
      }
      const client = createVariantClient({ worktree: process.env.VARIANT_WORKTREE !== "0" });
      printWarnings(client.config().warnings);
      const editorFlag = given(argv.flags.editor);
      const flagged = EDITORS.find((candidate) => candidate === editorFlag);
      if (editorFlag !== undefined && flagged === undefined) {
        throw new Error(`Unknown editor: ${editorFlag}. Use one of ${EDITORS.join(", ")}.`);
      }
      const result = await reportChatPhase(client, {
        ...(slug === undefined ? {} : { slug }),
        phase: known,
        ...(flagged === undefined ? {} : { editor: flagged }),
        ...(argv.flags.chatId === undefined ? {} : { chatId: argv.flags.chatId }),
        ...(argv.flags.title === undefined ? {} : { title: argv.flags.title }),
      });
      printWarnings(client.config().warnings);
      console.log(
        renderOutput("chat", result, {
          format,
          variantRoot: client.config().variant.root,
          color: stdoutColor(process.stdout, process.env),
        }),
      );
    },
  );
