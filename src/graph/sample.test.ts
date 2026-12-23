import { describe, expect, it } from "vitest";
import { toPlottable } from "./evaluate";
import { sample, type Point } from "./sample";

const frame = { xmin: -10, xmax: 10, ymin: -6, ymax: 6 };
const W = 624;
const H = 336;
function lines(latex: string, f = frame): Point[][] {
  const p = toPlottable(latex);
  return sample((x) => [x, p.fn({ x })], f.xmin, f.xmax, f, W, H, W * 2);
}
/** The tallest step (px) between neighbouring points that are on screen. */
const tallest = (ls: Point[][]) =>
  Math.max(
    0,
    ...ls.flatMap((l) => l.slice(1).map((p, i) => (Math.abs(p[1]) < 6 && Math.abs(l[i]![1]) < 6 ? Math.abs(p[1] - l[i]![1]) * (H / 12) : 0))),
  );

describe("sample", () => {
  it("draws 1/x in two pieces with no line across the pole", () => {
    const ls = lines("\\frac{1}{x}");
    expect(ls).toHaveLength(2);
    expect(ls[0]!.every((p) => p[0] < 0)).toBe(true);
    expect(ls[1]!.every((p) => p[0] > 0)).toBe(true);
    // Both ends run off the picture.
    expect(Math.min(...ls[0]!.map((p) => p[1]))).toBeLessThan(-6);
    expect(Math.max(...ls[1]!.map((p) => p[1]))).toBeGreaterThan(6);
  });

  it("breaks tan x at each asymptote, never crossing the picture", () => {
    const ls = lines("\\tan x");
    expect(ls.length).toBe(7);
    for (const l of ls) for (let i = 1; i < l.length; i++) expect(l[i]![1] < -6 && l[i - 1]![1] > 6).toBe(false);
  });

  it("carries √x right to its end point", () => {
    const first = lines("\\sqrt{x}")[0]![0]!;
    expect(first[0]).toBeLessThan(1e-4);
    expect(first[1]).toBeLessThan(0.01);
  });

  it("keeps the corner of |x|", () => {
    const ls = lines("\\left|x\\right|");
    expect(ls).toHaveLength(1);
    expect(Math.min(...ls[0]!.map((p) => p[1]))).toBeCloseTo(0, 6);
  });

  it("reaches the peaks of sin(50x)", () => {
    const pts = lines("\\sin(50x)").flat();
    let low = 0;
    // In every stretch a period wide the curve gets to nearly ±1.
    for (let x = -10; x < 9.8; x += 0.2) {
      const inside = pts.filter((p) => p[0] >= x && p[0] < x + 0.2).map((p) => p[1]);
      if (Math.max(...inside) < 0.99 || Math.min(...inside) > -0.99) low++;
    }
    expect(low).toBe(0);
  });

  it("splits a step instead of drawing its riser", () => {
    const ls = lines("\\frac{\\left|x\\right|}{x}");
    expect(ls).toHaveLength(2);
    expect(tallest(ls)).toBeLessThan(1);
  });

  it("is fast enough to redraw while dragging", () => {
    const start = performance.now();
    for (let i = 0; i < 10; i++) for (const f of ["\\sin x", "\\frac{1}{x}", "x^2"]) lines(f);
    expect((performance.now() - start) / 10).toBeLessThan(40);
  });
});
