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

/** Workbench default of `foreground`. A file icon does not inherit `currentColor`. */
const FOREGROUND: Record<TreeIconTheme, string> = {
  dark: "#CCCCCC",
  light: "#616161",
  "high-contrast": "#FFFFFF",
  "high-contrast-light": "#292929",
};

/** The tree draws every row icon in this slot. The glyph sits inside it, shifted left of center. */
const SIZE = 16;
const GLYPH = 14;
const GLYPH_X = 0;
const GLYPH_Y = 1;

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Hairline box at half opacity. Running rows use charts.green; the rest use the text foreground. */
const frame = (running: boolean, theme: TreeIconTheme): string => {
  const stroke = 0.5;
  const inset = stroke / 2;
  const side = SIZE - stroke;
  const color = running ? CHARTS_GREEN[theme] : FOREGROUND[theme];
  return `<rect x="${inset}" y="${inset}" width="${side}" height="${side}" fill="none" stroke="${color}" stroke-opacity="0.5" stroke-width="${stroke}"/>`;
};

const embedMark = (mark: string, color: string): string => {
  const inner = mark
    .replace(/^\s*<svg\b[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replaceAll("currentColor", color);
  return `<svg x="${GLYPH_X}" y="${GLYPH_Y}" width="${GLYPH}" height="${GLYPH}" viewBox="0 0 24 24">${inner}</svg>`;
};

/** Phase emoji at 25% saturation, or the packaged mark, inside a half-transparent hairline box. */
export const treeIconSvg = (input: {
  emoji?: string;
  state: TreeIconState;
  theme: TreeIconTheme;
  mark?: string;
}): string => {
  const running = input.state === "watching" || input.state === "up";
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">`;
  const box = frame(running, input.theme);
  if ((input.emoji === undefined || input.emoji === "") && input.mark !== undefined) {
    return [open, embedMark(input.mark, FOREGROUND[input.theme]), box, `</svg>`].join("");
  }
  const emoji = input.emoji ?? "";
  return [
    open,
    `<defs><filter id="phase"><feColorMatrix type="saturate" values="0.25"/></filter></defs>`,
    `<text filter="url(#phase)" x="1" y="13" font-size="12">${escapeXml(emoji)}</text>`,
    box,
    `</svg>`,
  ].join("");
};
