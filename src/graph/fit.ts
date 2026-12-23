// Picking a window that shows something: an x range around what the curves do
// (their zeros, turns and meetings), and y bounds that hold them without
// letting an asymptote flatten everything else. Pure.
import type { Env } from "./evaluate";
import type { Item } from "./expression";
import { equalScale, fitPolar, type Viewport } from "./plot";
import type { Point } from "./sample";
import { specialPoints, type F } from "./special";

const DEFAULT_X: [number, number] = [-10, 10];
const DEFAULT_Y: [number, number] = [-6, 6];

/** A restriction's ends as numbers (unset ends are infinite). */
export function limits(item: Item, env: Env): [number, number] {
  const lo = item.domain.lo?.(env);
  const hi = item.domain.hi?.(env);
  return [lo !== undefined && Number.isFinite(lo) ? lo : -Infinity, hi !== undefined && Number.isFinite(hi) ? hi : Infinity];
}

/** The curve as a plain function of x, respecting its restriction. */
export function asFunction(item: Item, env: Env): F | null {
  if (item.type !== "fx" && !(item.type === "shade" && item.of === "fx")) return null;
  const [lo, hi] = limits(item, env);
  return (x) => (x < lo || x > hi ? NaN : item.fn(env, x));
}

/** Where the vertical lines are. */
export function verticals(items: readonly Item[], env: Env): number[] {
  return items.flatMap((i) => {
    if (i.type !== "fy" && !(i.type === "shade" && i.of === "fy")) return [];
    const a = i.fn(env, 0);
    return Number.isFinite(a) && a === i.fn(env, 1.234) ? [a] : [];
  });
}

const NICE = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];
function niceUp(v: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  return (NICE.find((n) => n * mag >= v * 0.999) ?? 10) * mag;
}

/** Round bounds outward to two figures of their span, so the panel shows tidy numbers. */
function tidyRange(lo: number, hi: number): [number, number] {
  const unit = Math.pow(10, Math.floor(Math.log10(hi - lo)) - 1);
  return [Number((Math.floor(lo / unit) * unit).toPrecision(10)), Number((Math.ceil(hi / unit) * unit).toPrecision(10))];
}

/** y bounds for some values: all of them, unless a few run far past the rest. */
export function boundsFor(values: readonly number[]): [number, number] {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length === 0) return DEFAULT_Y;
  let lo = v[0]!;
  let hi = v[v.length - 1]!;
  const at = (q: number) => v[Math.round(q * (v.length - 1))]!;
  const [p, q] = [at(0.03), at(0.97)];
  const spread = q - p;
  if (spread > 0 && hi - lo > 3 * spread) {
    lo = Math.max(lo, p - spread / 2);
    hi = Math.min(hi, q + spread / 2);
  }
  if (!(hi - lo > Math.abs(hi) * 1e-9 + 1e-12)) {
    const half = Math.max(1, Math.abs(hi) / 2);
    lo -= half;
    hi += half;
  }
  // Show the x axis when it's close.
  if (lo > 0 && lo < 0.6 * (hi - lo)) lo = 0;
  if (hi < 0 && -hi < 0.6 * (hi - lo)) hi = 0;
  const pad = (hi - lo) * 0.08;
  return tidyRange(lo - pad, hi + pad);
}

