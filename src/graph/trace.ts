// What the pointer is over on a graph: the nearest point of a curve, snapping
// to the points worth naming (zeros, peaks, meetings) when close. Pure.
import { asFunction, verticals } from "./fit";
import type { Series } from "./graphModel";
import { formatNumber, toPixels } from "./plot";
import type { Point } from "./sample";
import type { Scene } from "./scene";
import { specialPoints, type Special } from "./special";

/** How close (px) counts as pointing at a named point, or at a curve. */
const SNAP = 9;
const REACH = 24;

export type Named = Special & { color: Series };

export function namedPoints(scene: Scene): Named[] {
  const curves = scene.series.flatMap((s) => {
    const f = s.item.type === "fx" ? asFunction(s.item, scene.env) : null;
    return f ? [{ f, color: s.color }] : [];
  });
  const found = specialPoints(
    curves.map((c) => c.f),
    scene.view.xmin,
    scene.view.xmax,
    verticals(scene.series.map((s) => s.item), scene.env),
  );
  const colorAt = (p: Special) => curves.find((c) => Math.abs(c.f(p.x) - p.y) <= Math.abs(p.y) * 1e-6 + 1e-6)?.color ?? curves[0]!.color;
  return [
    ...found.map((p) => ({ ...p, color: colorAt(p) })),
    ...scene.series.flatMap((s) => s.points.map(([x, y]): Named => ({ x, y, kind: "point", color: s.color }))),
  ];
}

/** "(1.41, 0)" with three figures, or four for numbers in the thousands. */
export function coordinates(x: number, y: number): string {
  const f = (v: number) => formatNumber(Math.abs(v) < 1e-10 ? 0 : v, Math.abs(v) >= 1000 ? 4 : 3);
  return `(${f(x)}, ${f(y)})`;
}

export interface Trace {
  at: Point;
  label: string;
  color: Series;
}

/** `pointer` is in the picture's pixels. */
export function traceAt(scene: Scene, pointer: Point, named: readonly Named[]): Trace | null {
  const { view, width, height } = scene;
  const px = (p: Point) => toPixels(p, view, width, height);
  const far = (p: Point) => Math.hypot(p[0] - pointer[0], p[1] - pointer[1]);
  const inside = (x: number, y: number) => x >= view.xmin && x <= view.xmax && y >= view.ymin && y <= view.ymax;

  // Named points first; where two coincide, the earlier kind in this list wins.
  const rank = ["point", "intersection", "zero", "min", "max", "y-intercept"];
  let best: { p: Named; d: number } | null = null;
  for (const p of named) {
    const d = far(px([p.x, p.y]));
    if (d > SNAP || !inside(p.x, p.y)) continue;
    if (!best || d < best.d - 1 || (d < best.d + 1 && rank.indexOf(p.kind) < rank.indexOf(best.p.kind))) best = { p, d };
  }
  if (best) {
    const { x, y, kind, color } = best.p;
    return { at: [x, y], color, label: `${kind} ${coordinates(x, y)}` };
  }

  let near: { d: number; at: Point; s: Scene["series"][number] } | null = null;
  for (const s of scene.series) {
    for (const line of s.lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!;
        const b = line[i]!;
        const [ax, ay] = px(a);
        const [bx, by] = px(b);
        const len = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = len ? Math.max(0, Math.min(1, ((pointer[0] - ax) * (bx - ax) + (pointer[1] - ay) * (by - ay)) / len)) : 0;
        const d = far([ax + (bx - ax) * t, ay + (by - ay) * t]);
        if (d <= REACH && (!near || d < near.d)) near = { d, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], s };
      }
    }
  }
  if (!near) return null;
  const x = near.at[0];
  let y = near.at[1];
  // Read y = f(x) off the formula itself, not off the drawn chord.
  if (near.s.item.type === "fx") {
    const exact = near.s.item.fn(scene.env, x);
    if (Number.isFinite(exact)) y = exact;
  }
  return inside(x, y) ? { at: [x, y], color: near.s.color, label: coordinates(x, y) } : null;
}
