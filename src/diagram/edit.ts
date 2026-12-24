// How the diagram editor reacts to the mouse and keyboard, with no DOM in it.
//
// The component turns events into points and key names and asks here what
// happens. While a drag is under way the change lives only in `preview`; the
// finished diagram comes back once, as `commit`, so every gesture is exactly
// one step of the note's undo.
import {
  add,
  center,
  distanceToLine,
  glueTargetAt,
  itemAt,
  itemBox,
  length,
  lineEnds,
  outline,
  pointAt,
  polygonFrom,
  sub,
  turn,
  unionBoxes,
  type Box,
  type Point,
} from "./geometry";
import { RAMP, isLine, isShape, newId, type Diagram, type End, type Item, type Line, type LineType, type Shape, type ShapeType } from "./model";
import {
  addForce,
  boxFrom,
  carryForces,
  connect,
  copyItems,
  fitContent,
  mapItems,
  moveItems,
  nextColor,
  pasteItems,
  pointForce,
  removeItems,
  reorder,
  settle,
} from "./ops";
import { applySnap, snapOffer, squareOff, straighten, tilted, type Square } from "./rest";
import { GRID, alignTargets, snapAngle, snapBox, snapPoint, type Guide } from "./snap";

export type Tool = "select" | ShapeType | LineType;

export const TOOL_KEYS: Record<string, Tool> = {
  v: "select",
  r: "rect",
  o: "ellipse",
  p: "polygon",
  t: "text",
  d: "dot",
  l: "line",
  a: "arrow",
  c: "curve",
};

export const SHAPE_SIZE: Record<ShapeType, { w: number; h: number }> = {
  rect: { w: 96, h: 56 },
  ellipse: { w: 96, h: 56 },
  text: { w: 96, h: 24 },
  dot: { w: 10, h: 10 },
  polygon: { w: 144, h: 80 },
};

/** Handles go round from the top-left corner. -1/0/1 says which edges one drags. */
export const HANDLES: readonly { x: -1 | 0 | 1; y: -1 | 0 | 1; cursor: string }[] = [
  { x: -1, y: -1, cursor: "nwse-resize" },
  { x: 0, y: -1, cursor: "ns-resize" },
  { x: 1, y: -1, cursor: "nesw-resize" },
  { x: 1, y: 0, cursor: "ew-resize" },
  { x: 1, y: 1, cursor: "nwse-resize" },
  { x: 0, y: 1, cursor: "ns-resize" },
  { x: -1, y: 1, cursor: "nesw-resize" },
  { x: -1, y: 0, cursor: "ew-resize" },
];

export const handlePoint = (b: Box, h: number): Point => ({
  x: b.x + ((HANDLES[h].x + 1) / 2) * b.w,
  y: b.y + ((HANDLES[h].y + 1) / 2) * b.h,
});

/** A shape's own handles: they turn with a tilted box. */
export const shapeHandle = (s: Shape, h: number): Point => (s.angle ? turn(handlePoint(s, h), center(s), s.angle) : handlePoint(s, h));

/** The cursor for a handle, turned with the box to the nearest 45°. */
export const handleCursor = (h: number, angle = 0): string => HANDLES[(((h + Math.round(angle / 45)) % 8) + 8) % 8].cursor;

export interface Mods {
  shift?: boolean;
  alt?: boolean;
}

type Gesture = { start: Point; moved: boolean } & (
  | { kind: "shape"; type: ShapeType; id: string }
  | { kind: "line"; type: LineType; id: string; glue?: string }
  | { kind: "move"; ids: string[]; clicked: string }
  | { kind: "resize"; id: string; handle: number }
  | { kind: "end"; id: string; which: "a" | "b" }
  | { kind: "bend"; id: string }
  | { kind: "corner"; id: string; corner: number }
  /** Clicking out a polygon: it stays under way between clicks. `at` is where the next corner would go. */
  | { kind: "polygon"; id: string; points: Point[]; at: Point }
  | { kind: "marquee"; keep: string[] }
);

