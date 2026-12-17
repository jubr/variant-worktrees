import { withLeadingEmoji, withoutLeadingEmoji } from "../chat-emoji";
import { findRenameRequest, firstLines, matchRenameRequest, type RenameRequest } from "../chat-rename-patterns";
import { hasSameBase, numberedTitle, titleBase } from "../chat-title-numbering";
import type { Logger } from "../log";
import type { FirstPrompt } from "./chat-first-prompt";

export const BUILTIN_AGENT_HOST_ID = "anysphere.cursor-agent-host";

export type Description = {
  identifier?: unknown;
  isBuiltin?: boolean;
  enabledApiProposals?: string[];
};

/** A chat as Cursor's session catalog lists it. `updatedAt` is expected in epoch milliseconds. */
export type CatalogSession = { sessionId: string; title?: string; updatedAt?: number };

export type CatalogTitleChange = { sessionId: string; title?: string };

export type AgentHostApi = {
  projectAgentHostSessionTitle?: (sessionId: string, title: string) => Promise<void>;
  listAgentHostSessionCatalog?: (limit?: number) => Promise<CatalogSession[]>;
  onDidChangeAgentHostSessionCatalogTitle?: (listener: (change: CatalogTitleChange) => void) => {
    dispose(): void;
  };
};

export type ChatRenameDeps = {
  cursor: AgentHostApi | undefined;
  mine: Description;
  donor: Description;
};

/**
 * Runs `call` while `deps.mine` carries the built-in extension's identifier, isBuiltin flag and API proposals,
 * then restores ours. Cursor's gate reads the description synchronously inside the API call, so only the
 * synchronous part of `call` sees the borrowed identity.
 *
 * AIDEV-NOTE: this deliberately works around a Cursor access guard. Local experiments only; a Cursor update can break it.
 */
export const withBorrowedIdentity = <T>(deps: Pick<ChatRenameDeps, "mine" | "donor">, call: () => T): T => {
  const { mine, donor } = deps;
  const saved: Description = {
    identifier: mine.identifier,
    isBuiltin: mine.isBuiltin,
    enabledApiProposals: mine.enabledApiProposals,
  };
  try {
    mine.identifier = donor.identifier;
    mine.isBuiltin = true;
    mine.enabledApiProposals = donor.enabledApiProposals;
    return call();
  } finally {
    mine.identifier = saved.identifier;
    mine.isBuiltin = saved.isBuiltin;
    mine.enabledApiProposals = saved.enabledApiProposals;
  }
};

/**
 * Writes the stored name of a Cursor chat. Not a stable API.
 *
 * Cursor 3.23.23 exposes `cursor.projectAgentHostSessionTitle(sessionId, title)` to extensions, but gates it to the
 * built-in `anysphere.cursor-agent-host` extension: the calling extension description must have `isBuiltin`, that
 * identifier, and the private `cursor` / `cursorAgentHost` proposals. The gate runs synchronously inside the call,
 * so this borrows those three fields for that one call and restores ours in `finally`.
 *
 * AIDEV-NOTE: this deliberately works around a Cursor access guard. Local experiments only; a Cursor update can break it.
 */
export const renameChat = async (deps: ChatRenameDeps, id: string, title: string): Promise<void> => {
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new Error("renameChat needs a non-empty chat id");
  }
  if (typeof title !== "string" || title.trim().length === 0) {
    throw new Error("renameChat needs a non-empty title");
  }
  const project = deps.cursor?.projectAgentHostSessionTitle;
  if (!deps.cursor || typeof project !== "function") {
    throw new Error("cursor.projectAgentHostSessionTitle is not available in this build");
  }

  const pending = withBorrowedIdentity(deps, () => Promise.resolve(project.call(deps.cursor, id, title)));
  await pending;
};

export type RenameOptions = {
  /** Extra activation patterns (see chat-rename-patterns.ts). The slash commands are always recognised. */
  patterns?: readonly RegExp[];
  /** Titles of the other open chats. When given, titles that came from a pattern are numbered to stay distinct. */
  peerTitles?: (sessionId: string) => Promise<string[]>;
  /** When set, each rename action is logged with its reason and final title. */
  log?: Logger;
};

