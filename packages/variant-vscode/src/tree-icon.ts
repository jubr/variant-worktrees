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

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const runningDot = (theme: TreeIconTheme, size = 16): string => {
  const radius = size / 8;
  return `<circle cx="${size - radius}" cy="${radius}" r="${radius}" fill="${CHARTS_GREEN[theme]}"/>`;
};

const appendDot = (svg: string, theme: TreeIconTheme): string => {
  const size = Number(svg.match(/viewBox="0 0 ([0-9.]+)/)?.[1] ?? "16");
  return svg.replace(/<\/svg>\s*$/, `${runningDot(theme, size)}</svg>`);
};

/** Phase emoji at 50% saturation, or the packaged mark with a running dot. */
export const treeIconSvg = (input: {
  emoji?: string;
  state: TreeIconState;
  theme: TreeIconTheme;
  mark?: string;
}): string => {
  const running = input.state === "watching" || input.state === "up";
  if ((input.emoji === undefined || input.emoji === "") && running && input.mark !== undefined) {
    return appendDot(input.mark, input.theme);
  }
  const emoji = input.emoji ?? "";
  const dot = running ? runningDot(input.theme) : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16">`,
    `<defs><filter id="phase"><feColorMatrix type="saturate" values="0.5"/></filter></defs>`,
    `<text filter="url(#phase)" x="0" y="14" font-size="14">${escapeXml(emoji)}</text>`,
    dot,
    `</svg>`,
  ].join("");
};