/** An x range that shows what the curves do. */
export function xRange(items: readonly Item[], env: Env, trig: boolean): [number, number] {
  const curves = items.map((i) => asFunction(i, env)).filter((f): f is F => f !== null);
  const fixed: number[] = [];
  for (const i of items) {
    if (i.type === "points") fixed.push(...i.points.map((p) => p.x(env)));
    else if (i.type === "fx" || i.type === "shade") fixed.push(...limits(i, env));
  }
  fixed.push(...verticals(items, env));
  const known = fixed.filter(Number.isFinite);
  const restricted = items.length > 0 && items.every((i) => i.type === "fx" && limits(i, env).every(Number.isFinite));
  if (restricted) {
    const [lo, hi] = [Math.min(...known), Math.max(...known)];
    const pad = (hi - lo) * 0.1 || 1;
    return tidyRange(lo - pad, hi + pad);
  }

  const found = specialPoints(curves, -50, 50, verticals(items, env)).filter((p) => p.kind !== "y-intercept");
  const zeros = found.filter((p) => p.kind === "zero").map((p) => p.x);
  // A wave: show two periods, ending on multiples of π when the period is one.
  if (trig && zeros.length >= 4) {
    const gaps = zeros.slice(1).map((z, i) => z - zeros[i]!);
    const gap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const period = 2 * gap;
    const quarters = (period / Math.PI) * 4;
    if (Math.abs(quarters - Math.round(quarters)) < 0.01 && Math.round(quarters) > 0) {
      const half = (Math.round(quarters) * Math.PI) / 4;
      return [-half, half];
    }
    const half = niceUp(period * 1.1);
    return [-half, half];
  }

  let xs = [...found.map((p) => p.x), ...known].sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 8);
  if (xs.length === 0) {
    // Nothing happens. If there's no value near 0 at all, go and find one.
    const has = (lo: number, hi: number) => curves.some((f) => Array.from({ length: 201 }, (_, i) => f(lo + ((hi - lo) * i) / 200)).some(Number.isFinite));
    if (curves.length === 0 || has(...DEFAULT_X)) return DEFAULT_X;
    for (const far of [100, 1000, 10000]) {
      for (let i = 0; i <= 2000; i++) {
        const x = -far + (far * 2 * i) / 2000;
        if (curves.some((f) => Number.isFinite(f(x)))) {
          xs = [x];
          break;
        }
      }
      if (xs.length) return tidyRange(xs[0]! - 2, xs[0]! + Math.max(10, Math.abs(xs[0]!)));
    }
    return DEFAULT_X;
  }
  let lo = Math.min(...xs);
  let hi = Math.max(...xs);
  if (hi - lo < 1e-6 && Math.abs(lo) < 1e-6) return DEFAULT_X;
  // Keep the y axis in the picture when it isn't far.
  if (lo > 0 && lo < hi - lo + 5) lo = 0;
  if (hi < 0 && -hi < hi - lo + 5) hi = 0;
  const center = (lo + hi) / 2;
  const half = niceUp(Math.max((hi - lo) * 0.8, 3));
  return tidyRange(center - half, center + half);
}

/** The points a parametric or polar curve passes through (a coarse pass, for sizing). */
function trail(item: Item, env: Env): Point[] {
  if (item.type !== "param" && item.type !== "polar") return [];
  const [a, b] = limits(item, env);
  const from = Number.isFinite(a) ? a : 0;
  const to = Number.isFinite(b) ? b : from + 2 * Math.PI;
  const out: Point[] = [];
  for (let i = 0; i <= 400; i++) {
    const t = from + ((to - from) * i) / 400;
    let p: Point;
    if (item.type === "param") p = [item.x(env, t), item.y(env, t)];
    else {
      const r = item.fn(env, t);
      p = [r * Math.cos(t), r * Math.sin(t)];
    }
    if (p.every(Number.isFinite)) out.push(p);
  }
  return out;
}

/** y bounds (only) for a given x range. */
export function fitY(items: readonly Item[], env: Env, x: [number, number]): [number, number] {
  const values: number[] = [];
  const must: number[] = [];
  for (const item of items) {
    const f = asFunction(item, env);
    if (f) for (let i = 0; i <= 600; i++) values.push(f(x[0] + ((x[1] - x[0]) * i) / 600));
    if (item.type === "points") must.push(...item.points.map((p) => p.y(env)));
    must.push(...trail(item, env).map((p) => p[1]));
  }
  const all = values.filter(Number.isFinite);
  const extra = must.filter(Number.isFinite);
  if (all.length === 0) return extra.length ? boundsFor(extra) : DEFAULT_Y;
  if (extra.length === 0) return boundsFor(all);
  const [lo, hi] = boundsFor(all);
  return tidyRange(Math.min(lo, ...extra.map((v) => v - (hi - lo) * 0.08)), Math.max(hi, ...extra.map((v) => v + (hi - lo) * 0.08)));
}

/** The "fit" button: keep the x range, find y bounds. */
export function fitHeight(items: readonly Item[], env: Env, view: Viewport): Viewport {
  const [ymin, ymax] = fitY(items, env, [view.xmin, view.xmax]);
  return { xmin: view.xmin, xmax: view.xmax, ymin, ymax };
}

/** A whole window for a new graph. `width` × `height` is the picture in pixels. */
export function fitNew(items: readonly Item[], env: Env, trig: boolean, width: number, height: number): Viewport {
  const loose = items.filter((i) => i.type === "param" || i.type === "polar");
  if (items.length > 0 && loose.length === items.length) {
    const trails = loose.map((i) => trail(i, env));
    if (items.every((i) => i.type === "polar")) return fitPolar(trails, width / height);
    const pts = trails.flat();
    if (pts.length) {
      const [xmin, xmax] = boundsFor(pts.map((p) => p[0]));
      const [ymin, ymax] = boundsFor(pts.map((p) => p[1]));
      return equalScale({ xmin, xmax, ymin, ymax }, width, height);
    }
  }
  const x = xRange(items, env, trig);
  const [ymin, ymax] = fitY(items, env, x);
  return { xmin: x[0], xmax: x[1], ymin, ymax };
}
