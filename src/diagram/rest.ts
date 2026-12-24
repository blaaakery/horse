// Snapping a box onto a slanted line, like a block on a ramp: the box turns
// until one side is parallel to the line, and moves until that side touches it.
// The slope can be a line or arrow, a side of a polygon, or a side of a box
// that's already tilted (blocks stacked on a ramp). Pure.
import {
  add,
  center,
  distanceToSegment,
  itemBox,
  length,
  lineEnds,
  middle,
  outline,
  outlinePoint,
  scale,
  sub,
  unit,
  type Box,
  type Point,
} from "./geometry";
import { isLine, isShape, type Diagram, type Item, type Shape } from "./model";
import { carryForces, fitContent, mapItems, settle } from "./ops";
import { GRID } from "./snap";

/** How close (px) a box has to be before snapping is offered: half an inch. */
export const REACH = 48;
/** Up to this much turn (degrees) the box keeps its own bottom on the slope; past it, its side goes there. */
const MAX_TURN = 75;

export interface SnapOffer {
  /** The box that would move. */
  id: string;
  x: number;
  y: number;
  /** Degrees, clockwise. */
  angle: number;
}

interface Slope {
  item: string;
  a: Point;
  b: Point;
  /** Which way is out, for the side of a shape. A line has two sides. */
  out?: Point;
}

const DEG = 180 / Math.PI;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const round = (v: number) => Math.round(v * 100) / 100;

/** The same tilt as an angle over -90 and up to 90: half a turn looks no different on a box. */
export function tilt(degrees: number): number {
  const t = ((degrees % 180) + 180) % 180;
  return t > 90 ? t - 180 : t;
}

/** Neither level nor upright. */
function slanted(a: Point, b: Point): boolean {
  const off = Math.abs(tilt(Math.atan2(b.y - a.y, b.x - a.x) * DEG));
  return off > 1 && off < 89 && length(sub(b, a)) >= 16;
}

function slopesOf(d: Diagram, item: Item): Slope[] {
  if (isLine(item)) {
    if (item.type === "curve") return [];
    const e = lineEnds(d, item);
    return slanted(e.a, e.b) ? [{ item: item.id, a: e.a, b: e.b }] : [];
  }
  const corners = item.type === "polygon" || item.angle ? outline(item) : null;
  if (!corners) return [];
  const next = (i: number) => corners[(i + 1) % corners.length]!;
  const area = corners.reduce((sum, p, i) => sum + p.x * next(i).y - next(i).x * p.y, 0);
  return corners.flatMap((a, i) => {
    const b = next(i);
    if (!slanted(a, b)) return [];
    const u = unit(sub(b, a));
    return [{ item: item.id, a, b, out: area > 0 ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x } }];
  });
}

/** Is this line drawn from or to the box? Its own force arrows aren't something to rest on. */
const tied = (item: Item, box: Shape) => isLine(item) && (item.a.glue === box.id || item.b.glue === box.id);

function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** The gap between a box and a slope; 0 when they cross. */
function gap(box: Shape, s: Slope): number {
  const corners = outline(box)!;
  let best = Infinity;
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length]!;
    if (crosses(p, q, s.a, s.b)) best = 0;
    best = Math.min(best, distanceToSegment(p, s.a, s.b), distanceToSegment(s.a, p, q), distanceToSegment(s.b, p, q));
  });
  return best;
}

/** Where the box goes to lie on the slope. */
function rested(box: Shape, s: Slope): SnapOffer {
  const c = center(box);
  const u = unit(sub(s.b, s.a));
  let n = s.out ?? { x: -u.y, y: u.x };
  if (!s.out) {
    // Stay on the side it's on; right on the line, go above it.
    const side = dot(sub(c, s.a), n);
    if (Math.abs(side) < 1 ? n.y > 0 : side < 0) n = scale(n, -1);
  }
  const now = box.angle ?? 0;
  let turn = tilt(Math.atan2(u.y, u.x) * DEG - now);
  const onSide = Math.abs(turn) > MAX_TURN;
  if (onSide) turn -= Math.sign(turn) * 90;
  const [along, up] = onSide ? [box.h, box.w] : [box.w, box.h];
  // Keep its place along the slope, but all of it on the slope if it fits.
  const l = length(sub(s.b, s.a));
  const at = dot(sub(c, s.a), u);
  const t = l <= along ? l / 2 : Math.min(l - along / 2, Math.max(along / 2, at));
  const to = add(add(s.a, scale(u, t)), scale(n, up / 2));
  return { id: box.id, x: round(to.x - box.w / 2), y: round(to.y - box.h / 2), angle: round(tilt(now + turn)) };
}

const moved = (box: Shape, o: SnapOffer) => Math.hypot(o.x - box.x, o.y - box.y);

/**
 * The snap to offer for what's selected: a box near a slope, or a slope near a
 * box. The one that moves the box least wins. Nothing if it's already resting.
 */
