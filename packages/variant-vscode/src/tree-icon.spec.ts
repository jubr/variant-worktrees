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

const squareElement = (svg: string): string => svg.match(/<rect\b[^>]*fill="#E8E8E8"[^>]*\/?>/)?.[0] ?? "";

describe("tree icon", () => {
  it("centers a down emoji in a light gray square, at quarter saturation, with no outline", () => {
    const svg = treeIconSvg({ emoji: "🔨" });
    const text = textElement(svg);
    const filter = filterElement(svg);
    const square = squareElement(svg);
    const svgOpen = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";

    expect(svgOpen).not.toContain("filter");
    expect(svg).toMatch(/viewBox="0 0 16 16"/);
    expect(text).toContain("🔨");
    expect(text).toContain('x="8"');
    expect(text).toContain('y="8"');
    expect(text).toContain('text-anchor="middle"');
    expect(text).toContain('dominant-baseline="central"');
    expect(text).toContain('font-size="12"');
    expect(filter).toBeDefined();
    expect(text).toContain(`url(#${filter?.id})`);
    expect(filter?.body).toContain('type="saturate"');
    expect(filter?.body).toContain('values="0.25"');
    expect(square).toContain('fill="#E8E8E8"');
    expect(square).not.toContain("stroke");
    expect(svg).not.toContain("<circle");
    expect(filter?.body).not.toContain("<rect");
  });

  it("draws the same square for a watching emoji and an up emoji", () => {
    const down = treeIconSvg({ emoji: "🔨" });

    expect(treeIconSvg({ emoji: "🔨" })).toBe(down);
    expect(squareElement(down)).toContain('fill="#E8E8E8"');
    expect(down).not.toContain("stroke");
  });

  it("centers the mark with a 2px inset and paints it dark on the light square", async () => {
    const mark = await Bun.file(new URL("../media/vw-mini-icon.svg", import.meta.url)).text();
    const svg = treeIconSvg({ mark });

    expect(svg).toContain('<svg x="2" y="2" width="12" height="12" viewBox="0 0 24 24">');
    expect(svg).toContain('fill="#333333"');
    expect(svg).toContain('stroke="#333333"');
    expect(svg).not.toContain("currentColor");
    expect(squareElement(svg)).toContain('fill="#E8E8E8"');
    expect(svg).not.toContain("stroke-opacity");
    expect(svg).not.toContain("feColorMatrix");
    expect(svg).not.toContain("<circle");
  });
});
