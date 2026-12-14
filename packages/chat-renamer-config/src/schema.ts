import { z } from "zod";

import { AWAKE_WHENS, HOOK_SCOPES, TRIGGERS } from "./defaults";
import { isWorktreePrefix } from "./rules";

/** `titleEvent` (default) or `hook`. */
export const triggerSchema = z
  .enum(TRIGGERS)
  .describe("What renames a chat: Cursor's title event, or a beforeSubmitPrompt hook.");

/** `workspace` (default) or `user`. */
export const hookScopeSchema = z
  .enum(HOOK_SCOPES)
  .describe("Where the hook is installed when trigger is hook: the first workspace folder or the user home.");

/** Regular expression sources, in order of precedence. An empty list turns patterns off. */
export const activationPatternsSchema = z
  .array(z.string())
  .describe("Regular expressions tested against each prompt line; the first capture group becomes the chat title.");

/** Worktree directory prefixes including their connector. An empty list turns the derivation off. */
export const worktreePrefixesSchema = z
  .array(z.string().refine(isWorktreePrefix, "worktree prefix must be non-empty and must not contain a path separator"))
  .describe("Worktree directory prefixes including their connector, such as _v-, that name a chat when dragged in.");

/** Days back to rename existing chats. 0 turns it off. */
export const renameExistingDaysSchema = z
  .number()
  .int()
  .min(0)
  .describe("Rename existing chats created within this many days. 0 turns it off.");

/** Lines of the first prompt the title event reads. At least 1. */
export const promptLineLimitSchema = z
  .number()
  .int()
  .min(1)
  .describe("Lines of a chat's first prompt that the title event tests for a rename request. At least 1.");

/** `chatsActive` (default) or `never`. */
export const awakeWhenSchema = z
  .enum(AWAKE_WHENS)
  .describe("When to hold the machine awake: while a chat is active, or never.");

/** Command that holds the machine awake. `${extensionHostPid}` is this extension host's pid. */
export const awakeCmdSchema = z
  .string()
  .min(1)
  .describe("Command that holds the machine awake. ${extensionHostPid} is this extension host's pid.");

/** Seconds to keep caffeinate after the last active chat goes idle. 0 stops at once. */
export const awakeGraceDelaySecsSchema = z
  .number()
  .int()
  .min(0)
  .describe("Seconds to keep the machine awake after the last active chat goes idle. 0 stops at once.");

/** Switches per provider. A provider that is missing is enabled, so one added later is on. */
export const providersEnabledSchema = z
  .strictObject({
    "Claude Code Extension": z.boolean().optional(),
    "Cursor/Grok Build IDE": z.boolean().optional(),
  })
  .describe("Which chat event sources run. A provider that is not listed is enabled; false turns one off.");

/** The full set of chat renamer options. Every option is optional; an absent one takes its default. */
export const ChatRenamerConfigSchema = z.strictObject({
  trigger: triggerSchema.optional(),
  hookScope: hookScopeSchema.optional(),
  activationPatterns: activationPatternsSchema.optional(),
  worktreePrefixes: worktreePrefixesSchema.optional(),
  renameExistingDays: renameExistingDaysSchema.optional(),
  titleEventPromptLines: promptLineLimitSchema.optional(),
  providers: z.strictObject({ enabled: providersEnabledSchema.optional() }).optional(),
  awake: z
    .strictObject({
      when: awakeWhenSchema.optional(),
      cmd: awakeCmdSchema.optional(),
      graceDelaySecs: awakeGraceDelaySecsSchema.optional(),
    })
    .optional(),
});
export type ChatRenamerConfig = z.infer<typeof ChatRenamerConfigSchema>;
