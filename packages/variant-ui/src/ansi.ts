/**
 * SGR (color, bold, dim, italic, underline, reset) becomes spans. Every other escape sequence is dropped.
 *
 * Specification: openspec/specs/variant-ui/variants-view/spec.md
 */

export interface AnsiSpan {
  text: string;
  color?: string;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const COLOR: Record<number, string> = {
  30: "black",
  31: "red",
  32: "green",
  33: "yellow",
  34: "blue",
  35: "magenta",
  36: "cyan",
  37: "white",
};

interface Style {
  color?: string;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
}

const plain = (): Style => ({ bold: false, dim: false, italic: false, underline: false });

const apply = (style: Style, code: number): void => {
  if (code === 0) {
    const next = plain();
    style.color = next.color;
    style.bold = next.bold;
    style.dim = next.dim;
    style.italic = next.italic;
    style.underline = next.underline;
    return;
  }
  if (code === 1) {
    style.bold = true;
  } else if (code === 2) {
    style.dim = true;
  } else if (code === 3) {
    style.italic = true;
  } else if (code === 4) {
    style.underline = true;
  } else if (code === 22) {
    style.bold = false;
    style.dim = false;
  } else if (code === 23) {
    style.italic = false;
  } else if (code === 24) {
    style.underline = false;
  } else if (code === 39) {
    style.color = undefined;
  } else if (COLOR[code] !== undefined) {
    style.color = COLOR[code];
  }
};

/** CSI and single-character escapes. Group 1 is the SGR parameter list when group 2 is `m`. A fresh expression each call, so `lastIndex` cannot leak. */
const escapePattern = (): RegExp => new RegExp(`${String.fromCharCode(27)}(?:\\[([0-9;]*)([@-~])|[@-Z\\\\-_])`, "g");

/** The text with every escape sequence removed, for a filter that compares words. */
export const stripAnsi = (text: string): string => text.replace(escapePattern(), "");

const spanOf = (text: string, style: Style): AnsiSpan => ({
  text,
  ...(style.color === undefined ? {} : { color: style.color }),
  ...(style.bold ? { bold: true } : {}),
  ...(style.dim ? { dim: true } : {}),
  ...(style.italic ? { italic: true } : {}),
  ...(style.underline ? { underline: true } : {}),
});

/** Visible runs of `text` with the SGR style that applies to each. */
export const parseAnsi = (text: string): AnsiSpan[] => {
  const spans: AnsiSpan[] = [];
  const style = plain();
  let cursor = 0;
  for (const match of text.matchAll(escapePattern())) {
    const start = match.index ?? 0;
    if (start > cursor) {
      spans.push(spanOf(text.slice(cursor, start), style));
    }
    const params = match[1];
    const command = match[2];
    if (params !== undefined && command === "m") {
      const codes = params === "" ? [0] : params.split(";").map((part) => Number(part));
      for (const code of codes) {
        if (Number.isFinite(code)) {
          apply(style, code);
        }
      }
    }
    cursor = start + match[0].length;
  }
  if (cursor < text.length) {
    spans.push(spanOf(text.slice(cursor), style));
  }
  return spans;
};
