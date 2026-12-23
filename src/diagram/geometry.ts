// The math of a diagram: where a glued line end touches its shape's outline,
// how a curve bends, what is under the mouse, and where a label goes. Pure.
import { isLine, isShape, type Diagram, type Item, type Line, type Shape } from "./model";

export interface Point {
  x: number;
  y: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const length = (a: Point): number => Math.hypot(a.x, a.y);
export const unit = (a: Point): Point => {
  const l = length(a);
  return l < 1e-6 ? { x: 1, y: 0 } : scale(a, 1 / l);
};
export const center = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export const boxOfPoints = (points: Point[]): Box => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};
export const unionBoxes = (boxes: Box[]): Box | null =>
  boxes.length === 0 ? null : boxOfPoints(boxes.flatMap((b) => [b, { x: b.x + b.w, y: b.y + b.h }]));

/** Where a ray from the shape's center in direction `toward` leaves the outline. */
export function outlinePoint(shape: Shape, toward: Point): Point {
  const c = center(shape);
  const d = unit(sub(toward, c));
  const rx = shape.w / 2;
  const ry = shape.h / 2;
  if (shape.type === "ellipse" || shape.type === "dot") {
    const t = 1 / Math.hypot(d.x / rx, d.y / ry);
    return add(c, scale(d, t));
  }
  const tx = Math.abs(d.x) < 1e-9 ? Infinity : rx / Math.abs(d.x);
  const ty = Math.abs(d.y) < 1e-9 ? Infinity : ry / Math.abs(d.y);
  return add(c, scale(d, Math.min(tx, ty)));
}

export interface Ends {
  a: Point;
  b: Point;
  /** The quadratic control point of a curved arrow (the midpoint otherwise). */
  c: Point;
}

/** A curve's control point, so the curve itself passes `bend` px beside the middle. */
function control(a: Point, b: Point, bend: number): Point {
  const mid = scale(add(a, b), 0.5);
  const d = unit(sub(b, a));
  return add(mid, scale({ x: -d.y, y: d.x }, bend * 2));
}

export function findShape(diagram: Diagram, id: string | undefined): Shape | undefined {
  if (!id) return undefined;
  return diagram.items.find((i): i is Shape => i.id === id && isShape(i));
}

/** The line's real end points: glued ends touch the outline, facing the other end. */
export function lineEnds(diagram: Diagram, line: Line): Ends {
  const sa = findShape(diagram, line.a.glue);
  const sb = findShape(diagram, line.b.glue);
  const bend = line.type === "curve" ? line.bend : 0;
  // First aim from center to center (or to the free end), then take the outline.
  const roughA: Point = sa ? center(sa) : line.a;
  const roughB: Point = sb ? center(sb) : line.b;
  const c = control(roughA, roughB, bend);
  const a = sa ? outlinePoint(sa, bend ? c : roughB) : { x: line.a.x, y: line.a.y };
  const b = sb ? outlinePoint(sb, bend ? c : roughA) : { x: line.b.x, y: line.b.y };
  return { a, b, c: bend ? control(a, b, bend) : scale(add(a, b), 0.5) };
}

/** A point at 0 ≤ t ≤ 1 along the line or curve. */
export function pointAt(e: Ends, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * e.a.x + 2 * u * t * e.c.x + t * t * e.b.x,
    y: u * u * e.a.y + 2 * u * t * e.c.y + t * t * e.b.y,
  };
}

export function itemBox(diagram: Diagram, item: Item): Box {
  if (isShape(item)) return { x: item.x, y: item.y, w: item.w, h: item.h };
  const e = lineEnds(diagram, item);
  return boxOfPoints([e.a, e.b, pointAt(e, 0.25), pointAt(e, 0.5), pointAt(e, 0.75)]);
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const d = sub(b, a);
  const l2 = d.x * d.x + d.y * d.y;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / l2));
  return length(sub(p, add(a, scale(d, t))));
}

export function distanceToLine(p: Point, e: Ends): number {
  let best = Infinity;
  let prev = e.a;
  for (let i = 1; i <= 16; i++) {
    const next = pointAt(e, i / 16);
    best = Math.min(best, distanceToSegment(p, prev, next));
    prev = next;
  }
  return best;
}

export function inShape(p: Point, s: Shape, slack = 0): boolean {
  const c = center(s);
  if (s.type === "ellipse" || s.type === "dot") {
    return ((p.x - c.x) / (s.w / 2 + slack)) ** 2 + ((p.y - c.y) / (s.h / 2 + slack)) ** 2 <= 1;
  }
  return Math.abs(p.x - c.x) <= s.w / 2 + slack && Math.abs(p.y - c.y) <= s.h / 2 + slack;
}

/** The topmost item under the mouse. Lines are thin, so they get some slack. */
export function itemAt(diagram: Diagram, p: Point): Item | null {
  for (let i = diagram.items.length - 1; i >= 0; i--) {
    const item = diagram.items[i];
    if (isLine(item)) {
      if (distanceToLine(p, lineEnds(diagram, item)) <= 6) return item;
    } else if (inShape(p, item, item.type === "dot" ? 4 : 1)) return item;
  }
  return null;
}

/** The shape a line end dropped at `p` should stick to, if any. */
export function glueTargetAt(diagram: Diagram, p: Point, exclude?: string): Shape | null {
  for (let i = diagram.items.length - 1; i >= 0; i--) {
    const item = diagram.items[i];
    if (isShape(item) && item.id !== exclude && inShape(p, item, 6)) return item;
  }
  return null;
}

export interface LabelSpot extends Point {
  /** -1, 0 or 1: which side of the point the text hangs on. */
  ax: number;
  ay: number;
}

/** Where a label sits: inside a shape, beside a dot, or beside a line's middle. */
export function labelSpot(diagram: Diagram, item: Item): LabelSpot {
  if (isShape(item)) {
    const c = center(item);
    if (item.type === "dot") return { x: item.x + item.w + 2, y: item.y - 2, ax: 1, ay: -1 };
    return { ...c, ax: 0, ay: 0 };
  }
  const e = lineEnds(diagram, item);
  const mid = pointAt(e, 0.5);
  const d = unit(sub(e.b, e.a));
  // The normal that points up (or right for a vertical line); curves label their outer side.
  let n = { x: d.y, y: -d.x };
  if (item.type === "curve" && item.bend !== 0) n = unit(sub(e.c, scale(add(e.a, e.b), 0.5)));
  else if (n.y > 0.1 || (Math.abs(n.y) <= 0.1 && n.x < 0)) n = { x: -n.x, y: -n.y };
  const p = add(mid, scale(n, 5));
  const side = (v: number) => (v > 0.38 ? 1 : v < -0.38 ? -1 : 0);
  return { ...p, ax: side(n.x), ay: side(n.y) };
}

/** Three points of a filled arrowhead at the end of the line. */
export function arrowHead(e: Ends, size = 11): Point[] {
  const from = length(sub(e.b, e.c)) < 1e-3 ? e.a : e.c;
  const d = unit(sub(e.b, from));
  const back = sub(e.b, scale(d, size));
  const n = { x: -d.y, y: d.x };
  return [e.b, add(back, scale(n, size * 0.4)), sub(back, scale(n, size * 0.4))];
}