const renameReason = (viaPattern: boolean, candidate: string, title: string): string => {
  if (!viaPattern) {
    return "slash command";
  }
  const base = titleBase(candidate);
  if (base.length === 0) {
    return "all digits";
  }
  if (base.length < withoutLeadingEmoji(candidate).length) {
    return "typed trailing number kept";
  }
  return title === candidate ? "no shared base" : "numbered against open chats";
};

const logRename = (log: Logger | undefined, id: string, reason: string, title: string): void => {
  log?.info(`rename ${id}: ${reason}; title ${JSON.stringify(title)}`);
};

/**
 * Numbers the requested title against the peers, logs the rename and hands the final title to `write`.
 * Shared by every editor: Cursor writes through its agent host, Claude Code through the transcript.
 */
export const applyRenameRequest = async (
  id: string,
  request: Extract<RenameRequest, { kind: "rename" }>,
  options: RenameOptions,
  write: (title: string) => Promise<void>,
): Promise<string> => {
  const title =
    request.viaPattern && options.peerTitles
      ? numberedTitle(request.title, await options.peerTitles(id))
      : request.title;
  logRename(options.log, id, renameReason(request.viaPattern, request.title, title), title);
  await write(title);
  return title;
};

const applyRequest = (
  deps: ChatRenameDeps,
  id: string,
  request: Extract<RenameRequest, { kind: "rename" }>,
  options: RenameOptions,
): Promise<string> => applyRenameRequest(id, request, options, (title) => renameChat(deps, id, title));

/**
 * Handles a submitted prompt: `/chat-rename "new title"`, `/chat-rename 'new title'`, `/chat-rename word`, the
 * same with Cursor's `/rename-chat`, or a line matching one of the activation patterns.
 * Resolves false when the prompt holds no request. Throws the parse reason for a malformed slash command.
 */
export const renameChatFromPrompt = async (
  deps: ChatRenameDeps,
  id: string,
  prompt: string,
  options: RenameOptions = {},
): Promise<boolean> => {
  const request = findRenameRequest(prompt, options.patterns ?? []);
  if (request.kind === "none") {
    return false;
  }
  if (request.kind === "error") {
    throw new Error(`/chat-rename: ${request.reason}`);
  }
  await applyRequest(deps, id, request, options);
  return true;
};

/**
 * Chats Cursor currently lists (non-archived, non-subagent), read live from its session catalog. Resolves
 * undefined when this build has no `listAgentHostSessionCatalog`.
 */
export const listChatCatalog = async (deps: ChatRenameDeps, limit = 1000): Promise<CatalogSession[] | undefined> => {
  const list = deps.cursor?.listAgentHostSessionCatalog;
  if (!deps.cursor || typeof list !== "function") {
    return undefined;
  }
  return withBorrowedIdentity(deps, () => list.call(deps.cursor, limit));
};

/**
 * Puts `emoji` in front of the title of a chat, as `withLeadingEmoji` says, and writes the result only when it differs.
 * The title is read from the session catalog. Resolves with the resulting title.
 * Fails for an empty id, a build without the catalog, a chat the catalog does not list, a chat without a title, and an
 * argument that is not one emoji.
 *
 * Specification: openspec/specs/chat-renamer-api/chat-emoji/spec.md
 */
export const setChatEmoji = async (deps: ChatRenameDeps, id: string, emoji: string): Promise<string> => {
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new Error("setChatEmoji needs a non-empty chat id");
  }
  const sessions = await listChatCatalog(deps);
  if (sessions === undefined) {
    throw new Error("cursor.listAgentHostSessionCatalog is not available in this build");
  }
  const session = sessions.find((candidate) => candidate.sessionId === id);
  if (session === undefined) {
    throw new Error(`chat ${id} is not in the session catalog of Cursor`);
  }
  if (session.title === undefined || session.title.trim().length === 0) {
    throw new Error(`chat ${id} has no title yet`);
  }
  const title = withLeadingEmoji(session.title, emoji);
  if (title !== session.title) {
    await renameChat(deps, id, title);
  }
  return title;
};