export function snapOffer(d: Diagram, selection: readonly string[]): SnapOffer | null {
  if (selection.length < 1 || selection.length > 2) return null;
  let best: { offer: SnapOffer; far: number } | null = null;
  for (const box of d.items) {
    if (!isShape(box) || box.type !== "rect") continue;
    for (const item of d.items) {
      if (item === box || tied(item, box)) continue;
      const mine = [box.id, item.id].filter((id) => selection.includes(id)).length;
      if (mine !== selection.length) continue;
      for (const slope of slopesOf(d, item)) {
        if (gap(box, slope) > REACH) continue;
        const offer = rested(box, slope);
        const far = moved(box, offer);
        if (far < 0.5 && Math.abs(tilt(offer.angle - (box.angle ?? 0))) < 0.2) {
          // Resting on this one already. (Picking the slope can still offer another box.)
          if (selection.includes(box.id)) return null;
          continue;
        }
        if (!best || far < best.far) best = { offer, far };
      }
    }
  }
  return best?.offer ?? null;
}

const turned = (d: Diagram, id: string, patch: Partial<Shape>): Diagram => {
  const next = mapItems(d, [id], (i) => {
    const shape = { ...(i as Shape), ...patch };
    if (!shape.angle) delete shape.angle;
    return shape;
  });
  return fitContent(settle(carryForces(d, next)));
};

export const applySnap = (d: Diagram, { id, x, y, angle }: SnapOffer): Diagram => turned(d, id, { x, y, angle });

/** The one tilted box that's selected, if that's what is selected. */
export function tilted(d: Diagram, selection: readonly string[]): Shape | null {
  const one = selection.length === 1 ? d.items.find((i) => i.id === selection[0]) : undefined;
  return one && isShape(one) && one.angle ? one : null;
}

export const straighten = (d: Diagram, id: string): Diagram => turned(d, id, { angle: 0 });

/** Where a small button for this box goes: beside it, in the drawing, and off the other shapes if possible. */
export function buttonSpot(d: Diagram, id: string, width: number, height: number, button = { w: 72, h: 20 }): Point {
  const box = d.items.find((i) => i.id === id);
  if (!box || !isShape(box)) return { x: width / 2, y: height / 2 };
  const b = itemBox(d, box);
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const away = 12;
  const spots: Point[] = [
    { x: c.x, y: b.y - away - button.h / 2 },
    { x: b.x + b.w + away + button.w / 2, y: c.y },
    { x: b.x - away - button.w / 2, y: c.y },
    { x: c.x, y: b.y + b.h + away + button.h / 2 },
  ];
  const fits = (p: Point) =>
    p.x >= button.w / 2 && p.x <= width - button.w / 2 && p.y >= button.h / 2 && p.y <= height - button.h / 2;
  const area = (p: Point): Box => ({ x: p.x - button.w / 2, y: p.y - button.h / 2, w: button.w, h: button.h });
  const clear = (p: Point) => {
    const m = area(p);
    return d.items.every((i) => {
      if (i.id === id) return true;
      if (isLine(i)) {
        const e = lineEnds(d, i);
        const corners = [
          { x: m.x, y: m.y },
          { x: m.x + m.w, y: m.y },
          { x: m.x + m.w, y: m.y + m.h },
          { x: m.x, y: m.y + m.h },
        ];
        return !corners.some((q, k) => crosses(q, corners[(k + 1) % 4]!, e.a, e.b));
      }
      const o = itemBox(d, i);
      return m.x >= o.x + o.w || o.x >= m.x + m.w || m.y >= o.y + o.h || o.y >= m.y + m.h;
    });
  };
  const inside = spots.filter(fits);
  const best = inside.find(clear) ?? inside[0] ?? middle(box);
  return { x: round(best.x), y: round(best.y) };
}

/** How far (px) off the square direction an arrow's tip can be and still snap to it. */
const SQUARE_REACH = 12;

export interface Square {
  /** Where the arrow meets the box. */
  foot: Point;
  /** Straight out from that side, length 1. */
  out: Point;
}

/**
 * An arrow end at `p`, whose other end is stuck to the tilted box `id`: if it's
 * nearly at right angles to one of the box's sides, where it is when exactly so.
 */
export function squareOff(d: Diagram, id: string | undefined, p: Point): (Square & { point: Point }) | null {
  const box = d.items.find((i) => i.id === id);
  if (!box || !isShape(box) || !box.angle) return null;
  const c = center(box);
  const v = sub(p, c);
  for (const quarter of [0, 90, 180, 270]) {
    const r = (box.angle + quarter) / DEG;
    const out = { x: Math.cos(r), y: Math.sin(r) };
    const foot = outlinePoint(box, add(c, out));
    const beyond = dot(v, out) - length(sub(foot, c));
    if (beyond < GRID || Math.abs(v.x * out.y - v.y * out.x) > SQUARE_REACH) continue;
    // Lengths go in grid steps, so two forces are easy to make equal.
    const point = add(foot, scale(out, Math.round(beyond / GRID) * GRID));
    return { foot, out, point: { x: round(point.x), y: round(point.y) } };
  }
  return null;
}
