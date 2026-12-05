/**
 * Specification: openspec/specs/variant-vscode/variants-tree/spec.md
 */

/** The tree draws every row icon in this slot. 1pt is 2px, so the glyph sits inside that ring. */
const SIZE = 16;
const INSET = 2;
const GLYPH = SIZE - INSET * 2;

/** Baked fills. A file icon cannot inherit the theme. */
export type TreeIconTheme = "dark" | "light" | "high-contrast" | "high-contrast-light";

const PALETTE: Record<TreeIconTheme, { fill: string; mark: string }> = {
  /** Dark gray. It reads on a dark sidebar. The mark is light so the wheel stays visible. */
  dark: { fill: "#3C3C3C", mark: "#E6E6E6" },
  /** Darker than a light sidebar, still a light gray. */
  light: { fill: "#D4D4D4", mark: "#333333" },
  "high-contrast": { fill: "#3C3C3C", mark: "#FFFFFF" },
  "high-contrast-light": { fill: "#C4C4C4", mark: "#292929" },
};

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * Where the painted emoji sits. The em square is centered at 8,8, but at 16px on a 2× display
 * the bitmap is left and high of that square. Keys omit the variation selector.
 */
const FITS: Record<string, { x: number; y: number; size: number }> = {
  "▶": { x: 9.5, y: 8.5, size: GLYPH },
  "⏯": { x: 9.5, y: 8.5, size: GLYPH },
  "🔨": { x: 9.75, y: 8.75, size: GLYPH },
  "🧪": { x: 9.25, y: 8.5, size: GLYPH },
  "🚦": { x: 9.25, y: 8.5, size: GLYPH },
  "🟢": { x: 9.5, y: 8.5, size: GLYPH },
  "📦": { x: 9.5, y: 8.5, size: GLYPH },
  "🎁": { x: 9.5, y: 8.5, size: GLYPH },
};

const fitOf = (emoji: string): { x: number; y: number; size: number } =>
  FITS[emoji.replaceAll("\uFE0F", "")] ?? { x: SIZE / 2, y: SIZE / 2, size: GLYPH };

const embedMark = (mark: string, color: string): string => {
  const inner = mark
    .replace(/^\s*<svg\b[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replaceAll("currentColor", color);
  return `<svg x="${INSET}" y="${INSET}" width="${GLYPH}" height="${GLYPH}" viewBox="0 0 24 24">${inner}</svg>`;
};

/** Phase emoji at 25% saturation, or the packaged mark, centered in a gray square with no outline. */
export const treeIconSvg = (input: { emoji?: string; mark?: string; theme?: TreeIconTheme }): string => {
  const { fill, mark: markColor } = PALETTE[input.theme ?? "dark"];
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">`;
  const square = `<rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="${fill}"/>`;
  if ((input.emoji === undefined || input.emoji === "") && input.mark !== undefined) {
    return [open, square, embedMark(input.mark, markColor), `</svg>`].join("");
  }
  const emoji = input.emoji ?? "";
  const fit = fitOf(emoji);
  return [
    open,
    `<defs><filter id="phase"><feColorMatrix type="saturate" values="0.25"/></filter></defs>`,
    square,
    `<text filter="url(#phase)" x="${fit.x}" y="${fit.y}" text-anchor="middle" dominant-baseline="central" font-size="${fit.size}">${escapeXml(emoji)}</text>`,
    `</svg>`,
  ].join("");
};
