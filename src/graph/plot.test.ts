import { describe, expect, it } from "vitest";
import { equalScale, fitPolar, formatNumber, fromPixels, isPiRange, panView, piLabel, piTicks, svgPath, ticks, toPixels, zoomView } from "./plot";

const view = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 };

describe("ticks", () => {
  it("picks round steps", () => {
    expect(ticks(-10, 10, 8)).toEqual([-10, -5, 0, 5, 10]); // 20/8 = 2.5 rounds up to a step of 5
    expect(ticks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(ticks(-3, 3, 6)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
  });

  it("finishes on a huge offset", () => {
    expect(ticks(1e9, 1e9 + 1, 5).length).toBeGreaterThan(3);
  });

  it("writes numbers without float noise, with a real minus, and large ones as powers", () => {
    expect(formatNumber(0.1 + 0.2)).toBe("0.3");
    expect(formatNumber(-2)).toBe("−2");
    expect(formatNumber(4e7)).toBe("4×10⁷");
    expect(formatNumber(1e-6)).toBe("10⁻⁶");
    expect(formatNumber(-2.5e-5)).toBe("−2.5×10⁻⁵");
  });

  it("ticks in multiples of π", () => {
    const t = piTicks(-2 * Math.PI, 2 * Math.PI, 8);
    expect(t.map(piLabel)).toEqual(["−2π", "−3π/2", "−π", "−π/2", "0", "π/2", "π", "3π/2", "2π"]);
    expect(isPiRange(-6.2832, 6.2832)).toBe(true);
    expect(isPiRange(-10, 10)).toBe(false);
  });
});

describe("pixels", () => {
  it("maps the view to the picture with y going up, and back", () => {
    expect(toPixels([-10, 10], view, 200, 100)).toEqual([0, 0]);
    expect(toPixels([10, -10], view, 200, 100)).toEqual([200, 100]);
    expect(fromPixels([200, 100], view, 200, 100)).toEqual([10, -10]);
    expect(svgPath([[[0, 0], [10, 10]]], view, 200, 100)).toBe("M100.0 50.0L200.0 0.0");
  });

  it("pans with the pointer and zooms around it", () => {
    expect(panView(view, 20, 0, 200, 100).xmin).toBe(-12);
    expect(panView(view, 0, 10, 200, 100).ymin).toBe(-8);
    const z = zoomView(view, 0.5, [200, 100], 200, 100); // around (10, −10)
    expect(z).toEqual({ xmin: 0, xmax: 10, ymin: -10, ymax: 0 });
  });

  it("can't zoom in or out forever", () => {
    let v = view;
    for (let i = 0; i < 100; i++) v = zoomView(v, 0.1, [100, 50], 200, 100);
    expect(v.xmax - v.xmin).toBeGreaterThan(1e-6);
    for (let i = 0; i < 100; i++) v = zoomView(v, 10, [100, 50], 200, 100);
    expect(v.xmax - v.xmin).toBeLessThan(1e10);
  });

  it("fits a polar curve with equal scales, and equalizes any view", () => {
    const v = fitPolar([[[1, 0], [-3, 0], [0, 2]]], 2);
    expect(v.ymax - v.ymin).toBeCloseTo(2 * 3 * 1.15);
    expect((v.xmax - v.xmin) / (v.ymax - v.ymin)).toBeCloseTo(2);
    const e = equalScale(view, 200, 100);
    expect((e.xmax - e.xmin) / 200).toBeCloseTo((e.ymax - e.ymin) / 100);
  });
});
