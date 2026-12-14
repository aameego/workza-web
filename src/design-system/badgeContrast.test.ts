/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Vitest runs from the project root.
const css = readFileSync("src/design-system/tokens.css", "utf8");

const token = (name: string) => new RegExp(`--wz-badge-${name}:\\s*([^;]+);`).exec(css)?.[1].trim() ?? "";

/** [r,g,b] 0–255 for #rrggbb or rgba(...) composited over white. */
const rgb = (v: string): number[] => {
  if (v.startsWith("#")) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  const [r, g, b, a = 1] = v.match(/[\d.]+/g)!.map(Number);
  return [r, g, b].map((c) => c * a + 255 * (1 - a));
};
const luminance = (v: string) => {
  const [r, g, b] = rgb(v).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("badge tokens", () => {
  it.each(["success", "warning", "error", "info", "neutral", "extra", "blue"])("%s text meets WCAG AA 4.5:1", (s) => {
    expect(contrast(token(`${s}-fg`), token(`${s}-bg`))).toBeGreaterThanOrEqual(4.5);
  });
});
