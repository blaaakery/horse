// Changes to a whole diagram (delete, duplicate, paste, move, order, forces…).
// Every one returns a new diagram and leaves the old one alone, so undo is just
// "the previous value".
import { boxOfPoints, findShape, itemBox, lineEnds, middle, outlinePoint, sub, unionBoxes, add, type Box, type Point } from "./geometry";
import {
  COLORS,
  MAX_HEIGHT,
  PX_PER_INCH,
  isLine,
  isShape,
  newId,
  type Diagram,
  type DiagramColor,
  type End,
  type Item,
  type Line,
  type Shape,
} from "./model";

export const FORCE_LENGTH = 72;

const ids = (list: Iterable<string>) => new Set(list);

export function mapItems(d: Diagram, which: ReadonlySet<string> | readonly string[], change: (i: Item) => Item): Diagram {
  const set = which instanceof Set ? which : ids(which);
  return { ...d, items: d.items.map((i) => (set.has(i.id) ? change(i) : i)) };
}

/** Glued ends store where they really are, so the file still makes sense on its own. */
export function settle(d: Diagram): Diagram {
  return {
    ...d,
    items: d.items.map((i) => {
      if (!isLine(i) || (!i.a.glue && !i.b.glue)) return i;
      const e = lineEnds(d, i);
      const keep = (end: End, p: Point): End =>
        end.glue ? { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, glue: end.glue } : end;
      return { ...i, a: keep(i.a, e.a), b: keep(i.b, e.b) };
    }),
  };
}

/** A free-body force's loose end follows its body when the body moves or resizes. */
export function carryForces(before: Diagram, after: Diagram): Diagram {
  return {
    ...after,
    items: after.items.map((i) => {
      if (!isLine(i) || !i.attached || !i.a.glue || i.b.glue) return i;
      const was = before.items.find((o) => o.id === i.id);
      const body = findShape(after, i.a.glue);
      const oldBody = findShape(before, i.a.glue);
      if (!was || !isLine(was) || !body || !oldBody || body === oldBody) return i;
      // Keep the arrow's direction and length as measured from the body.
      const oldStart = lineEnds(before, was).a;
      const arrow = sub(was.b, oldStart);
      const offset = sub(was.b, middle(oldBody));
      const start = outlinePoint(body, add(middle(body), offset));
      return { ...i, b: { ...add(start, arrow) } };
    }),
  };
}

/** Move the selected items. A line moved without its shape comes unstuck. */
export function moveItems(d: Diagram, selection: readonly string[], dx: number, dy: number): Diagram {
  if (dx === 0 && dy === 0) return d;
  const set = ids(selection);
  const shift = (end: End): End => {
    if (end.glue && set.has(end.glue)) return end; // the shape moves it
    return { x: end.x + dx, y: end.y + dy };
  };
  const next = {
    ...d,
    items: d.items.map((i) => {
      if (!set.has(i.id)) return i;
      if (isShape(i)) return { ...i, x: i.x + dx, y: i.y + dy };
      const real = lineEnds(d, i);
      // A force dragged along with its body stays stuck to it (carryForces
      // moves it); dragged on its own, only its tip moves.
      if (i.attached && i.a.glue) return set.has(i.a.glue) || i.b.glue ? i : { ...i, b: shift(i.b) };
      const a = i.a.glue && !set.has(i.a.glue) ? { ...real.a } : i.a;
      const b = i.b.glue && !set.has(i.b.glue) ? { ...real.b } : i.b;
      return { ...i, a: shift(a), b: shift(b) };
    }),
  };
  return settle(carryForces(d, next));
}

export function removeItems(d: Diagram, selection: readonly string[]): Diagram {
  const set = ids(selection);
  return {
    ...d,
    items: d.items
      .filter((i) => !set.has(i.id))
      .map((i) => {
        if (!isLine(i)) return i;
        const gone = (end: End) => end.glue !== undefined && set.has(end.glue);
        if (!gone(i.a) && !gone(i.b)) return i;
        const e = lineEnds(d, i);
        return { ...i, a: gone(i.a) ? { ...e.a } : i.a, b: gone(i.b) ? { ...e.b } : i.b };
      }),
  };
}

/** The selected items, with line ends resolved, ready to copy. */
export function copyItems(d: Diagram, selection: readonly string[]): Item[] {
  const set = ids(selection);
  return d.items
    .filter((i) => set.has(i.id))
    .map((i) => {
      if (!isLine(i)) return { ...i };
      const e = lineEnds(d, i);
      const end = (old: End, p: Point): End => (old.glue && set.has(old.glue) ? { ...old, ...p } : { x: p.x, y: p.y });
      return { ...i, a: end(i.a, e.a), b: end(i.b, e.b) };
    });
}

/** Add copies of `items` (new ids, glue between them kept), offset by `by` px. */
export function pasteItems(d: Diagram, items: readonly Item[], by: number): { diagram: Diagram; selection: string[] } {
  const renamed = new Map(items.map((i) => [i.id, newId()]));
  const copies = items.map((i): Item => {
    const id = renamed.get(i.id) as string;
    if (isShape(i)) return { ...i, id, x: i.x + by, y: i.y + by };
    const end = (e: End): End => {
      const glue = e.glue ? renamed.get(e.glue) : undefined;
      return { x: e.x + by, y: e.y + by, ...(glue ? { glue } : {}) };
    };
    return { ...i, id, a: end(i.a), b: end(i.b) };
  });
  return { diagram: settle({ ...d, items: [...d.items, ...copies] }), selection: copies.map((c) => c.id) };
}