export interface EditState {
  tool: Tool;
  selection: string[];
  gesture: Gesture | null;
  /** What to draw while dragging. */
  preview: Diagram | null;
  guides: Guide[];
  marquee: Box | null;
  /** The shape a line end would stick to if let go now. */
  glueHint: string | null;
  /** The dragged arrow is exactly at right angles to a tilted box's side. */
  square: Square | null;
}

export const initialState: EditState = {
  tool: "select",
  selection: [],
  gesture: null,
  preview: null,
  guides: [],
  marquee: null,
  glueHint: null,
  square: null,
};

export interface Result {
  state: EditState;
  /** The finished diagram, to save as one undo step. */
  commit?: Diagram;
  /** Open this item's label; `seed` is the key that started it, typed at the end. */
  editLabel?: { id: string; seed?: string };
  /** Leave editing. */
  exit?: boolean;
  /** Keys that repeat (nudging) join the previous undo step. */
  merge?: boolean;
  clipboard?: Item[];
  used?: boolean;
}

const idle = (s: EditState, patch: Partial<EditState> = {}): EditState => ({
  ...s,
  gesture: null,
  preview: null,
  guides: [],
  marquee: null,
  glueHint: null,
  square: null,
  ...patch,
});

/** What the pointer is on, handles of the selection first. */
export type Hit =
  | { kind: "handle"; id: string; handle: number }
  | { kind: "end"; id: string; which: "a" | "b" }
  | { kind: "bend"; id: string }
  | { kind: "corner"; id: string; corner: number }
  | { kind: "item"; id: string }
  | { kind: "empty" };

const near = (a: Point, b: Point, r = 6) => Math.abs(a.x - b.x) <= r && Math.abs(a.y - b.y) <= r;

export function hitTest(d: Diagram, selection: readonly string[], p: Point): Hit {
  if (selection.length === 1) {
    const one = d.items.find((i) => i.id === selection[0]);
    if (one && one.type === "polygon") {
      const corner = outline(one)!.findIndex((c) => near(c, p, 5));
      if (corner >= 0) return { kind: "corner", id: one.id, corner };
    } else if (one && isShape(one)) {
      // A dot is too small to resize; dragging it just moves it.
      if (one.type !== "dot") {
        for (let h = 0; h < 8; h++) if (near(shapeHandle(one, h), p, 5)) return { kind: "handle", id: one.id, handle: h };
      }
    } else if (one && isLine(one)) {
      const e = lineEnds(d, one);
      if (near(e.b, p)) return { kind: "end", id: one.id, which: "b" };
      if (near(e.a, p)) return { kind: "end", id: one.id, which: "a" };
      if (one.type === "curve" && near(pointAt(e, 0.5), p)) return { kind: "bend", id: one.id };
    }
  }
  // A selected line stays grabbable even where a shape covers it.
  for (const id of selection) {
    const item = d.items.find((i) => i.id === id);
    if (item && isLine(item) && distanceToLine(p, lineEnds(d, item)) <= 5) return { kind: "item", id };
  }
  const item = itemAt(d, p);
  return item ? { kind: "item", id: item.id } : { kind: "empty" };
}

/** Where a polygon's corner goes: in line with the shapes and its other corners, or at 15° steps from the one before. */
function placeCorner(d: Diagram, p: Point, others: readonly Point[], before: Point | undefined, mods: Mods, skip = new Set<string>()) {
  if (mods.shift && before) return { point: snapAngle(before, p), guides: [] as Guide[] };
  if (mods.alt) return { point: p, guides: [] as Guide[] };
  const targets = alignTargets(d, skip);
  targets.xs.push(...others.map((o) => o.x));
  targets.ys.push(...others.map((o) => o.y));
  return snapPoint(p, targets);
}

