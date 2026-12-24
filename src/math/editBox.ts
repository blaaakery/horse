// The faint orange dotted box around the part of a formula you're typing in:
// what's under a vector's arrow, a unit, an exponent, a bound… Without it there's
// nothing to say whether the next letter goes inside or after (D-077).
//
// MathLive redraws the whole field on every edit and caret move, so the box is
// put back after each redraw, in the same frame. It sits inside the field's
// content, behind the letters, so it scrolls and zooms with them.
import type { MathfieldElement } from "./mathlive";
import type { Item, Span } from "./slots";

const CLASS = "horse-edit-box";
/** Room between the letters and the box, px. */
const AIR = 2;

const CSS = `
.${CLASS} {
  position: absolute;
  box-sizing: border-box;
  border: 1px dotted color-mix(in srgb, var(--horse-brand) 65%, transparent);
  border-radius: 2px;
  background: color-mix(in srgb, var(--horse-brand) 12%, transparent);
  pointer-events: none;
}
@media print {
  .${CLASS} { display: none; }
}`;

/**
 * The branch (exponent, bound, inside of \vec…) the caret at `p` is in, as the
 * items after its marker; null on the formula's top level. Each branch starts
 * with an empty marker item, and anything nested in it is deeper (slots.ts).
 */
export function branchAt(item: (k: number) => Item | undefined, p: number, last: number): Span | null {
  const depth = item(p)?.depth ?? 0;
  if (depth <= 0) return null;
  const marker = (k: number) => item(k)?.latex === "" && item(k)?.depth === depth;
  let a = p;
  while (a > 0 && !marker(a)) a--;
  let b = p;
  while (b < last && (item(b + 1)?.depth ?? 0) >= depth && !marker(b + 1)) b++;
  return { a, b };
}

/** Draw the box in `mf` while it has the keyboard. `slotAt` knows the slots that aren't branches (an integrand). */
export function showEditBox(mf: MathfieldElement, slotAt: (p: number) => Span | null): void {
  // One watcher at a time: two would each take the other's box for a redraw, forever.
  let stop = () => {};
  const start = () => {
    stop();
    const root = mf.shadowRoot;
    const content = root?.querySelector<HTMLElement>("[part=content]");
    if (!root || !content) return;
    if (!root.querySelector(`style[data-${CLASS}]`)) {
      const style = document.createElement("style");
      style.setAttribute(`data-${CLASS}`, "");
      style.textContent = CSS;
      root.append(style);
    }
    const draw = () => {
      content.querySelector(`.${CLASS}`)?.remove();
      const place = document.activeElement === mf ? measure(mf, content, slotAt) : null;
      if (place) {
        const box = document.createElement("div");
        box.className = CLASS;
        for (const side of ["left", "top", "width", "height"] as const) box.style[side] = `${place[side].toFixed(2)}px`;
        content.prepend(box);
      }
      observer.takeRecords(); // our own change isn't a redraw
    };
    const observer = new MutationObserver(draw);
    observer.observe(content, { childList: true });
    mf.addEventListener("blur", draw);
    stop = () => {
      observer.disconnect();
      mf.removeEventListener("blur", draw);
    };
  };
  if (mf.shadowRoot?.querySelector("[part=content]")) start();
  // Every time: a field moved on the page is unmounted and mounted again.
  mf.addEventListener("mount", start);
  mf.addEventListener("unmount", () => stop());
}

/**
 * The letters drawn in the caret's row. MathLive can't say where things under an
 * accent (\vec, \hat) are, but it draws every branch as a row of its own, right
 * after a strut. With nothing there but the caret, that's the caret.
 */
function drawnRow(content: HTMLElement): Element[] {
  const caret = content.querySelector(".ML__caret, .ML__text-caret, .ML__selected");
  if (!caret) return [];
  let row: Element = caret;
  while (row.parentElement && row !== content && !row.previousElementSibling?.classList.contains("ML__pstrut")) row = row.parentElement;
  if (row === content) return [caret];
  const letters = [...row.querySelectorAll("*")].filter(
    (el) => el.childElementCount === 0 && el.textContent?.trim() && !el.closest(".ML__pstrut, .ML__vlist-s, .ML__caret, .ML__text-caret"),
  );
  return letters.length ? letters : [caret];
}

function measure(mf: MathfieldElement, content: HTMLElement, slotAt: (p: number) => Span | null) {
  const p = mf.position;
  const span = slotAt(p) ?? branchAt((k) => mf.getElementInfo(k), p, mf.lastOffset);
  if (!span) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const include = (r: DOMRect | undefined) => {
    if (!r || r.height === 0) return;
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  };
  let known = true;
  for (let k = span.a + 1; k <= span.b; k++) {
    const bounds = mf.getElementInfo(k)?.bounds;
    if (bounds) include(bounds);
    else known = false;
  }
  if (!known || left > right) for (const el of drawnRow(content)) include(el.getBoundingClientRect());
  if (left > right) return null;
  const origin = content.getBoundingClientRect();
  const zoom = content.offsetWidth ? origin.width / content.offsetWidth : 1;
  return {
    left: (left - origin.left) / zoom + content.scrollLeft - AIR,
    top: (top - origin.top) / zoom + content.scrollTop - AIR,
    width: (right - left) / zoom + 2 * AIR,
    height: (bottom - top) / zoom + 2 * AIR,
  };
}
