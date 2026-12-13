// Which structure is the caret inside? Used to draw a box around it while you
// type in it (a vector's slot, a root, a fraction, an exponent…), so you can
// see you're "inside" and that Space takes you back out (MATH_INPUT.md).
//
// MathLive numbers every item of a formula (offsets 1..lastOffset) and gives
// each a nesting depth. A structure's children come right before the
// structure's own item, so the structure the caret is in is the first item
// after the caret that's shallower than the caret's own depth.

export interface ItemInfo {
  depth: number;
}

/**
 * The offset of the structure item that contains the caret at `position`, or
 * null at the top level. `info(k)` describes item k (1..last).
 */
export function enclosingStructure(position: number, last: number, info: (k: number) => ItemInfo | undefined): number | null {
  // Item `position` is the one just before the caret; at the start of a slot
  // it's the slot's invisible first item, which has the slot's depth.
  const depth = position > 0 ? (info(position)?.depth ?? 0) : 0;
  if (depth === 0) return null;
  for (let k = position + 1; k <= last; k++) {
    if ((info(k)?.depth ?? 0) < depth) return k;
  }
  return null;
}