/** Is the pointer back on the first corner, with enough corners to close? */
export const closes = (points: readonly Point[], p: Point): boolean => points.length >= 3 && length(sub(p, points[0]!)) <= 9;

/** Close the polygon being clicked out. With fewer than three corners there's nothing to keep. */
export function finishPolygon(s: EditState, d: Diagram): Result {
  const g = s.gesture;
  if (g?.kind !== "polygon" || g.points.length < 3) return { state: idle(s) };
  const shape: Shape = newShape("polygon", g.id, polygonFrom(g.points));
  return { state: idle(s, { tool: "select", selection: [g.id] }), commit: fitContent({ ...d, items: [...d.items, shape] }) };
}

/** Take back the last corner, or stop if it was the first. */
function dropCorner(s: EditState): Result {
  const g = s.gesture;
  if (g?.kind !== "polygon" || g.points.length < 2) return { state: idle(s) };
  return { state: { ...s, gesture: { ...g, points: g.points.slice(0, -1) } } };
}

function polygonClick(s: EditState, d: Diagram, p: Point, mods: Mods): Result {
  const g = s.gesture;
  if (g?.kind !== "polygon") return { state: s };
  const last = g.points[g.points.length - 1]!;
  const at = placeCorner(d, p, g.points, last, mods).point;
  if (closes(g.points, p) || closes(g.points, at)) return finishPolygon(s, d);
  // The same spot twice (a double-click) is the end too.
  if (length(sub(at, last)) < 4) return g.points.length >= 3 ? finishPolygon(s, d) : { state: s };
  return { state: { ...s, gesture: { ...g, points: [...g.points, at], at } } };
}

export function pointerDown(s: EditState, d: Diagram, p: Point, mods: Mods = {}): Result {
  if (s.gesture?.kind === "polygon") return polygonClick(s, d, p, mods);
  const base = idle(s);
  if (s.tool !== "select") {
    const tool = s.tool;
    const id = newId();
    const targets = alignTargets(d, new Set());
    const at = mods.alt ? p : snapPoint(p, targets).point;
    if (tool === "line" || tool === "arrow" || tool === "curve") {
      const glue = mods.alt ? undefined : glueTargetAt(d, p)?.id;
      return { state: { ...base, selection: [], gesture: { kind: "line", type: tool, id, glue, start: glue ? p : at, moved: false } } };
    }
    if (tool === "polygon") {
      return { state: { ...base, selection: [], gesture: { kind: "polygon", id, points: [at], at, start: at, moved: false } } };
    }
    return { state: { ...base, selection: [], gesture: { kind: "shape", type: tool, id, start: at, moved: false } } };
  }
  const hit = hitTest(d, s.selection, p);
  const start = { x: p.x, y: p.y };
  switch (hit.kind) {
    case "handle":
      return { state: { ...base, gesture: { kind: "resize", id: hit.id, handle: hit.handle, start, moved: false } } };
    case "end":
      return { state: { ...base, gesture: { kind: "end", id: hit.id, which: hit.which, start, moved: false } } };
    case "bend":
      return { state: { ...base, gesture: { kind: "bend", id: hit.id, start, moved: false } } };
    case "corner":
      return { state: { ...base, gesture: { kind: "corner", id: hit.id, corner: hit.corner, start, moved: false } } };
    case "empty": {
      const keep = mods.shift ? s.selection : [];
      return { state: { ...base, selection: keep, gesture: { kind: "marquee", keep, start, moved: false } } };
    }
    case "item": {
      if (mods.shift) {
        const selection = s.selection.includes(hit.id) ? s.selection.filter((i) => i !== hit.id) : [...s.selection, hit.id];
        return { state: { ...base, selection } };
      }
      const selection = s.selection.includes(hit.id) ? s.selection : [hit.id];
      return { state: { ...base, selection, gesture: { kind: "move", ids: selection, clicked: hit.id, start, moved: false } } };
    }
  }
}

