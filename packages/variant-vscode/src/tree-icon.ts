/**
 * Specification: openspec/specs/variant-vscode/variants-tree/spec.md
 */
export type TreeIconTheme = "dark" | "light" | "high-contrast" | "high-contrast-light";

export type TreeIconState = "watching" | "up" | "down";

const CHARTS_GREEN: Record<TreeIconTheme, string> = {
  dark: "#89D185",
  light: "#388A34",
  "high-contrast": "#89D185",
  "high-contrast-light": "#374e06",
};

/** The tree draws every row icon in this slot. The glyph sits inside it, a little smaller. */
const SIZE = 16;
const GLYPH = 14;
const GLYPH_AT = (SIZE - GLYPH) / 2;

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Hairline box in the text foreground. The stroke stays inside the slot. */
const frame = (): string => {
  const stroke = 0.5;
  const inset = stroke / 2;
  const side = SIZE - stroke;
  return `<rect x="${inset}" y="${inset}" width="${side}" height="${side}" fill="none" stroke="currentColor" stroke-width="${stroke}"/>`;
};

/** Three times the old eighth-of-the-slot dot, flush with the top and right edges. */
const runningDot = (theme: TreeIconTheme): string => {
  const radius = (SIZE / 8) * 3;
  return `<circle cx="${SIZE - radius}" cy="${radius}" r="${radius}" fill="${CHARTS_GREEN[theme]}"/>`;
};

const embedMark = (mark: string): string => {
  const inner = mark.replace(/^\s*<svg\b[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return `<svg x="${GLYPH_AT}" y="${GLYPH_AT}" width="${GLYPH}" height="${GLYPH}" viewBox="0 0 24 24">${inner}</svg>`;
};

/** Phase emoji at 25% saturation, or the packaged mark, inside a hairline text-color box. */
export const treeIconSvg = (input: {
  emoji?: string;
  state: TreeIconState;
  theme: TreeIconTheme;
  mark?: string;
}): string => {
  const running = input.state === "watching" || input.state === "up";
  const dot = running ? runningDot(input.theme) : "";
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">`;
  if ((input.emoji === undefined || input.emoji === "") && input.mark !== undefined) {
    return [open, embedMark(input.mark), frame(), dot, `</svg>`].join("");
  }
  const emoji = input.emoji ?? "";
  return [
    open,
    `<defs><filter id="phase"><feColorMatrix type="saturate" values="0.25"/></filter></defs>`,
    `<text filter="url(#phase)" x="2" y="13" font-size="12">${escapeXml(emoji)}</text>`,
    frame(),
    dot,
    `</svg>`,
  ].join("");
};
