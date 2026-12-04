import { describe, expect, it } from "bun:test";
import { type TreeIconTheme, treeIconSvg } from "./tree-icon.ts";

const textElement = (svg: string): string => svg.match(/<text\b[^>]*>[^<]*<\/text>/)?.[0] ?? "";

const circleElement = (svg: string): string => svg.match(/<circle\b[^>]*\/?>/)?.[0] ?? "";

const circleGeometry = (circle: string): { cx: number; cy: number; r: number } => ({
  cx: Number(circle.match(/\bcx="([^"]+)"/)?.[1]),
  cy: Number(circle.match(/\bcy="([^"]+)"/)?.[1]),
  r: Number(circle.match(/\br="([^"]+)"/)?.[1]),
});

const filterElement = (svg: string): { id: string; body: string } | undefined => {
  const match = svg.match(/<filter\b([^>]*)>([\s\S]*?)<\/filter>/);
  const id = match?.[1]?.match(/\bid="([^"]+)"/)?.[1];
  if (match === undefined || id === undefined) {
    return undefined;
  }
  return { id, body: match[2] ?? "" };
};

const frameElement = (svg: string): string => svg.match(/<rect\b[^>]*stroke="currentColor"[^>]*\/?>/)?.[0] ?? "";

describe("tree icon", () => {
  it("draws a down emoji at quarter saturation, slightly smaller, in a hairline box, and no circle", () => {
    const svg = treeIconSvg({ emoji: "🔨", state: "down", theme: "dark" });
    const text = textElement(svg);
    const filter = filterElement(svg);
    const svgOpen = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
    const frame = frameElement(svg);

    expect(svgOpen).not.toContain("filter");
    expect(text).toContain("🔨");
    expect(text).toContain('font-size="12"');
    expect(filter).toBeDefined();
    expect(text).toContain(`url(#${filter?.id})`);
    expect(filter?.body).toContain('type="saturate"');
    expect(filter?.body).toContain('values="0.25"');
    expect(frame).toContain('stroke-width="0.5"');
    expect(frame).toContain('fill="none"');
    expect(svg).not.toContain("<circle");
  });

  it("adds one filled green dot on a watching emoji, three times larger and snug in the corner", () => {
    const svg = treeIconSvg({ emoji: "🔨", state: "watching", theme: "dark" });
    const circles = svg.match(/<circle\b/g) ?? [];
    const circle = circleElement(svg);
    const { cx, cy, r } = circleGeometry(circle);
    const filter = filterElement(svg);

    expect(svg).toMatch(/viewBox="0 0 16 16"/);
    expect(circles).toHaveLength(1);
    expect(circle).toContain('fill="#89D185"');
    expect(circle).not.toContain("filter");
    expect(filter?.body).not.toContain("<circle");
    expect(r).toBe(6);
    expect(cx + r).toBe(16);
    expect(cy).toBe(r);
    expect(textElement(svg)).toContain(`url(#${filter?.id})`);
    expect(frameElement(svg)).not.toContain("filter");
  });

  it("adds the same filled dot when the emoji is up", () => {
    const svg = treeIconSvg({ emoji: "🔨", state: "up", theme: "dark" });
    const circle = circleElement(svg);

    expect(svg.match(/<circle\b/g)).toHaveLength(1);
    expect(circle).toContain('fill="#89D185"');
    expect(circle).not.toContain("filter");
    expect(textElement(svg)).toContain("🔨");
  });

  it("fills the running dot with the default charts.green of the theme kind", () => {
    const fills: Record<TreeIconTheme, string> = {
      dark: "#89D185",
      light: "#388A34",
      "high-contrast": "#89D185",
      "high-contrast-light": "#374e06",
    };

    for (const theme of Object.keys(fills) as TreeIconTheme[]) {
      expect(circleElement(treeIconSvg({ emoji: "🔨", state: "up", theme }))).toContain(`fill="${fills[theme]}"`);
    }
  });

  it("draws a running row with no emoji as the packaged mark plus the dot", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ state: "up", theme: "light", mark });
    const size = Number(mark.match(/viewBox="0 0 ([0-9.]+)/)?.[1]);
    const { cx, cy, r } = circleGeometry(circleElement(svg));

    expect(svg).toContain('<svg x="1" y="1" width="14" height="14" viewBox="0 0 24 24">');
    expect(svg.match(/<circle\b/g)).toHaveLength(1);
    expect(circleElement(svg)).toContain('fill="#388A34"');
    expect(circleElement(svg)).not.toContain("filter");
    expect(svg).not.toContain("feColorMatrix");
    expect(frameElement(svg)).toContain('stroke="currentColor"');
    expect(r).toBe(6);
    expect(cx + r).toBe(16);
    expect(cy).toBe(r);
    expect(size).toBe(24);
  });

  it("frames a down mark with no dot", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ state: "down", theme: "dark", mark });

    expect(svg).toContain('width="14"');
    expect(frameElement(svg)).toContain('stroke-width="0.5"');
    expect(svg).not.toContain("<circle");
    expect(svg).not.toContain("feColorMatrix");
  });

  it("adds the same mark dot when a row with no emoji is watching", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ state: "watching", theme: "dark", mark });

    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(circleElement(svg)).toContain('fill="#89D185"');
    expect(circleGeometry(circleElement(svg)).r).toBe(6);
  });
});