function newShape(type: ShapeType, id: string, box: Box & { points?: Point[] }): Shape {
  const shape: Shape = { id, type, ...box, label: "", color: "blue", dashed: false, fill: type !== "text" };
  return type === "polygon" && !shape.points ? { ...shape, points: RAMP } : shape;
}

function newLine(type: LineType, id: string, a: End, b: End): Line {
  return { id, type, a, b, label: "", color: "ink", dashed: false, bend: type === "curve" ? 32 : 0 };
}

const toEnd = (p: Point, glue: string | undefined): End => (glue ? { x: p.x, y: p.y, glue } : { x: p.x, y: p.y });

export function pointerMove(s: EditState, d: Diagram, p: Point, mods: Mods = {}): Result {
  const g = s.gesture;
  if (!g) return { state: s };
  if (g.kind === "polygon") {
    const { point, guides } = placeCorner(d, p, g.points, g.points[g.points.length - 1], mods);
    return { state: { ...s, guides, gesture: { ...g, at: closes(g.points, p) ? g.points[0]! : point } } };
  }
  if (!g.moved && length(sub(p, g.start)) < 3) return { state: s };
  const gesture = { ...g, moved: true };
  const state = { ...s, gesture, guides: [] as Guide[], glueHint: null as string | null, square: null as Square | null };
  const delta = sub(p, g.start);

  switch (g.kind) {
    case "marquee": {
      const marquee = boxFrom(g.start, p);
      const inside = d.items.filter((i) => {
        const b = itemBox(d, i);
        return b.x >= marquee.x && b.y >= marquee.y && b.x + b.w <= marquee.x + marquee.w && b.y + b.h <= marquee.y + marquee.h;
      });
      const selection = [...new Set([...g.keep, ...inside.map((i) => i.id)])];
      return { state: { ...state, marquee, selection } };
    }
    case "shape": {
      let end = p;
      if (!mods.alt) {
        const snapped = snapPoint(p, alignTargets(d, new Set()));
        end = snapped.point;
        state.guides = snapped.guides;
      }
      let w = end.x - g.start.x;
      let h = end.y - g.start.y;
      if (mods.shift || g.type === "dot") {
        const side = Math.max(Math.abs(w), Math.abs(h));
        w = Math.sign(w || 1) * side;
        h = Math.sign(h || 1) * side;
        state.guides = [];
      }
      const size = SHAPE_SIZE[g.type];
      const box =
        g.type === "dot"
          ? { x: g.start.x - size.w / 2, y: g.start.y - size.h / 2, ...size }
          : boxFrom(g.start, { x: g.start.x + w, y: g.start.y + h });
      return { state: { ...state, preview: { ...d, items: [...d.items, newShape(g.type, g.id, { ...box, w: Math.max(box.w, 8), h: Math.max(box.h, 8) })] } } };
    }
    case "line": {
      const { point, glue, guides, square } = placeEnd(d, p, g.start, mods, g.glue, g.type === "curve" ? "never" : "after glue");
      const line = newLine(g.type, g.id, toEnd(g.start, g.glue), toEnd(point, glue));
      return { state: { ...state, guides, square, glueHint: glue ?? null, preview: settle({ ...d, items: [...d.items, line] }) } };
    }
    case "move": {
      // Dragging a force moves only its tip, which squares up with a tilted body.
      const force = g.ids.length === 1 ? d.items.find((i) => i.id === g.ids[0]) : undefined;
      if (force && isLine(force) && force.attached && !force.b.glue && force.type !== "curve" && !mods.alt) {
        const square = squareOff(d, force.a.glue, add(force.b, delta));
        if (square) {
          const b = square.point;
          return { state: { ...state, square, preview: settle(mapItems(d, g.ids, (i) => ({ ...(i as Line), b }))) } };
        }
      }
      const moving = new Set(g.ids);
      const box = unionBoxes(d.items.filter((i) => moving.has(i.id)).map((i) => itemBox(d, i)));
      let { x: dx, y: dy } = delta;
      if (box && !mods.alt) {
        const snapped = snapBox({ ...box, x: box.x + dx, y: box.y + dy }, alignTargets(d, moving));
        dx += snapped.dx;
        dy += snapped.dy;
        state.guides = snapped.guides;
      }
      return { state: { ...state, preview: moveItems(d, g.ids, dx, dy) } };
    }
    case "resize": {
      const shape = d.items.find((i) => i.id === g.id);
      if (!shape || !isShape(shape)) return { state };
      const h = HANDLES[g.handle];
      // A tilted box is resized along its own sides, where the page's guides mean nothing.
      const angle = shape.angle ?? 0;
      let at = add(handlePoint(shape, g.handle), turn(delta, { x: 0, y: 0 }, -angle));
      if (!mods.alt && !angle) {
        const snapped = snapPoint(at, alignTargets(d, new Set([g.id])));
        at = snapped.point;
        state.guides = snapped.guides.filter((q) => (q.axis === "x" ? h.x !== 0 : h.y !== 0));
      }
      let left = shape.x;
      let right = shape.x + shape.w;
      let top = shape.y;
      let bottom = shape.y + shape.h;
      if (h.x === -1) left = Math.min(at.x, right - 8);
      if (h.x === 1) right = Math.max(at.x, left + 8);
      if (h.y === -1) top = Math.min(at.y, bottom - 8);
      if (h.y === 1) bottom = Math.max(at.y, top + 8);
      if (mods.shift) {
        // Keep circles round: both sides take the larger one, from the fixed corner.
        const side = Math.max(right - left, bottom - top);
        if (h.x === -1) left = right - side;
        else right = left + side;
        if (h.y === -1) top = bottom - side;
        else bottom = top + side;
      }
      const w = right - left;
      const height = bottom - top;
      // Its center moved along its own sides too; that keeps the far corner where it was.
      const c = turn({ x: left + w / 2, y: top + height / 2 }, center(shape), angle);
      const resized = mapItems(d, [g.id], (i) => ({ ...i, x: c.x - w / 2, y: c.y - height / 2, w, h: height }));
      return { state: { ...state, preview: settle(carryForces(d, resized)) } };
    }
    case "end": {
      const line = d.items.find((i) => i.id === g.id);
      if (!line || !isLine(line)) return { state };
      const ends = lineEnds(d, line);
      const other = g.which === "a" ? "b" : "a";
      const order = line.type === "curve" ? "never" : line.attached && g.which === "b" ? "before glue" : "after glue";
      const { point, glue, guides, square } = placeEnd(d, p, ends[other], mods, line[other].glue, order);
      const next = mapItems(d, [g.id], (i) => {
        const l = { ...(i as Line), [g.which]: toEnd(point, glue) };
        // A force whose foot is pulled off its body is an ordinary arrow.
        if (g.which === "a" && glue !== line.a.glue) delete l.attached;
        return l;
      });
      return { state: { ...state, guides, square, glueHint: glue ?? null, preview: settle(next) } };
    }
    case "corner": {
      const shape = d.items.find((i) => i.id === g.id);
      if (!shape || shape.type !== "polygon") return { state };
      const corners = outline(shape)!;
      const others = corners.filter((_, i) => i !== g.corner);
      const before = corners[(g.corner + corners.length - 1) % corners.length];
      const { point, guides } = placeCorner(d, add(corners[g.corner]!, delta), others, before, mods, new Set([g.id]));
      corners[g.corner] = point;
      const reshaped = mapItems(d, [g.id], (i) => ({ ...(i as Shape), ...polygonFrom(corners) }));
      return { state: { ...state, guides, preview: settle(carryForces(d, reshaped)) } };
    }
    case "bend": {
      const line = d.items.find((i) => i.id === g.id);
      if (!line || !isLine(line)) return { state };
      const e = lineEnds(d, line);
      const along = sub(e.b, e.a);
      const l = length(along) || 1;
      const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 };
      const off = sub(p, mid);
      let bend = (off.x * -along.y + off.y * along.x) / l;
      if (!mods.alt) bend = Math.round(bend / GRID) * GRID;
      return { state: { ...state, preview: settle(mapItems(d, [g.id], (i) => ({ ...i, bend }))) } };
    }
  }
}

