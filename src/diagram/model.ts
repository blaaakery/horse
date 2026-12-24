// What a diagram is: shapes and lines in one front-to-back list, stored as
// JSON attributes on the diagramBlock node (content.json). WHY one list: order
// is the drawing order, so "front" and "back" are just moving an item.
//
// Coordinates are CSS px (96 per inch) from the diagram's top-left corner.
// Everything read from a file goes through readDiagram, which fills in or drops
// whatever is missing or wrong, so a damaged note still opens.

export const PX_PER_INCH = 96;
/** The text width of a Letter page with 1-inch margins. */
export const DEFAULT_WIDTH = 624;
export const DEFAULT_HEIGHT = 2.5; // inches
export const MIN_HEIGHT = 1;
export const MAX_HEIGHT = 9;

export const SHAPE_TYPES = ["rect", "ellipse", "text", "dot", "polygon"] as const;
export const LINE_TYPES = ["line", "arrow", "curve"] as const;
/** "blue" is Draw's default; the rest are the chart series and plain ink. */
export const COLORS = ["blue", "l1", "l2", "l3", "ink"] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];
export type LineType = (typeof LINE_TYPES)[number];
export type DiagramColor = (typeof COLORS)[number];

interface Common {
  id: string;
  /** Plain text with `$…$` formulas inside (labels.ts). */
  label: string;
  color: DiagramColor;
  dashed: boolean;
}

export interface Shape extends Common {
  type: ShapeType;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: boolean;
  /** A box turned about its center, degrees clockwise (rest.ts). Left out when it's straight. */
  angle?: number;
  /** A polygon's corners, from 0 to 1 across and down its x/y/w/h box, so moving and scaling are the same as for a box. */
  points?: Corner[];
}

export interface Corner {
  x: number;
  y: number;
}

/** A ramp: what a polygon is when it's placed without clicking its corners. */
export const RAMP: Corner[] = [
  { x: 0, y: 1 },
  { x: 1, y: 1 },
  { x: 1, y: 0 },
];

export interface End {
  x: number;
  y: number;
  /** The id of the shape this end is stuck to; its x/y then follow the outline. */
  glue?: string;
}

export interface Line extends Common {
  type: LineType;
  a: End;
  b: End;
  /** Curved arrows: how far the middle is pushed sideways. */
  bend: number;
  /** A free-body force: its free end moves along with the body it starts on. */
  attached?: boolean;
}

export type Item = Shape | Line;

export interface Diagram {
  items: Item[];
  /** Inches. */
  height: number;
  /** The text width it was last drawn at, px (used when there's no page to measure). */
  width: number;
}

export const isShape = (i: Item): i is Shape => (SHAPE_TYPES as readonly string[]).includes(i.type);
export const isLine = (i: Item): i is Line => (LINE_TYPES as readonly string[]).includes(i.type);

export function newId(): string {
  return `d${Math.random().toString(36).slice(2, 9)}`;
}

export const emptyDiagram = (): Diagram => ({ items: [], height: DEFAULT_HEIGHT, width: DEFAULT_WIDTH });

const LIMIT = 5000;
const num = (v: unknown, fallback: number, min = -LIMIT, max = LIMIT): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function readEnd(v: unknown): End {
  const e = obj(v) ?? {};
  const end: End = { x: num(e.x, 0), y: num(e.y, 0) };
  if (typeof e.glue === "string" && e.glue) end.glue = e.glue;
  return end;
}

function readItem(v: unknown): Item | null {
  const o = obj(v);
  if (!o) return null;
  const type = str(o.type);
  const common = {
    id: str(o.id) || newId(),
    label: str(o.label),
    color: (COLORS as readonly string[]).includes(str(o.color)) ? (o.color as DiagramColor) : ("blue" as const),
    dashed: o.dashed === true,
  };
  if ((SHAPE_TYPES as readonly string[]).includes(type)) {
    const shape: Shape = {
      ...common,
      type: type as ShapeType,
      x: num(o.x, 0),
      y: num(o.y, 0),
      w: num(o.w, 96, 1),
      h: num(o.h, 56, 1),
      fill: typeof o.fill === "boolean" ? o.fill : type !== "text",
    };
    const angle = type === "rect" ? num(o.angle, 0, -360, 360) : 0;
    if (angle) shape.angle = angle;
    if (type === "polygon") {
      const corners = (Array.isArray(o.points) ? o.points : []).map(obj).filter((p) => p !== null);
      if (corners.length < 3) return null;
      shape.points = corners.slice(0, 200).map((p) => ({ x: num(p.x, 0, 0, 1), y: num(p.y, 0, 0, 1) }));
    }
    return shape;
  }
  if ((LINE_TYPES as readonly string[]).includes(type)) {
    const line: Line = { ...common, type: type as LineType, a: readEnd(o.a), b: readEnd(o.b), bend: num(o.bend, 0) };
    if (o.attached === true) line.attached = true;
    return line;
  }
  return null; // a kind from a newer horse: skipped on screen
}

export function readDiagram(attrs: unknown): Diagram {
  const a = obj(attrs) ?? {};
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const raw of Array.isArray(a.items) ? a.items : []) {
    const item = readItem(raw);
    if (!item) continue;
    if (seen.has(item.id)) item.id = newId();
    seen.add(item.id);
    items.push(item);
  }
  // Glue that points at nothing (or at itself) is dropped; the stored x/y remain.
  const shapes = new Set(items.filter(isShape).map((s) => s.id));
  for (const item of items) {
    if (!isLine(item)) continue;
    for (const end of [item.a, item.b]) if (end.glue && !shapes.has(end.glue)) delete end.glue;
  }
  return {
    items,
    height: num(a.height, DEFAULT_HEIGHT, MIN_HEIGHT, MAX_HEIGHT),
    width: num(a.width, DEFAULT_WIDTH, 96, 2000),
  };
}
