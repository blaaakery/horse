// Slots and Tab navigation (MATH_INPUT.md "Structures and slots"), as pure
// functions. No DOM and no MathLive here, so every rule can be unit-tested.
//
// Positions are MathLive caret offsets. MathLive stores a formula as one flat
// list of items: each branch (a numerator, a bound…) starts with an empty
// marker item, and a structure's own item comes right after its branches.
// `a+\frac{□}{□}` is: a(1) +(2) [marker(3) □(4)] [marker(5) □(6)] frac(7).
// So a structure is one unbroken run of positions, and so is each slot.

export const PLACEHOLDER = "\\placeholder{}";

/** Caret positions `a < p <= b` are inside. */
export interface Span {
  a: number;
  b: number;
}

export interface Structure {
  /** The whole structure: `a` is the caret right before it, `b` right after. */
  span: Span;
  /** Each slot, left to right on screen. */
  slots: Span[];
  /** Tree depth of each slot's contents (0 is the top level of the field). */
  depths: number[];
  /** Tree depth the structure itself sits at. */
  depth: number;
  /** Tab order, as indexes into `slots` (from the JSON's slotOrder). */
  tabOrder: number[];
  /** The Tab step the caret was last sent to. */
  step: number;
}

/** What MathLive's getElementInfo() tells us about one item. */
export interface Item {
  latex?: string;
  depth?: number;
}

export const inside = (s: Span, p: number): boolean => s.a < p && p <= s.b;

/**
 * Read the slots of a structure that was just inserted between positions
 * `from` and `end`. Returns null if they don't match what the command says
 * (then we simply don't track it, and MathLive's own Tab takes over).
 */
export function buildStructure(
  item: (k: number) => Item | undefined,
  from: number,
  end: number,
  tabOrder: readonly number[],
  depth: number,
): Structure | null {
  const slots: Span[] = [];
  const depths: number[] = [];
  for (let k = from + 1; k <= end; k++) {
    const it = item(k);
    if (it?.latex !== PLACEHOLDER) continue;
    // A slot that is a branch (a bound, a numerator) starts at its marker,
    // so the caret can sit at the branch's start. A slot that is just the
    // next thing in line (the integrand) starts right before the box.
    const startsBranch = k - 1 > from && item(k - 1)?.latex === "";
    slots.push({ a: startsBranch ? k - 2 : k - 1, b: k });
    depths.push(it.depth ?? depth);
  }
  if (slots.length === 0 || slots.length !== tabOrder.length) return null;
  return { span: { a: from, b: end }, slots, depths, depth, tabOrder: [...tabOrder], step: 0 };
}

/**
 * An edit at caret position `p` changed the number of items by `d`. Every
 * boundary at or after `p` moves with it, so typing at the end of a slot
 * grows that slot and pushes everything after it along.
 */
export function shiftSpan(s: Span, p: number, d: number): Span {
  return { a: s.a >= p ? s.a + d : s.a, b: s.b >= p ? s.b + d : s.b };
}

export function shiftStructure(s: Structure, p: number, d: number): Structure {
  return { ...s, span: shiftSpan(s.span, p, d), slots: s.slots.map((x) => shiftSpan(x, p, d)) };
}

/** Is the caret in this structure? Right after it doesn't count, unless that's also the end of its last slot. */
export function contains(s: Structure, p: number): boolean {
  return inside(s.span, p) && (p < s.span.b || s.slots.some((x) => inside(x, p)));
}

/** The innermost tracked structure the caret is in. */
export function innermost(structures: readonly Structure[], p: number): Structure | undefined {
  let best: Structure | undefined;
  for (const s of structures) {
    if (contains(s, p) && (!best || s.span.b - s.span.a < best.span.b - best.span.a)) best = s;
  }
  return best;
}

export type TabMove =
  /** Go to slot `slot` (index into `slots`), which is Tab step `step`. */
  | { kind: "slot"; structure: Structure; slot: number; step: number }
  /** Put the caret at `to`, right after (or before) the structure; it's done. */
  | { kind: "leave"; structure: Structure; to: number }
  /** The caret is in something nested (x², a `/` fraction): leave that first. */
  | { kind: "nested" }
  /** Nothing of ours to do; let MathLive handle the key. */
  | { kind: "none" };

/** Where Tab (dir 1) or Shift-Tab (dir -1) should go from caret `p` at tree depth `depth`. */
export function tabMove(structures: readonly Structure[], p: number, depth: number, dir: 1 | -1): TabMove {
  const s = innermost(structures, p);
  if (!s) return depth > 0 ? { kind: "nested" } : { kind: "none" };

  const slot = s.slots.findIndex((x) => inside(x, p));
  const slotDepth = slot >= 0 ? s.depths[slot] : s.depth;
  if (depth > slotDepth) return { kind: "nested" };

  const step = slot >= 0 ? s.tabOrder.indexOf(slot) : s.step;
  const next = step + dir;
  if (next < 0 || next >= s.tabOrder.length) {
    return { kind: "leave", structure: s, to: dir > 0 ? s.span.b : s.span.a };
  }
  return { kind: "slot", structure: s, slot: s.tabOrder[next], step: next };
}
