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

/** `p` turned about `c`, degrees clockwise (y points down). */
export function turn(p: Point, c: Point, degrees: number): Point {
  const r = (degrees * Math.PI) / 180;
  const d = sub(p, c);
  return { x: c.x + d.x * Math.cos(r) - d.y * Math.sin(r), y: c.y + d.x * Math.sin(r) + d.y * Math.cos(r) };
}

/** The corners of a shape with straight sides, in order; null for round ones. */
export function outline(s: Shape): Point[] | null {
  if (s.type === "ellipse" || s.type === "dot") return null;
  if (s.type === "polygon" && s.points) return s.points.map((p) => ({ x: s.x + p.x * s.w, y: s.y + p.y * s.h }));
  const corners = [
    { x: s.x, y: s.y },
    { x: s.x + s.w, y: s.y },
    { x: s.x + s.w, y: s.y + s.h },
    { x: s.x, y: s.y + s.h },
  ];
  return s.angle ? corners.map((p) => turn(p, center(s), s.angle!)) : corners;
}

/** Corners on the page as a polygon's box and points. */
export function polygonFrom(corners: Point[]): { x: number; y: number; w: number; h: number; points: Point[] } {
  const b = boxOfPoints(corners);
  const w = Math.max(b.w, 1);
  const h = Math.max(b.h, 1);
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  return { x: b.x, y: b.y, w, h, points: corners.map((p) => ({ x: round((p.x - b.x) / w), y: round((p.y - b.y) / h) })) };
}

/** Where a level line crosses the outline, left to right. Inside is between the 1st and 2nd, 3rd and 4th… */
function crossingsAt(corners: Point[], y: number): number[] {
  const xs: number[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  });
  return xs.sort((a, b) => a - b);
}

const inOutline = (corners: Point[], p: Point): boolean => crossingsAt(corners, p.y).filter((x) => x < p.x).length % 2 === 1;

/**
 * The middle of a shape, always inside it: where its label goes and what its
 * lines aim at. For a polygon that's the balance point (the middle of the box
 * around a ramp is on its slope), or for one that bends around it, the middle
 * of the widest part at that height.
 */
export function middle(s: Shape): Point {
  const corners = s.type === "polygon" ? outline(s) : null;
  if (!corners) return center(s);
  let area = 0;
  let x = 0;
  let y = 0;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const k = a.x * b.y - b.x * a.y;
    area += k;
    x += (a.x + b.x) * k;
    y += (a.y + b.y) * k;
  });
  if (Math.abs(area) < 1) return center(s);
  const c = { x: x / (3 * area), y: y / (3 * area) };
  if (inOutline(corners, c)) return c;
  const xs = crossingsAt(corners, Math.min(s.y + s.h * 0.99, Math.max(s.y + s.h * 0.01, c.y)));
  let best = { from: center(s).x, to: center(s).x };
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > best.to - best.from) best = { from: xs[i]!, to: xs[i + 1]! };
  return { x: (best.from + best.to) / 2, y: c.y };
}

/** Where a ray from the shape's middle in direction `toward` leaves the outline. */
export function outlinePoint(shape: Shape, toward: Point): Point {
  const c = middle(shape);
  const d = unit(sub(toward, c));
  const corners = outline(shape);
  if (!corners) {
    const t = 1 / Math.hypot(d.x / (shape.w / 2), d.y / (shape.h / 2));
    return add(c, scale(d, t));
  }
  // The furthest side it crosses, so a line never stops inside a bent shape.
  let t = 0;
  corners.forEach((a, i) => {
    const side = sub(corners[(i + 1) % corners.length]!, a);
    const across = d.x * side.y - d.y * side.x;
    if (Math.abs(across) < 1e-9) return;
    const to = sub(a, c);
    const along = (to.x * side.y - to.y * side.x) / across;
    const on = (to.x * d.y - to.y * d.x) / across;
    if (on >= -1e-6 && on <= 1 + 1e-6) t = Math.max(t, along);
  });
  return add(c, scale(d, t));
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
  const roughA: Point = sa ? middle(sa) : line.a;
  const roughB: Point = sb ? middle(sb) : line.b;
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
  if (isShape(item)) return item.angle ? boxOfPoints(outline(item)!) : { x: item.x, y: item.y, w: item.w, h: item.h };
  const e = lineEnds(diagram, item);
  return boxOfPoints([e.a, e.b, pointAt(e, 0.25), pointAt(e, 0.5), pointAt(e, 0.75)]);
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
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
  if (s.type === "polygon") {
    const corners = outline(s)!;
    return inOutline(corners, p) || corners.some((a, i) => distanceToSegment(p, a, corners[(i + 1) % corners.length]!) <= slack);
  }
  const q = s.angle ? turn(p, c, -s.angle) : p;
  return Math.abs(q.x - c.x) <= s.w / 2 + slack && Math.abs(q.y - c.y) <= s.h / 2 + slack;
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
    const c = middle(item);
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
