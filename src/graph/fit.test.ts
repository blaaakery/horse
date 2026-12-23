import { describe, expect, it } from "vitest";
import { boundsFor, fitNew, fitY } from "./fit";
import { parseAll } from "./expression";
import { specialPoints, zeros, extrema } from "./special";
import { plainMath } from "./label";

const items = (...l: string[]) => parseAll(l).map((p) => p.item!);
const fit = (l: string, trig = false) => fitNew(items(l), {}, trig, 624, 336);

describe("special points", () => {
  it("finds zeros, including one only touched", () => {
    expect(zeros((x) => x * x - 2, -10, 10)).toEqual([expect.closeTo(-Math.SQRT2, 5), expect.closeTo(Math.SQRT2, 5)]);
    expect(zeros((x) => (x - 1.234) ** 2, -10, 10)).toEqual([expect.closeTo(1.234, 5)]);
  });

  it("doesn't call a pole a zero or a peak", () => {
    expect(zeros((x) => 1 / x, -10, 10.001)).toEqual([]);
    expect(extrema((x) => 1 / (x * x), -10, 10.001)).toEqual([]);
  });

  it("finds peaks, the y-intercept and where curves meet", () => {
    const pts = specialPoints([(x) => x * x, (x) => x + 2], -5, 5);
    const xs = (k: string) => pts.filter((p) => p.kind === k).map((p) => Math.round(p.x * 1000) / 1000);
    expect(xs("intersection")).toEqual([-1, 2]);
    expect(xs("min")).toEqual([]); // x² bottoms out on the axis: that's a zero
    expect(xs("zero").sort()).toEqual([-2, 0]);
    expect(pts.find((p) => p.kind === "y-intercept" && p.y === 2)).toBeTruthy();
    expect(extrema((x) => 4 - (x - 1) ** 2, -5, 5)[0]).toMatchObject({ kind: "max", x: 1 });
  });

  it("finds where a curve crosses a vertical line", () => {
    expect(specialPoints([(x) => x * x], -5, 5, [3])).toContainEqual({ x: 3, y: 9, kind: "intersection" });
  });
});

describe("fit", () => {
  it("keeps a whole parabola", () => {
    const [lo, hi] = fitY(items("x^2"), {}, [-10, 10]);
    expect(lo).toBeLessThanOrEqual(0);
    expect(hi).toBeGreaterThanOrEqual(100);
  });

  it("isn't flattened by an asymptote", () => {
    for (const f of ["\\frac{1}{x}", "\\tan x", "\\frac{1}{x^2}"]) {
      const [lo, hi] = fitY(items(f), {}, [-10, 10]);
      expect(hi - lo).toBeLessThan(60);
      expect(hi).toBeGreaterThan(1);
      expect(lo).toBeLessThanOrEqual(0);
    }
  });

  it("gives a flat line some room and includes 0 when it's close", () => {
    expect(boundsFor([3, 3, 3])).toEqual([expect.any(Number), expect.any(Number)]);
    const [lo, hi] = boundsFor([3, 3, 3]);
    expect(lo).toBeLessThanOrEqual(0);
    expect(hi).toBeGreaterThan(3);
  });

  it("chooses an x range from what the function does", () => {
    const sine = fit("\\sin x", true);
    expect(sine.xmax).toBeCloseTo(2 * Math.PI, 1);
    const roots = fit("(x-20)(x-24)");
    expect(roots.xmin).toBeLessThan(20);
    expect(roots.xmax).toBeGreaterThan(24);
    const far = fit("\\sqrt{x-100}");
    expect(far.xmax).toBeGreaterThan(105);
    const restricted = fit("x,0<x<5");
    expect([restricted.xmin, restricted.xmax]).toEqual([-0.5, 5.5]);
    expect(fit("x^2")).toMatchObject({ xmin: -10, xmax: 10 });
  });

  it("sizes parametric and point graphs to what's there", () => {
    const c = fit("(3\\cos t,3\\sin t)");
    expect(c.ymax).toBeGreaterThan(3);
    expect((c.xmax - c.xmin) / 624).toBeCloseTo((c.ymax - c.ymin) / 336);
    const p = fit("(30,40)");
    expect(p.xmax).toBeGreaterThan(30);
    expect(p.ymax).toBeGreaterThan(40);
  });
});

describe("plainMath", () => {
  it("writes a formula on one line", () => {
    expect(plainMath("y=\\frac{1}{x+1}")).toBe("y=1/(x+1)");
    expect(plainMath("y=x^2+\\sqrt{x}")).toBe("y=x²+√x");
    expect(plainMath("r=a\\cos\\theta")).toBe("r=a cos θ");
    expect(plainMath("x-1")).toBe("x−1");
  });
});

it("a legend keeps fractions and functions readable", () => {
  expect(plainMath("y=a\\sin x")).toBe("y=a sin x");
  expect(plainMath("y=\\frac1x")).toBe("y=1/x");
  expect(plainMath("y=\\sqrt2x")).toBe("y=√2x");
});
