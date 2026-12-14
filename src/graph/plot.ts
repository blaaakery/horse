// The geometry of a graph: sampling a formula into lines, choosing axis
// ticks, and mapping between the formula's numbers and the picture's pixels.
// Pure functions, so they're easy to test; GraphView.tsx draws the result.
import type { Env, Plottable } from "./evaluate";

/** The part of the plane a graph shows. */
export interface Viewport {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export type Point = [number, number];

/** How many points a curve is sampled at. Enough for smooth curves at page size. */
export const SAMPLES = 600;

/**
 * The curve as one or more lines (a break wherever the formula has no value,
 * like √x for x < 0, or jumps off the chart, like tan x at π/2).
 */
export function sampleCurve(p: Plottable, env: Env, view: Viewport, samples = SAMPLES): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] = [];
  const height = view.ymax - view.ymin;
  const flush = () => {
    if (line.length > 1) lines.push(line);
    line = [];
  };
  const range = p.kind === "polar" ? [0, 2 * Math.PI] : [view.xmin, view.xmax];
  const [from, to] = range as [number, number];
  for (let i = 0; i <= samples; i++) {
    const t = from + ((to - from) * i) / samples;
    let pt: Point | null = null;
    const v = p.fn({ ...env, [p.independent]: t });
    if (Number.isFinite(v)) pt = p.kind === "polar" ? [v * Math.cos(t), v * Math.sin(t)] : [t, v];
    if (!pt) {
      flush();
      continue;
    }
    const last = line[line.length - 1];
    // A jump of more than a few heights between neighbours is an asymptote, not a line to draw.
    if (last && p.kind === "cartesian" && Math.abs(pt[1] - last[1]) > 4 * height) flush();
    line.push(pt);
  }
  flush();
  return lines;
}

/** Round, evenly spaced tick values between min and max (about `count` of them): 1, 2 or 5 × 10ⁿ apart. */
export function ticks(min: number, max: number, count = 8): number[] {
  if (!(max > min)) return [];
  const raw = (max - min) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  }
  return out;
}

/** A tick label: "2", "0.5", "−1" (a real minus sign), without float noise. */
export function tickLabel(v: number): string {
  const s = String(Number(v.toPrecision(6)));
  return s.startsWith("-") ? `−${s.slice(1)}` : s;
}

/** Map a point in the formula's numbers to pixels in a width × height picture (y up). */
export function toPixels([x, y]: Point, view: Viewport, width: number, height: number): Point {
  return [((x - view.xmin) / (view.xmax - view.xmin)) * width, height - ((y - view.ymin) / (view.ymax - view.ymin)) * height];
}

/** An SVG path for some lines, in pixels. Points far outside are clamped so the path stays drawable. */
export function svgPath(lines: Point[][], view: Viewport, width: number, height: number): string {
  const clamp = (v: number, lim: number) => Math.max(-lim * 4, Math.min(lim * 5, v));
  return lines
    .map((line) =>
      line
        .map((pt, i) => {
          const [px, py] = toPixels(pt, view, width, height);
          return `${i === 0 ? "M" : "L"}${clamp(px, width).toFixed(1)} ${clamp(py, height).toFixed(1)}`;
        })
        .join(""),
    )
    .join("");
}

/** A viewport that fits a polar curve (centred on the focus, with a little margin), keeping x and y on the same scale. */
export function fitPolar(lines: Point[][], aspect: number): Viewport {
  let m = 0;
  for (const line of lines) for (const [x, y] of line) m = Math.max(m, Math.abs(x), Math.abs(y));
  const r = (m > 0 && Number.isFinite(m) ? m : 1) * 1.15;
  return aspect >= 1 ? { xmin: -r * aspect, xmax: r * aspect, ymin: -r, ymax: r } : { xmin: -r, xmax: r, ymin: -r / aspect, ymax: r / aspect };
}
