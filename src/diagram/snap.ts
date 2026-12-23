// Snapping while drawing: to other shapes' edges and centers first (with a thin
// guide line), otherwise to an 8 px grid; Shift keeps lines at 15° steps.
import { itemBox, length, sub, type Box, type Point } from "./geometry";
import { isShape, type Diagram } from "./model";

export const GRID = 8;
const REACH = 5;

export interface Guide {
  axis: "x" | "y";
  at: number;
}

export interface Snapped {
  dx: number;
  dy: number;
  guides: Guide[];
}

/** The x and y positions worth lining up with: every other shape's edges and center. */
export function alignTargets(diagram: Diagram, skip: ReadonlySet<string>): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const item of diagram.items) {
    if (skip.has(item.id) || !isShape(item)) continue;
    const b = itemBox(diagram, item);
    xs.push(b.x, b.x + b.w / 2, b.x + b.w);
    ys.push(b.y, b.y + b.h / 2, b.y + b.h);
  }
  return { xs, ys };
}

function snapAxis(mine: number[], targets: number[], grid: number): { d: number; at: number | null } {
  let best: { d: number; at: number } | null = null;
  for (const m of mine) {
    for (const t of targets) {
      if (Math.abs(t - m) <= REACH && (!best || Math.abs(t - m) < Math.abs(best.d))) best = { d: t - m, at: t };
    }
  }
  if (best) return best;
  return { d: Math.round(grid / GRID) * GRID - grid, at: null };
}

/**
 * How far to nudge something being moved or drawn. `box` is the thing itself
 * (a point is a box of size 0); its edges and center look for targets, and its
 * top-left lands on the grid if nothing is near.
 */
export function snapBox(box: Box, targets: { xs: number[]; ys: number[] }): Snapped {
  const x = snapAxis([box.x, box.x + box.w / 2, box.x + box.w], targets.xs, box.x);
  const y = snapAxis([box.y, box.y + box.h / 2, box.y + box.h], targets.ys, box.y);
  const guides: Guide[] = [];
  if (x.at !== null) guides.push({ axis: "x", at: x.at });
  if (y.at !== null) guides.push({ axis: "y", at: y.at });
  return { dx: x.d, dy: y.d, guides };
}

export const snapPoint = (p: Point, targets: { xs: number[]; ys: number[] }): { point: Point; guides: Guide[] } => {
  const s = snapBox({ x: p.x, y: p.y, w: 0, h: 0 }, targets);
  return { point: { x: p.x + s.dx, y: p.y + s.dy }, guides: s.guides };
};

/** Shift: the line from `from` to `to`, turned to the nearest 15°. */
export function snapAngle(from: Point, to: Point): Point {
  const d = sub(to, from);
  const step = Math.PI / 12;
  const angle = Math.round(Math.atan2(d.y, d.x) / step) * step;
  const l = length(d);
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { x: round(from.x + Math.cos(angle) * l), y: round(from.y + Math.sin(angle) * l) };
}
