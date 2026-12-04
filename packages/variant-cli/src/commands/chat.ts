import { command } from "cleye";
import { createVariantClient, logD, logI, logW } from "variant-api";
import { SPEC_PHASES } from "variant-config";
import { renderHelp } from "../help.js";
import { requestChatEmoji } from "../ipc-vscode.js";
import { type OutputFormat, renderOutput, stdoutColor } from "../output.js";
import { printWarnings } from "../warnings.js";

/** The description and flags of `variant chat`, shared by the command and the shell completion scripts. */
export const CHAT_DESCRIPTION = "Report the spec phase of the chat: variant chat phase iterate";
export const CHAT_FLAGS = {
  chatId: {
    type: String,
    description: "Cursor chat id; omitted, CURSOR_CONVERSATION_ID, else the last chat of the variant",
  },
  title: { type: String, description: "Title of the chat to record" },
} as const;

/** A flag or variable that is missing or empty counts as unset. */
const given = (value: string | undefined): string | undefined =>
  value === undefined || value === "" ? undefined : value;

/**
 * `variant chat phase <phase>`: records the highest spec phase of the variant and the chat that reported it, and, when
 * the reported phase is that chat's phase and title emoji updates are allowed, asks the editor on the project socket to
 * put that emoji on the chat title. The editor is best
 * effort: without one the command still succeeds.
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
      const fromFlag = given(argv.flags.chatId);
      const chatId = fromFlag ?? given(process.env.CURSOR_CONVERSATION_ID);
      if (chatId !== undefined) {
        logD(`chatId=${chatId} from ${fromFlag === undefined ? "CURSOR_CONVERSATION_ID" : "--chat-id"}`, {
          step: "chat",
        });
      }
      const title = given(argv.flags.title);
      const result = await client.chatPhase(slug, {
        phase: known,
        ...(chatId === undefined ? {} : { chatId }),
        ...(title === undefined ? {} : { title }),
        setEmoji: requestChatEmoji(process.cwd()),
      });
      if (result.chat === undefined) {
        logW("no chat found: set --chat-id or CURSOR_CONVERSATION_ID; the phase is recorded for the variant only", {
          step: "chat",
          slug: result.slug,
        });
      }
      if (result.emoji.status === "failed") {
        logI(`chat emoji not set: ${result.emoji.reason}`, { step: "chat", slug: result.slug });
      }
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