/**
 * Where a dragged line end lands: stuck to a shape, square to the tilted box at
 * its other end, on a 15° step, or snapped. A force on a ramp has the ramp under
 * its tip, so for forces square comes before sticking to a shape.
 */
function placeEnd(
  d: Diagram,
  p: Point,
  from: Point,
  mods: Mods,
  otherGlue: string | undefined,
  squareUp: "before glue" | "after glue" | "never",
): { point: Point; glue?: string; guides: Guide[]; square: Square | null } {
  const plain = { guides: [], square: null };
  if (mods.alt) return { ...plain, point: p };
  const square = squareUp === "never" || mods.shift ? null : squareOff(d, otherGlue, p);
  if (square && squareUp === "before glue") return { ...plain, point: square.point, square };
  const target = glueTargetAt(d, p, otherGlue);
  if (target) return { ...plain, point: p, glue: target.id };
  if (mods.shift) return { ...plain, point: snapAngle(from, p) };
  if (square) return { ...plain, point: square.point, square };
  // The other end counts as something to line up with, for level and upright lines.
  const targets = alignTargets(d, new Set());
  targets.xs.push(from.x);
  targets.ys.push(from.y);
  return { ...plain, ...snapPoint(p, targets) };
}

export function pointerUp(s: EditState, d: Diagram): Result {
  const g = s.gesture;
  if (!g) return { state: idle(s) };
  if (g.kind === "marquee") return { state: idle(s) };
  if (g.kind === "polygon") {
    // Dragging out a side works as well as clicking its two ends.
    const dragged = length(sub(g.at, g.points[g.points.length - 1]!)) >= 8;
    return dragged && !closes(g.points, g.at) ? { state: { ...s, gesture: { ...g, points: [...g.points, g.at] } } } : { state: s };
  }
  if (g.kind === "shape") {
    const size = SHAPE_SIZE[g.type];
    // A click without a drag drops a default-sized one, centred on the click.
    const drawn = g.moved && s.preview ? s.preview : { ...d, items: [...d.items, newShape(g.type, g.id, { x: g.start.x - size.w / 2, y: g.start.y - size.h / 2, ...size })] };
    return {
      state: idle(s, { tool: "select", selection: [g.id] }),
      commit: fitContent(drawn),
      ...(g.type === "text" ? { editLabel: { id: g.id } } : {}),
    };
  }
  if (g.kind === "line") {
    const line = s.preview?.items.find((i) => i.id === g.id);
    if (!g.moved || !line || !isLine(line) || !s.preview) return { state: idle(s, { selection: [] }) };
    const e = lineEnds(s.preview, line);
    if (length(sub(e.b, e.a)) < 8) return { state: idle(s, { selection: [] }) };
    return { state: idle(s, { tool: "select", selection: [g.id] }), commit: fitContent(s.preview) };
  }
  if (!g.moved || !s.preview) {
    // A plain click on one of several selected items picks just that one.
    return { state: idle(s, g.kind === "move" ? { selection: [g.clicked] } : {}) };
  }
  return { state: idle(s), commit: fitContent(s.preview) };
}

