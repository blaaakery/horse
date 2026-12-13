// While you type inside a structure (a vector's slot, a root, a fraction, an
// exponent…), a soft box shows which one you're in. Leaving it (Space at the
// end, →, Tab…) takes the box away. See src/math/caretGroup.ts for how the
// structure is found.
import type { MathfieldElement } from "mathlive";
import { enclosingStructure } from "../../math/caretGroup";

/** Room around the structure, in px, so the box doesn't touch it. */
const PAD = 2;

/** The structure's box, or (for one MathLive gives no box, like an exponent) the box around its contents. */
function boundsOf(mf: MathfieldElement, k: number): DOMRect | null {
  const own = mf.getElementInfo(k)?.bounds;
  if (own && own.width > 0) return own;
  const depth = mf.getElementInfo(k)?.depth ?? 0;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  // Its contents are the deeper items right before it.
  for (let j = k - 1; j >= 1; j--) {
    const info = mf.getElementInfo(j);
    if ((info?.depth ?? 0) <= depth) break;
    const b = info?.bounds;
    if (!b || b.width === 0) continue;
    left = Math.min(left, b.left);
    top = Math.min(top, b.top);
    right = Math.max(right, b.right);
    bottom = Math.max(bottom, b.bottom);
  }
  return Number.isFinite(left) ? new DOMRect(left, top, right - left, bottom - top) : null;
}

/** Adds the box to a formula's node view. Returns a function that removes it. */
export function attachCaretGroupMarker(mf: MathfieldElement, host: HTMLElement): () => void {
  const marker = document.createElement("span");
  marker.className = "math-caret-group";
  marker.hidden = true;
  marker.setAttribute("aria-hidden", "true");
  host.append(marker);

  let frame = 0;
  const place = () => {
    frame = 0;
    const k = mf.hasFocus()
      ? enclosingStructure(mf.position, mf.lastOffset, (i) => ({ depth: mf.getElementInfo(i)?.depth ?? 0 }))
      : null;
    const r = k === null ? null : boundsOf(mf, k);
    if (!r) {
      marker.hidden = true;
      return;
    }
    const h = host.getBoundingClientRect();
    // Rects include any page zoom; the box's own px don't. Convert.
    const scale = host.offsetWidth > 0 ? h.width / host.offsetWidth : 1;
    marker.hidden = false;
    marker.style.left = `${(r.left - h.left) / scale - PAD}px`;
    marker.style.top = `${(r.top - h.top) / scale - PAD}px`;
    marker.style.width = `${r.width / scale + 2 * PAD}px`;
    marker.style.height = `${r.height / scale + 2 * PAD}px`;
  };
  // After MathLive has redrawn, so the boxes are current.
  const update = () => {
    if (!frame) frame = requestAnimationFrame(place);
  };
  const events = ["selection-change", "input", "focus", "blur"] as const;
  events.forEach((e) => mf.addEventListener(e, update));
  return () => {
    events.forEach((e) => mf.removeEventListener(e, update));
    if (frame) cancelAnimationFrame(frame);
    marker.remove();
  };
}
