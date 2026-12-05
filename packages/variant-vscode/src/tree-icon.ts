/**
 * Specification: openspec/specs/variant-vscode/variants-tree/spec.md
 */

/** The tree draws every row icon in this slot. The glyph is centered, inset so about 1pt of the square shows. */
const SIZE = 16;
const INSET = 2;
const GLYPH = SIZE - INSET * 2;

/** Very light gray. It reads on a dark sidebar. A file icon cannot inherit the theme. */
const FILL = "#E8E8E8";

/** Dark enough to read on `FILL`. The packaged mark's `currentColor` would paint light-on-light. */
const MARK = "#333333";

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const embedMark = (mark: string): string => {
  const inner = mark
    .replace(/^\s*<svg\b[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replaceAll("currentColor", MARK);
  return `<svg x="${INSET}" y="${INSET}" width="${GLYPH}" height="${GLYPH}" viewBox="0 0 24 24">${inner}</svg>`;
};

/** Phase emoji at 25% saturation, or the packaged mark, centered in a light gray square with no outline. */
export const treeIconSvg = (input: { emoji?: string; mark?: string }): string => {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">`;
  const square = `<rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="${FILL}"/>`;
  if ((input.emoji === undefined || input.emoji === "") && input.mark !== undefined) {
    return [open, square, embedMark(input.mark), `</svg>`].join("");
  }
  const emoji = input.emoji ?? "";
  return [
    open,
    `<defs><filter id="phase"><feColorMatrix type="saturate" values="0.25"/></filter></defs>`,
    square,
    `<text filter="url(#phase)" x="${SIZE / 2}" y="${SIZE / 2}" text-anchor="middle" dominant-baseline="central" font-size="${GLYPH}">${escapeXml(emoji)}</text>`,
    `</svg>`,
  ].join("");
};
