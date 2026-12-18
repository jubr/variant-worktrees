import type { LogEvent } from "variant-api";
import { LOG_ORIGINS } from "variant-log";

const LEADING_SLUG = /^\[([^\]]+)\] (?=\[)/;

/**
 * The text a VS Code log channel shows after its own level prefix.
 * A slug is the first token, wrapped as `<slug>`. The message is printed unchanged.
 */
const bracket = (slug: string): string => `<${slug}>`;

/** A lifecycle invocation of `variant list` (`list`, `list --verbose`, …). Never written, from any origin. */
export const isListCommandLog = (message: string): boolean => message === "list" || message.startsWith("list ");

const formatVariantLogBody = (event: LogEvent): string => {
  if (event.step !== undefined && event.slug !== undefined) {
    return `${bracket(event.slug)} [${event.step}] ${event.message}`;
  }
  if (event.step !== undefined) {
    return `[${event.step}] ${event.message}`;
  }
  const embedded = LEADING_SLUG.exec(event.message);
  if (embedded) {
    return `${bracket(embedded[1])} ${event.message.slice(embedded[0].length)}`;
  }
  if (event.slug && !event.message.startsWith(`${bracket(event.slug)} `)) {
    return `${bracket(event.slug)} ${event.message}`;
  }
  return event.message;
};

const knownOrigin = (origin: string | undefined): origin is (typeof LOG_ORIGINS)[number] =>
  origin !== undefined && (LOG_ORIGINS as readonly string[]).includes(origin);

export const formatVariantLog = (event: LogEvent): string => {
  const line = formatVariantLogBody(event);
  return knownOrigin(event.origin) ? `${line} @${event.origin}` : line;
};
