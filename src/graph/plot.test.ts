import { describe, expect, it } from "vitest";
import { toPlottable } from "./evaluate";
import { fitPolar, sampleCurve, svgPath, tickLabel, ticks, toPixels } from "./plot";

const view = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 };

describe("sampleCurve", () => {
  it("samples y = f(x) across the view as one line", () => {
    const lines = sampleCurve(toPlottable("y=2x"), {}, view, 10);
    expect(lines).toHaveLength(1);
    expect(lines[0]![0]).toEqual([-10, -20]);
    expect(lines[0]![10]).toEqual([10, 20]);
  });

  it("breaks where there's no value (√x for x < 0)", () => {
    const lines = sampleCurve(toPlottable("y=\\sqrt{x}"), {}, view, 20);
    expect(lines).toHaveLength(1);
    expect(lines[0]![0]![0]).toBeGreaterThanOrEqual(0);
  });

  it("breaks at an asymptote instead of drawing a vertical line (tan x)", () => {
    const lines = sampleCurve(toPlottable("y=\\tan x"), {}, { xmin: 0, xmax: Math.PI, ymin: -5, ymax: 5 }, 101);
    expect(lines.length).toBe(2);
  });

  it("goes once around for polar: a circle of radius a", () => {
    const lines = sampleCurve(toPlottable("r=a"), { a: 2 }, view, 8);
    expect(lines).toHaveLength(1);
    expect(lines[0]![0]![0]).toBeCloseTo(2);
    expect(lines[0]![4]![0]).toBeCloseTo(-2); // θ = π
  });
});

describe("ticks", () => {
  it("picks round steps", () => {
    expect(ticks(-10, 10, 8)).toEqual([-10, -5, 0, 5, 10]); // 20/8 = 2.5 rounds up to a step of 5
    expect(ticks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(ticks(-3, 3, 6)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
  });

  it("labels without float noise and with a real minus", () => {
    expect(tickLabel(0.1 + 0.2)).toBe("0.3");
    expect(tickLabel(-2)).toBe("−2");
  });
});

describe("pixels", () => {
  it("maps the view to the picture with y going up", () => {
    expect(toPixels([-10, 10], view, 200, 100)).toEqual([0, 0]);
    expect(toPixels([10, -10], view, 200, 100)).toEqual([200, 100]);
    expect(svgPath([[[0, 0], [10, 10]]], view, 200, 100)).toBe("M100.0 50.0L200.0 0.0");
  });

  it("fits a polar curve with equal scales", () => {
    const v = fitPolar([[[1, 0], [-3, 0], [0, 2]]], 2);
    expect(v.ymax - v.ymin).toBeCloseTo(2 * 3 * 1.15);
    expect((v.xmax - v.xmin) / (v.ymax - v.ymin)).toBeCloseTo(2);
  });
});
