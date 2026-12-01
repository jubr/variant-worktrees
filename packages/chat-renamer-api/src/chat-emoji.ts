const PICTOGRAPHIC = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
const LEADING_SPACES = /^\s+/u;

const graphemes = (text: string): string[] =>
  Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), ({ segment }) => segment);

/**
 * The first grapheme of `text` when it is an emoji: a pictographic character with its variation selector, skin tone or
 * zero-width-joined sequence, or a flag. Digits and ASCII symbols are not emoji here, though Unicode lists them as such.
 */
const firstEmoji = (text: string): string | undefined => {
  const [first] = graphemes(text);
  return first !== undefined && PICTOGRAPHIC.test(first) ? first : undefined;
};

/** The title without its leading emoji and the spaces after it. A title that starts with no emoji is returned as is. */
export const withoutLeadingEmoji = (title: string): string => {
  const emoji = firstEmoji(title);
  return emoji === undefined ? title : title.slice(emoji.length).replace(LEADING_SPACES, "");
};

/**
 * `title` with `emoji` in front of it, then one space. A leading emoji of the title is replaced, whatever spaces follow it;
 * a title that already reads `{emoji} {rest}` is returned unchanged.
 *
 * Throws when `emoji` is not exactly one emoji, and when the title is empty once its leading emoji is removed.
 *
 * Specification: openspec/specs/chat-renamer-api/chat-emoji/spec.md
 */
export const withLeadingEmoji = (title: string, emoji: string): string => {
  if (firstEmoji(emoji) !== emoji) {
    throw new Error(`emoji must be exactly one emoji, got ${JSON.stringify(emoji)}`);
  }
  const rest = withoutLeadingEmoji(title).trim();
  if (rest.length === 0) {
    throw new Error("title is empty without its leading emoji; there is nothing to mark");
  }
  return `${emoji} ${rest}`;
};