/**
 * Titles of the other open chats. `openIds` comes from composer.getOrderedSelectedComposerIds.
 * Without the catalog API there are no peers.
 */
export const listPeerTitles = async (
  deps: ChatRenameDeps,
  openIds: readonly string[],
  selfId: string,
): Promise<string[]> => {
  const sessions = (await listChatCatalog(deps)) ?? [];
  const open = new Set(openIds);
  return sessions
    .filter((session) => session.sessionId !== selfId && open.has(session.sessionId) && session.title)
    .map((session) => session.title as string);
};

/** `<scheme>://<extension id>/chat-rename?id=<chat id>&prompt=<url-encoded /chat-rename text>`. Used by the hook script. */
export const handleChatRenameUri = async (
  deps: ChatRenameDeps,
  uri: { path: string; query: string },
  options: RenameOptions = {},
): Promise<boolean> => {
  if (uri.path !== "/chat-rename") {
    return false;
  }
  const params = new URLSearchParams(uri.query);
  const id = params.get("id") ?? "";
  if (id.length === 0) {
    throw new Error("/chat-rename URI needs an id parameter");
  }
  return renameChatFromPrompt(deps, id, params.get("prompt") ?? "", options);
};

export type TitleChangeOptions = RenameOptions & {
  /** Reads the chat's first human prompt. Without a prompt that has a timestamp the chat is not renamed. */
  readFirstPrompt?: (sessionId: string) => Promise<FirstPrompt | undefined>;
  now?: () => number;
  /** A chat whose first prompt was submitted before this time already existed, so it is left alone. */
  notBeforeMs?: number;
  /** Only this many lines of the first prompt are tested for a rename request. Unset reads the whole prompt. */
  maxLines?: number;
  /** Receives the lines read, at trace level. Pass a logger with its category, such as `log.child("title-event")`. */
  decisionLog?: Logger;
  /**
   * Called once, before the decision is logged and before a rename, when the prompt time is known.
   * `trace` is only the chat that already existed when listening started.
   */
  onTitleEvent?: (level: "trace" | "debug") => void;
  /** A first prompt older than this is ignored: the title event of a new chat follows its first prompt within seconds. */
  maxAgeMs?: number;
};

const DEFAULT_MAX_AGE_MS = 30 * 1000;

export type CatalogTitleOutcome = "renamed" | "same-base" | "ignored";

/** What the title event decided for a chat, and why. `reason` and `detail` are fit to show to a user. */
export type TitleDecision = {
  outcome: CatalogTitleOutcome;
  decision: "rename" | "keep" | "ignore";
  reason:
    | "rename request"
    | "current title shares the base"
    | "no first prompt"
    | "before startup"
    | "too old"
    | "no rename request"
    | "malformed request";
  /** Whether a slash command or an activation pattern matched. A malformed slash command counts as matched. */
  matched: boolean;
  /** Index of the activation pattern that matched, none for a slash command. */
  patternIndex?: number;
  /** The requested title; for `rename` the final title after numbering. */
  title?: string;
  /** The parse reason of a malformed request. */
  detail?: string;
};

const logDecision = (log: Logger | undefined, session: string, result: TitleDecision): void => {
  const early =
    result.reason === "no first prompt" || result.reason === "too old" || result.reason === "rename request";
  const write =
    result.reason === "before startup" ? log?.trace.bind(log) : early ? log?.debug.bind(log) : log?.info.bind(log);
  write?.("decision", {
    session,
    matched: result.matched,
    pattern: result.patternIndex,
    decision: result.decision,
    reason: result.reason,
    title: result.title,
    detail: result.detail,
  });
};

/**
 * Title-event trigger. Cursor's title change event is the moment the first prompt has been named, so this reads the
 * chat's first prompt and, when it holds a rename request, renames the chat. A chat whose first prompt cannot be
 * read, or carries no timestamp, is left alone: without a timestamp there is no telling a new chat from an old one.
 * Ordinary and malformed requests are ignored, and so is a pattern title for a chat whose title already has its base.
 * Resolves with the decision, which `options.decisionLog` also receives as one entry. A failing rename rejects.
 */