export interface Key {
  key: string;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
  repeat?: boolean;
}

/** The tool strip's buttons and their keys go through the same commands. */
export type Command = "color" | "dashed" | "fill" | "front" | "back" | "delete" | "force" | "duplicate" | "label" | "snap" | "done";

export function runCommand(s: EditState, d: Diagram, cmd: Command): Result {
  const sel = s.selection;
  const picked = d.items.filter((i) => sel.includes(i.id));
  const none: Result = { state: s };
  if (cmd === "done") return { state: idle(s, { tool: "select", selection: [] }), exit: true };
  if (cmd === "force") {
    const body = picked.find(isShape) ?? picked.filter(isLine).map((l) => d.items.find((i) => i.id === l.a.glue)).find(Boolean);
    const added = body && addForce(d, body.id);
    if (!added) return none;
    return { state: idle(s, { tool: "select", selection: [added.id] }), commit: added.diagram, editLabel: { id: added.id } };
  }
  if (picked.length === 0) return none;
  if (cmd === "snap") {
    // Onto the slope it's near, or if there's none, back to straight.
    const offer = snapOffer(d, sel);
    if (offer) return { state: s, commit: applySnap(d, offer) };
    const box = tilted(d, sel);
    return box ? { state: s, commit: straighten(d, box.id) } : none;
  }
  switch (cmd) {
    case "color": {
      const color = nextColor(picked[0].color);
      return { state: s, commit: mapItems(d, sel, (i) => ({ ...i, color })) };
    }
    case "dashed": {
      const dashed = !picked[0].dashed;
      return { state: s, commit: mapItems(d, sel, (i) => ({ ...i, dashed })) };
    }
    case "fill": {
      const shapes = picked.filter(isShape);
      if (shapes.length === 0) return none;
      const fill = !shapes[0].fill;
      return { state: s, commit: mapItems(d, sel, (i) => (isShape(i) ? { ...i, fill } : i)) };
    }
    case "front":
    case "back":
      return { state: s, commit: reorder(d, sel, cmd) };
    case "delete":
      return { state: idle(s, { selection: [] }), commit: removeItems(d, sel) };
    case "duplicate": {
      const { diagram, selection } = pasteItems(d, copyItems(d, sel), GRID * 2);
      return { state: idle(s, { selection }), commit: fitContent(diagram) };
    }
    case "label":
      return { state: s, editLabel: { id: picked[0].id } };
  }
}