export function reorder(d: Diagram, selection: readonly string[], to: "front" | "back"): Diagram {
  const set = ids(selection);
  const picked = d.items.filter((i) => set.has(i.id));
  const rest = d.items.filter((i) => !set.has(i.id));
  return { ...d, items: to === "front" ? [...rest, ...picked] : [...picked, ...rest] };
}

export function nextColor(c: DiagramColor): DiagramColor {
  return COLORS[(COLORS.indexOf(c) + 1) % COLORS.length];
}

/** The area the drawing covers, labels aside. */
export function contentBox(d: Diagram): Box | null {
  return unionBoxes(d.items.map((i) => itemBox(d, i)));
}

/** The smallest height (inches) that still shows everything. */
export function neededHeight(d: Diagram): number {
  const box = contentBox(d);
  return box ? Math.min(MAX_HEIGHT, (box.y + box.h + 8) / PX_PER_INCH) : 0;
}

/** Grow (never shrink) so nothing hangs off the top or bottom. */
export function fitContent(d: Diagram): Diagram {
  const box = contentBox(d);
  if (!box) return d;
  let next = d;
  if (box.y < 0) {
    const dy = 8 - box.y;
    next = {
      ...next,
      height: Math.min(MAX_HEIGHT, next.height + dy / PX_PER_INCH),
      items: next.items.map((i): Item => {
        if (isShape(i)) return { ...i, y: i.y + dy };
        return { ...i, a: { ...i.a, y: i.a.y + dy }, b: { ...i.b, y: i.b.y + dy } };
      }),
    };
  }
  const need = neededHeight(next);
  return need > next.height ? { ...next, height: Math.ceil(need * 8) / 8 } : next;
}

/** Down, up, right, left, then the diagonals: the order forces are added in. */
const FORCE_ANGLES = [90, 270, 0, 180, 45, 225, 315, 135];

export function forceArrows(d: Diagram, body: string): Line[] {
  return d.items.filter((i): i is Line => isLine(i) && i.attached === true && i.a.glue === body);
}

/** The first direction (degrees, clockwise from east) no arrow from this body uses. */
export function freeDirection(d: Diagram, body: Shape): number {
  const used = d.items
    .filter((i): i is Line => isLine(i) && i.a.glue === body.id)
    .map((i) => {
      const v = sub(lineEnds(d, i).b, middle(body));
      return (Math.atan2(v.y, v.x) * 180) / Math.PI;
    });
  const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
  const tilt = body.angle ?? 0;
  // On a slope: gravity straight down, then the normal, then up and down the slope.
  const uphill = tilt > 0 ? 180 : 0;
  const angles = tilt ? [90, 270 + tilt, uphill + tilt, 180 - uphill + tilt] : FORCE_ANGLES;
  return angles.find((a) => used.every((u) => apart(a, u) > (tilt ? 8 : 30))) ?? FORCE_ANGLES[used.length % FORCE_ANGLES.length];
}

export function addForce(d: Diagram, bodyId: string): { diagram: Diagram; id: string } | null {
  const body = findShape(d, bodyId);
  if (!body) return null;
  const angle = (freeDirection(d, body) * Math.PI) / 180;
  const dir = { x: Math.round(Math.cos(angle) * 1000) / 1000, y: Math.round(Math.sin(angle) * 1000) / 1000 };
  const c = middle(body);
  const start = outlinePoint(body, add(c, dir));
  const line: Line = {
    id: newId(),
    type: "arrow",
    label: "",
    color: "ink",
    dashed: false,
    bend: 0,
    attached: true,
    a: { ...start, glue: body.id },
    b: { x: start.x + dir.x * FORCE_LENGTH, y: start.y + dir.y * FORCE_LENGTH },
  };
  return { diagram: fitContent(settle({ ...d, items: [...d.items, line] })), id: line.id };
}

/** Aim a force arrow straight up, down, left or right, keeping its length. */
export function pointForce(d: Diagram, id: string, dir: Point): Diagram | null {
  const line = d.items.find((i) => i.id === id);
  if (!line || !isLine(line) || !line.attached) return null;
  const body = findShape(d, line.a.glue);
  if (!body) return null;
  const e = lineEnds(d, line);
  const size = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) || FORCE_LENGTH;
  const start = outlinePoint(body, add(middle(body), dir));
  const b = { x: start.x + dir.x * size, y: start.y + dir.y * size };
  return fitContent(settle(mapItems(d, [id], (i) => ({ ...(i as Line), b }))));
}

/** Join two shapes with a line (the keyboard way to glue: select both, press A). */
export function connect(d: Diagram, from: Shape, to: Shape, type: Line["type"]): { diagram: Diagram; id: string } {
  const line: Line = {
    id: newId(),
    type,
    label: "",
    color: "ink",
    dashed: false,
    bend: type === "curve" ? 32 : 0,
    a: { ...middle(from), glue: from.id },
    b: { ...middle(to), glue: to.id },
  };
  return { diagram: settle({ ...d, items: [...d.items, line] }), id: line.id };
}

export const boxFrom = (a: Point, b: Point): Box => boxOfPoints([a, b]);
