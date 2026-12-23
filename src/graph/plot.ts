// The arithmetic of a graph's picture: mapping between the formula's numbers
// and pixels, choosing and writing tick marks, panning and zooming. Pure
// functions, so they're easy to test; svg.ts draws the result.
import type { Point } from "./sample";

export type { Point };

/** The part of the plane a graph shows. */
export interface Viewport {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

/** Round, evenly spaced tick values between min and max (about `count` of them): 1, 2 or 5 × 10ⁿ apart. */
export function ticks(min: number, max: number, count = 8): number[] {
  if (!(max > min)) return [];
  const raw = (max - min) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return every(step, min, max);
}

function every(step: number, min: number, max: number): number[] {
  const out: number[] = [];
  const first = Math.ceil(min / step - 1e-9);
  // Count in whole steps, so a huge offset can't stall the loop.
  for (let k = first; k * step <= max + step * 1e-6 && out.length < 200; k++) {
    out.push(k === 0 ? 0 : Number((k * step).toPrecision(12)));
  }
  return out;
}

/** Ticks at round fractions and multiples of π. */
export function piTicks(min: number, max: number, count = 8): number[] {
  if (!(max > min)) return [];
  const raw = (max - min) / count / Math.PI;
  const step = [1 / 12, 1 / 6, 1 / 4, 1 / 2, 1, 2, 4, 5, 10, 20, 50, 100].find((s) => s >= raw * 0.999);
  return step === undefined ? ticks(min, max, count) : every(step * Math.PI, min, max);
}

/** Is this range a whole number of half π at both ends (−2π to 2π, 0 to π/2 …)? */
export function isPiRange(min: number, max: number): boolean {
  const halfs = (v: number) => (v / Math.PI) * 2;
  const whole = (v: number) => Math.abs(halfs(v) - Math.round(halfs(v))) < 2e-3;
  return whole(min) && whole(max) && Math.abs(halfs(max - min)) <= 40;
}

const SUPERSCRIPT: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const minus = (s: string) => (s.startsWith("-") ? `−${s.slice(1)}` : s);

/** A number as written on a graph: "2", "0.5", "−1", "4×10⁷". */
export function formatNumber(v: number, digits = 6): string {
  if (v === 0 || !Number.isFinite(v)) return Number.isFinite(v) ? "0" : "?";
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-4) {
    const [m, e] = v.toExponential(digits - 1).split("e") as [string, string];
    const mantissa = String(Number(m));
    const power = `10${[...String(Number(e))].map((c) => SUPERSCRIPT[c] ?? c).join("")}`;
    return minus(mantissa === "1" ? power : mantissa === "-1" ? `-${power}` : `${mantissa}×${power}`);
  }
  return minus(String(Number(v.toPrecision(digits))));
}

/** A multiple of π: "π/2", "−3π/4", "2π". Falls back to a plain number. */
export function piLabel(v: number): string {
  const r = v / Math.PI;
  for (const d of [1, 2, 3, 4, 6, 12]) {
    const n = Math.round(r * d);
    if (Math.abs(r * d - n) < 1e-6) {
      if (n === 0) return "0";
      const top = `${n < 0 ? "−" : ""}${Math.abs(n) === 1 ? "" : Math.abs(n)}π`;
      return d === 1 ? top : `${top}/${d}`;
    }
  }
  return formatNumber(v, 3);
}

/** Map a point in the formula's numbers to pixels in a width × height picture (y up). */
export function toPixels([x, y]: Point, view: Viewport, width: number, height: number): Point {
  return [((x - view.xmin) / (view.xmax - view.xmin)) * width, height - ((y - view.ymin) / (view.ymax - view.ymin)) * height];
}

/** The other way: the formula's numbers under a pixel. */
export function fromPixels([px, py]: Point, view: Viewport, width: number, height: number): Point {
  return [view.xmin + (px / width) * (view.xmax - view.xmin), view.ymin + ((height - py) / height) * (view.ymax - view.ymin)];
}

/** An SVG path for some lines, in pixels. Points far outside are pulled in so the path stays drawable. */
export function svgPath(lines: Point[][], view: Viewport, width: number, height: number): string {
  const clamp = (v: number, lim: number) => Math.max(-lim * 20, Math.min(lim * 21, v));
  const xy = (pt: Point) => {
    const [px, py] = toPixels(pt, view, width, height);
    return `${clamp(px, width).toFixed(1)} ${clamp(py, height).toFixed(1)}`;
  };
  return lines
    .map((line) => {
      let d = "";
      let last = "";
      for (const pt of line) {
        const s = xy(pt);
        if (s !== last) d += `${d ? "L" : "M"}${s}`;
        last = s;
      }
      return d;
    })
    .join("");
}

/** A viewport that fits a polar curve (centred on the focus, with a little margin), keeping x and y on the same scale. */
export function fitPolar(lines: Point[][], aspect: number): Viewport {
  let m = 0;
  for (const line of lines) for (const [x, y] of line) m = Math.max(m, Math.abs(x), Math.abs(y));
  const r = (m > 0 && Number.isFinite(m) ? m : 1) * 1.15;
  return aspect >= 1 ? { xmin: -r * aspect, xmax: r * aspect, ymin: -r, ymax: r } : { xmin: -r, xmax: r, ymin: -r / aspect, ymax: r / aspect };
}

/** Widen one axis so a unit is as long across as it is up. */
export function equalScale(view: Viewport, width: number, height: number): Viewport {
  const perX = (view.xmax - view.xmin) / width;
  const perY = (view.ymax - view.ymin) / height;
  const per = Math.max(perX, perY);
  const cx = (view.xmin + view.xmax) / 2;
  const cy = (view.ymin + view.ymax) / 2;
  return { xmin: cx - (per * width) / 2, xmax: cx + (per * width) / 2, ymin: cy - (per * height) / 2, ymax: cy + (per * height) / 2 };
}

/** Drag the picture by some pixels. */
export function panView(view: Viewport, dx: number, dy: number, width: number, height: number): Viewport {
  const x = (-dx / width) * (view.xmax - view.xmin);
  const y = (dy / height) * (view.ymax - view.ymin);
  return { xmin: view.xmin + x, xmax: view.xmax + x, ymin: view.ymin + y, ymax: view.ymax + y };
}

/** Zoom by `factor` (above 1 shows more), keeping the point under the pixel where it is. */
export function zoomView(view: Viewport, factor: number, at: Point, width: number, height: number): Viewport {
  const [x, y] = fromPixels(at, view, width, height);
  const span = Math.max(view.xmax - view.xmin, view.ymax - view.ymin);
  const small = Math.min(view.xmax - view.xmin, view.ymax - view.ymin);
  // Stop before numbers lose their precision.
  const f = Math.min(Math.max(factor, 1e-5 / small), 1e9 / span);
  return { xmin: x + (view.xmin - x) * f, xmax: x + (view.xmax - x) * f, ymin: y + (view.ymin - y) * f, ymax: y + (view.ymax - y) * f };
}
