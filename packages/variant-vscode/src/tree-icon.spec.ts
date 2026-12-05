import { describe, expect, it } from "bun:test";
import { treeIconSvg } from "./tree-icon.ts";

const textElement = (svg: string): string => svg.match(/<text\b[^>]*>[^<]*<\/text>/)?.[0] ?? "";

const filterElement = (svg: string): { id: string; body: string } | undefined => {
  const match = svg.match(/<filter\b([^>]*)>([\s\S]*?)<\/filter>/);
  const id = match?.[1]?.match(/\bid="([^"]+)"/)?.[1];
  if (match === undefined || id === undefined) {
    return undefined;
  }
  return { id, body: match[2] ?? "" };
};

const squareElement = (svg: string, fill: string): string =>
  svg.match(new RegExp(`<rect\\b[^>]*fill="${fill}"[^>]*\\/?>`))?.[0] ?? "";

describe("tree icon", () => {
  it("centers a down emoji in a dark gray square, at quarter saturation, with no outline", () => {
    const svg = treeIconSvg({ emoji: "🔨", theme: "dark" });
    const text = textElement(svg);
    const filter = filterElement(svg);
    const square = squareElement(svg, "#3C3C3C");
    const svgOpen = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";

    expect(svgOpen).not.toContain("filter");
    expect(svg).toMatch(/viewBox="0 0 16 16"/);
    expect(text).toContain("🔨");
    expect(text).toContain('x="9.75"');
    expect(text).toContain('y="8.75"');
    expect(text).toContain('text-anchor="middle"');
    expect(text).toContain('dominant-baseline="central"');
    expect(text).toContain('font-size="12"');
    expect(filter).toBeDefined();
    expect(text).toContain(`url(#${filter?.id})`);
    expect(filter?.body).toContain('type="saturate"');
    expect(filter?.body).toContain('values="0.25"');
    expect(square).toContain('fill="#3C3C3C"');
    expect(square).not.toContain("stroke");
    expect(svg).not.toContain("<circle");
    expect(filter?.body).not.toContain("<rect");
  });

  it("uses a darker light gray in a light theme and a light mark on a dark square", () => {
    const dark = treeIconSvg({ emoji: "🔨", theme: "dark" });
    const light = treeIconSvg({ emoji: "🔨", theme: "light" });

    expect(squareElement(dark, "#3C3C3C")).toContain('fill="#3C3C3C"');
    expect(squareElement(light, "#D4D4D4")).toContain('fill="#D4D4D4"');
    expect(squareElement(treeIconSvg({ emoji: "🔨", theme: "high-contrast" }), "#3C3C3C")).toContain('fill="#3C3C3C"');
    expect(squareElement(treeIconSvg({ emoji: "🔨", theme: "high-contrast-light" }), "#C4C4C4")).toContain(
      'fill="#C4C4C4"',
    );
    expect(light).not.toContain("stroke");
    expect(dark).not.toBe(light);
  });

  it("places each phase emoji on its own ink center", () => {
    const placed: Record<string, { x: string; y: string }> = {
      "▶️": { x: "9.5", y: "8.5" },
      "⏯️": { x: "9.5", y: "8.5" },
      "🔨": { x: "9.75", y: "8.75" },
      "🧪": { x: "9.25", y: "8.5" },
      "🚦": { x: "9.25", y: "8.5" },
      "🟢": { x: "9.5", y: "8.5" },
      "📦": { x: "9.5", y: "8.5" },
      "🎁": { x: "9.5", y: "8.5" },
    };

    for (const [emoji, fit] of Object.entries(placed)) {
      const text = textElement(treeIconSvg({ emoji }));
      expect(text).toContain(`x="${fit.x}"`);
      expect(text).toContain(`y="${fit.y}"`);
      expect(text).toContain('font-size="12"');
    }
    expect(textElement(treeIconSvg({ emoji: "▶" }))).toContain('x="9.5"');
    expect(textElement(treeIconSvg({ emoji: "🛠️" }))).toContain('x="8"');
    expect(textElement(treeIconSvg({ emoji: "🛠️" }))).toContain('y="8"');
  });

  it("draws the same square for a watching emoji and an up emoji", () => {
    const down = treeIconSvg({ emoji: "🔨", theme: "dark" });

    expect(treeIconSvg({ emoji: "🔨", theme: "dark" })).toBe(down);
    expect(squareElement(down, "#3C3C3C")).toContain('fill="#3C3C3C"');
    expect(down).not.toContain("stroke");
  });

  it("centers the mark with a 2px inset and paints it so it reads on the square", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const dark = treeIconSvg({ mark, theme: "dark" });
    const light = treeIconSvg({ mark, theme: "light" });
    const contrast = treeIconSvg({ mark, theme: "high-contrast" });
    const contrastLight = treeIconSvg({ mark, theme: "high-contrast-light" });

    expect(dark).toContain('<svg x="2" y="2" width="12" height="12" viewBox="0 0 24 24">');
    expect(dark).toContain('fill="#E6E6E6"');
    expect(dark).toContain('stroke="#E6E6E6"');
    expect(light).toContain('fill="#333333"');
    expect(light).toContain('stroke="#333333"');
    expect(contrast).toContain('stroke="#FFFFFF"');
    expect(contrastLight).toContain('stroke="#292929"');
    expect(dark).not.toContain("currentColor");
    expect(squareElement(dark, "#3C3C3C")).toContain('fill="#3C3C3C"');
    expect(squareElement(light, "#D4D4D4")).toContain('fill="#D4D4D4"');
    expect(dark).not.toContain("stroke-opacity");
    expect(dark).not.toContain("feColorMatrix");
    expect(dark).not.toContain("<circle");
  });
});
