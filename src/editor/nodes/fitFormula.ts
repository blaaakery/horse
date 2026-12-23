// A formula wider than its line is drawn smaller until it fits, instead of
// running off the page (and being cut off in print) or over its own number.
import type { MathfieldElement } from "../../math/mathlive";

/** Smaller than this and it can't be read; what's left runs over the edge. */
const SMALLEST = 0.4;

/** The width there is for the formula, as it appears on screen. */
function room(dom: HTMLElement): number {
  const line = dom.classList.contains("math-display") ? dom : dom.closest<HTMLElement>("p, li, td, th, h1, h2, h3, blockquote");
  if (!line) return Infinity;
  const css = getComputedStyle(line);
  const px = (v: string) => parseFloat(v) || 0;
  const sides = px(css.paddingLeft) + px(css.paddingRight);
  const whole = css.boxSizing === "border-box" ? px(css.width) : px(css.width) + sides;
  // A share of the drawn width, so the page's zoom doesn't matter.
  return whole > 0 ? (line.getBoundingClientRect().width * (whole - sides)) / whole : Infinity;
}

/** Keeps `mf` fitted while it changes or the page does. Returns a function that stops. */
export function fitFormula(mf: MathfieldElement, dom: HTMLElement, em: number): () => void {
  let scale = 1;
  let frame = 0;
  const fit = () => {
    frame = 0;
    const drawn = mf.shadowRoot?.querySelector(".ML__latex")?.getBoundingClientRect().width ?? 0;
    if (!drawn) return;
    const natural = drawn / scale;
    const next = Math.max(SMALLEST, Math.min(1, (room(dom) - 6) / natural));
    // Ignore a hair's difference, or it would chase its own rounding.
    if (Math.abs(next - scale) < 0.01 && (next < 1 || scale === 1)) return;
    scale = next;
    mf.style.fontSize = scale === 1 ? "" : `${(em * scale).toFixed(3)}em`;
  };
  const soon = () => {
    frame ||= requestAnimationFrame(fit);
  };
  const sizes = new ResizeObserver(soon);
  sizes.observe(dom);
  sizes.observe(mf);
  // MathLive redraws its inside on every change, whoever made it.
  const drawing = new MutationObserver(soon);
  if (mf.shadowRoot) drawing.observe(mf.shadowRoot, { childList: true, subtree: true });
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    drawing.disconnect();
  };
}
