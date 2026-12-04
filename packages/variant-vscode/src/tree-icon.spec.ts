import { describe, expect, it } from "bun:test";
import { type TreeIconTheme, treeIconSvg } from "./tree-icon.ts";

const textElement = (svg: string): string => svg.match(/<text\b[^>]*>[^<]*<\/text>/)?.[0] ?? "";

const filterElement = (svg: string): { id: string; body: string } | undefined => {
  const match = svg.match(/<filter\b([^>]*)>([\s\S]*?)<\/filter>/);
  const id = match?.[1]?.match(/\bid="([^"]+)"/)?.[1];
  if (match === undefined || id === undefined) {
    return undefined;
  }
  return { id, body: match[2] ?? "" };
};

const frameElement = (svg: string): string => svg.match(/<rect\b[^>]*stroke-width="0.5"[^>]*\/?>/)?.[0] ?? "";

describe("tree icon", () => {
  it("draws a down emoji at quarter saturation, shifted left, in a half-transparent box, and no circle", () => {
    const svg = treeIconSvg({ emoji: "🔨", state: "down", theme: "dark" });
    const text = textElement(svg);
    const filter = filterElement(svg);
    const svgOpen = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
    const frame = frameElement(svg);

    expect(svgOpen).not.toContain("filter");
    expect(text).toContain("🔨");
    expect(text).toContain('x="1"');
    expect(text).toContain('font-size="12"');
    expect(filter).toBeDefined();
    expect(text).toContain(`url(#${filter?.id})`);
    expect(filter?.body).toContain('type="saturate"');
    expect(filter?.body).toContain('values="0.25"');
    expect(frame).toContain('stroke="#CCCCCC"');
    expect(frame).toContain('stroke-opacity="0.5"');
    expect(frame).toContain('fill="none"');
    expect(svg).not.toContain("<circle");
  });

  it("turns the box outline green while watching, with no dot", () => {
    const svg = treeIconSvg({ emoji: "🔨", state: "watching", theme: "dark" });
    const frame = frameElement(svg);
    const filter = filterElement(svg);

    expect(svg).toMatch(/viewBox="0 0 16 16"/);
    expect(svg).not.toContain("<circle");
    expect(frame).toContain('stroke="#89D185"');
    expect(frame).toContain('stroke-opacity="0.5"');
    expect(frame).not.toContain("filter");
    expect(filter?.body).not.toContain("<rect");
    expect(textElement(svg)).toContain(`url(#${filter?.id})`);
    expect(textElement(svg)).toContain('x="1"');
  });

  it("turns the box outline green when the emoji is up", () => {
    const svg = treeIconSvg({ emoji: "🔨", state: "up", theme: "dark" });

    expect(svg).not.toContain("<circle");
    expect(frameElement(svg)).toContain('stroke="#89D185"');
    expect(textElement(svg)).toContain("🔨");
  });

  it("paints the running outline with the default charts.green of the theme kind", () => {
    const strokes: Record<TreeIconTheme, string> = {
      dark: "#89D185",
      light: "#388A34",
      "high-contrast": "#89D185",
      "high-contrast-light": "#374e06",
    };

    for (const theme of Object.keys(strokes) as TreeIconTheme[]) {
      expect(frameElement(treeIconSvg({ emoji: "🔨", state: "up", theme }))).toContain(`stroke="${strokes[theme]}"`);
    }
  });

  it("draws a running row with no emoji as the mark shifted left inside a green box", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ state: "up", theme: "light", mark });

    expect(svg).toContain('<svg x="0" y="1" width="14" height="14" viewBox="0 0 24 24">');
    expect(svg).not.toContain("<circle");
    expect(svg).not.toContain("feColorMatrix");
    expect(frameElement(svg)).toContain('stroke="#388A34"');
    expect(frameElement(svg)).toContain('stroke-opacity="0.5"');
  });

  it("frames a down mark in a half-transparent text-color box", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ state: "down", theme: "dark", mark });

    expect(svg).toContain('<svg x="0" y="1" width="14" height="14" viewBox="0 0 24 24">');
    expect(frameElement(svg)).toContain('stroke="#CCCCCC"');
    expect(frameElement(svg)).toContain('stroke-opacity="0.5"');
    expect(svg).toContain('fill="#CCCCCC"');
    expect(svg).toContain('stroke="#CCCCCC"');
    expect(svg).not.toContain("currentColor");
    expect(svg).not.toContain("<circle");
    expect(svg).not.toContain("feColorMatrix");
  });

  it("paints the down outline with the default foreground of the theme kind", () => {
    const strokes: Record<TreeIconTheme, string> = {
      dark: "#CCCCCC",
      light: "#616161",
      "high-contrast": "#FFFFFF",
      "high-contrast-light": "#292929",
    };

    for (const theme of Object.keys(strokes) as TreeIconTheme[]) {
      expect(frameElement(treeIconSvg({ emoji: "🔨", state: "down", theme }))).toContain(`stroke="${strokes[theme]}"`);
    }
  });

  it("uses the same green outline when a row with no emoji is watching", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ state: "watching", theme: "dark", mark });

    expect(svg).not.toContain("<circle");
    expect(svg).not.toContain("currentColor");
    expect(svg).toContain('fill="#CCCCCC"');
    expect(frameElement(svg)).toContain('stroke="#89D185"');
  });

  it("paints a down mark with the foreground of the theme kind", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const fills: Record<TreeIconTheme, string> = {
      dark: "#CCCCCC",
      light: "#616161",
      "high-contrast": "#FFFFFF",
      "high-contrast-light": "#292929",
    };

    for (const theme of Object.keys(fills) as TreeIconTheme[]) {
      const svg = treeIconSvg({ state: "down", theme, mark });
      expect(svg).toContain(`fill="${fills[theme]}"`);
      expect(svg).not.toContain("currentColor");
      expect(frameElement(svg)).toContain(`stroke="${fills[theme]}"`);
    }
  });
});