export const ARROWS: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

const COMMAND_KEYS: Record<string, Command> = { k: "color", h: "dashed", i: "fill", "]": "front", "[": "back", f: "force" };

export function keyPress(s: EditState, d: Diagram, k: Key, clipboard: Item[] = []): Result {
  const used = (r: Result): Result => ({ used: true, ...r });
  const same = used({ state: s });
  const lower = k.key.toLowerCase();

  if (s.gesture?.kind === "polygon") {
    if (k.key === "Enter") return s.gesture.points.length >= 3 ? used(finishPolygon(s, d)) : same;
    if (k.key === "Backspace" || k.key === "Delete" || (k.meta && lower === "z")) return used(dropCorner(s));
  }

  if (k.key === "Escape") {
    if (s.gesture) return used({ state: idle(s) });
    if (s.tool !== "select") return used({ state: idle(s, { tool: "select" }) });
    if (s.selection.length) return used({ state: idle(s, { selection: [] }) });
    return used(runCommand(s, d, "done"));
  }

  if (k.meta) {
    if (lower === "a") return used({ state: idle(s, { tool: "select", selection: d.items.map((i) => i.id) }) });
    if (lower === "d") return used(runCommand(s, d, "duplicate"));
    if (lower === "c" || lower === "x") {
      if (!s.selection.length) return same;
      const copied = copyItems(d, s.selection);
      const after = lower === "x" ? runCommand(s, d, "delete") : { state: s };
      return used({ ...after, clipboard: copied });
    }
    if (lower === "v") {
      if (!clipboard.length) return same;
      // Offset until the copy doesn't sit exactly on something already there.
      let by = 0;
      const first = JSON.stringify(spot(clipboard[0]));
      const taken = new Set(d.items.map((i) => JSON.stringify(spot(i))));
      while (by < GRID * 40 && (by === 0 ? taken.has(first) : taken.has(JSON.stringify(spot(clipboard[0], by))))) by += GRID * 2;
      const { diagram, selection } = pasteItems(d, clipboard, by);
      return used({ state: idle(s, { tool: "select", selection }), commit: fitContent(diagram) });
    }
    return { state: s };
  }

  if (k.key === "Delete" || k.key === "Backspace") return used(runCommand(s, d, "delete"));

  const arrow = ARROWS[k.key];
  if (arrow) {
    if (!s.selection.length) return same;
    if (k.alt && s.selection.length === 1) {
      const aimed = pointForce(d, s.selection[0], arrow);
      return aimed ? used({ state: s, commit: aimed }) : same;
    }
    const step = k.shift ? 10 : 1;
    return used({ state: s, commit: fitContent(moveItems(d, s.selection, arrow.x * step, arrow.y * step)), merge: k.repeat });
  }

  // Tab walks the items, so everything can be reached without the mouse.
  if (k.key === "Tab") {
    if (!d.items.length) return { state: s };
    const at = s.selection.length ? d.items.findIndex((i) => i.id === s.selection[s.selection.length - 1]) : -1;
    const next = at < 0 ? (k.shift ? d.items.length - 1 : 0) : at + (k.shift ? -1 : 1);
    // Past either end, let the browser move on (to the tool strip).
    if (next < 0 || next >= d.items.length) return { state: idle(s, { selection: [] }) };
    return used({ state: idle(s, { tool: "select", selection: [d.items[next].id] }) });
  }

  if (k.key === "Enter") {
    if (s.tool === "line" || s.tool === "arrow" || s.tool === "curve") return same;
    if (s.tool !== "select") {
      // Enter places the chosen shape in the middle (stepping aside if taken).
      const size = SHAPE_SIZE[s.tool];
      let x = Math.round((d.width / 2 - size.w / 2) / GRID) * GRID;
      let y = Math.round(((d.height * 96) / 2 - size.h / 2) / GRID) * GRID;
      while (d.items.some((i) => isShape(i) && i.x === x && i.y === y)) {
        x += GRID * 3;
        y += GRID * 3;
      }
      const shape = newShape(s.tool, newId(), { x, y, ...size });
      return used({
        state: idle(s, { tool: "select", selection: [shape.id] }),
        commit: fitContent({ ...d, items: [...d.items, shape] }),
        ...(s.tool === "text" ? { editLabel: { id: shape.id } } : {}),
      });
    }
    return s.selection.length === 1 ? used(runCommand(s, d, "label")) : same;
  }

  // With two shapes picked, a line tool's key joins them.
  const tool = TOOL_KEYS[k.key];
  if (tool && !k.alt) {
    if ((tool === "line" || tool === "arrow" || tool === "curve") && s.selection.length === 2) {
      const [from, to] = s.selection.map((id) => d.items.find((i) => i.id === id));
      if (from && to && isShape(from) && isShape(to)) {
        const joined = connect(d, from, to, tool);
        return used({ state: idle(s, { selection: [joined.id] }), commit: joined.diagram });
      }
    }
    return used({ state: idle(s, { tool }) });
  }
  if (k.key === "/" && (snapOffer(d, s.selection) || tilted(d, s.selection))) return used(runCommand(s, d, "snap"));
  const cmd = COMMAND_KEYS[k.key];
  if (cmd && !k.alt) return used(runCommand(s, d, cmd));

  // Anything else typed with one item selected starts its label.
  if (k.key.length === 1 && k.key !== " " && s.selection.length === 1) {
    return used({ state: s, editLabel: { id: s.selection[0], seed: k.key } });
  }
  // Space and stray letters must not scroll the page or replace the block.
  return k.key.length === 1 ? same : { state: s };
}

/** A comparable position, `by` px further down and right. */
function spot(i: Item, by = 0): number[] {
  const p = isShape(i) ? [i.x, i.y] : [i.a.x, i.a.y, i.b.x, i.b.y];
  return p.map((v) => Math.round(v + by));
}