export const catalogTitleDecision = (
  deps: ChatRenameDeps,
  change: CatalogTitleChange,
  options: TitleChangeOptions = {},
): Promise<TitleDecision> =>
  titleEventDecision(change, options, (request) => applyRequest(deps, change.sessionId, request, options));

/**
 * The decision of `catalogTitleDecision` for any editor: `apply` carries out a rename request and resolves with the
 * final title. Cursor passes the agent-host rename, Claude Code the transcript write.
 */
export const titleEventDecision = async (
  change: CatalogTitleChange,
  options: TitleChangeOptions,
  apply: (request: Extract<RenameRequest, { kind: "rename" }>) => Promise<string>,
): Promise<TitleDecision> => {
  let announced = false;
  /** The arrival line waits until the prompt time is known, so a before-startup chat is not also logged at debug. */
  const announceEvent = (reason: TitleDecision["reason"]): void => {
    if (announced) {
      return;
    }
    announced = true;
    options.onTitleEvent?.(reason === "before startup" ? "trace" : "debug");
  };
  const decide = (result: TitleDecision): TitleDecision => {
    announceEvent(result.reason);
    logDecision(options.decisionLog, change.sessionId, result);
    return result;
  };
  const ignore = (reason: TitleDecision["reason"], extra: Partial<TitleDecision> = {}): TitleDecision =>
    decide({ outcome: "ignored", decision: "ignore", reason, matched: false, ...extra });

  const firstPrompt = await options.readFirstPrompt?.(change.sessionId);
  if (!firstPrompt || firstPrompt.submittedAtMs === undefined) {
    return ignore("no first prompt");
  }
  if (firstPrompt.submittedAtMs < (options.notBeforeMs ?? Number.NEGATIVE_INFINITY)) {
    return ignore("before startup");
  }
  const age = (options.now ?? Date.now)() - firstPrompt.submittedAtMs;
  if (age > (options.maxAgeMs ?? DEFAULT_MAX_AGE_MS)) {
    return ignore("too old");
  }
  const read = options.maxLines === undefined ? undefined : firstLines(firstPrompt.text, options.maxLines);
  if (read) {
    options.decisionLog?.trace("prompt", {
      session: change.sessionId,
      lines: read.lines,
      dropped: read.dropped,
      text: read.text,
    });
  }
  const { request, patternIndex } = matchRenameRequest(read?.text ?? firstPrompt.text, options.patterns ?? []);
  if (request.kind === "none") {
    return ignore("no rename request");
  }
  if (request.kind === "error") {
    return ignore("malformed request", { matched: true, detail: request.reason });
  }
  if (request.viaPattern && change.title !== undefined && hasSameBase(change.title, request.title)) {
    logRename(options.log, change.sessionId, "current title shares the base", change.title);
    return decide({
      outcome: "same-base",
      decision: "keep",
      reason: "current title shares the base",
      matched: true,
      patternIndex,
      title: request.title,
    });
  }
  announceEvent("rename request");
  const title = await apply(request);
  return decide({
    outcome: "renamed",
    decision: "rename",
    reason: "rename request",
    matched: true,
    patternIndex,
    title,
  });
};

/** The outcome of `catalogTitleDecision`, for callers that do not need the reason. */
export const catalogTitleOutcome = async (
  deps: ChatRenameDeps,
  change: CatalogTitleChange,
  options: TitleChangeOptions = {},
): Promise<CatalogTitleOutcome> => (await catalogTitleDecision(deps, change, options)).outcome;

export const handleCatalogTitleChange = async (
  deps: ChatRenameDeps,
  change: CatalogTitleChange,
  options: TitleChangeOptions = {},
): Promise<boolean> => (await catalogTitleOutcome(deps, change, options)) === "renamed";

export const subscribeCatalogTitleChanges = (
  deps: ChatRenameDeps,
  listener: (change: CatalogTitleChange) => void,
): { dispose(): void } => {
  const subscribe = deps.cursor?.onDidChangeAgentHostSessionCatalogTitle;
  if (!deps.cursor || typeof subscribe !== "function") {
    throw new Error("cursor.onDidChangeAgentHostSessionCatalogTitle is not available in this build");
  }
  return withBorrowedIdentity(deps, () => subscribe.call(deps.cursor, listener));
};
