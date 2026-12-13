// The vector arrow (\vec{v}). MathLive draws it as the combining character
// U+20D7, which is placed for one letter, sits too far right of it, and over
// a wider base ("34", "AB") ends up over one end (the owner's screenshots,
// 2026-12-13). A zero-width combining mark also can't be measured reliably,
// so it can't simply be nudged into place.
//
// Instead, after MathLive draws a formula, each vector arrow's glyph is hidden
// and our own arrow (→ from the same math font, drawn by CSS ::after) is put
// over the exact middle of the base, measured from the base's box. That works
// for any base and any size. The LaTeX stays \vec{…}, so files and Copy as
// LaTeX are unchanged. Hat, bar, dot and tilde were already fine and are left
// alone. Used in the live fields (watchArrows) and in typeset previews
// (Formula.tsx: barn cards, Navigator, Math deck).

export const VECTOR_ARROW = "⃗";
const CLASS = "horse-vec";

/** The CSS for our arrow. Goes in the page and in each field's shadow root. */
export const VECTOR_ARROW_CSS = `
.${CLASS} {
  position: relative;
  -webkit-text-fill-color: transparent; /* hide MathLive's own arrow glyph */
}
.${CLASS}::after {
  content: "\\2192";
  position: absolute;
  left: var(--horse-vec-x, 0);
  top: var(--horse-vec-top, 0);
  transform: translateX(-50%) scaleX(0.9);
  font-family: KaTeX_Main, "Times New Roman", serif;
  font-style: normal;
  font-size: 0.78em;
  line-height: 1;
  -webkit-text-fill-color: currentColor;
  pointer-events: none;
}`;

/**
 * Where our arrow's middle goes, in px from the arrow element's left edge.
 * Unzoomed px: CSS zoom scales them along with everything else. Exported for tests.
 */
export function arrowX(arrowLeft: number, baseLeft: number, baseWidth: number): number {
  return baseLeft + baseWidth / 2 - arrowLeft;
}

/**
 * Where our arrow's box starts, relative to MathLive's arrow element, as a
 * share of the font size. MathLive already raises that element to suit the
 * base (x, F, 34…), so a fixed offset from it lands at the right height.
 * Tuned by eye against MathLive's own glyph.
 */
export const ARROW_TOP = -0.26;

/** Put our arrow over the middle of the base, for every vector arrow under `root`. */
export function centerArrows(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>(".ML__accent-combining-char").forEach((arrow) => {
    if (arrow.textContent !== VECTOR_ARROW) return;
    // MathLive's accent: a vlist whose first row holds the base and a later row the arrow.
    const vlist = arrow.closest(".ML__vlist");
    const base = vlist?.firstElementChild?.lastElementChild as HTMLElement | null | undefined;
    if (!base || !arrow.isConnected) return;
    const a = arrow.getBoundingClientRect();
    const b = base.getBoundingClientRect();
    if (b.width === 0) return; // not laid out (hidden); the next redraw will do it
    // Rects include any page zoom; offsetWidth doesn't. Work in unzoomed px.
    const scale = base.offsetWidth > 0 ? b.width / base.offsetWidth : 1;
    const fontPx = Number.parseFloat(getComputedStyle(arrow).fontSize);
    const x = `${arrowX(a.left / scale, b.left / scale, b.width / scale).toFixed(2)}px`;
    const top = `${(ARROW_TOP * fontPx).toFixed(2)}px`;
    arrow.classList.add(CLASS);
    if (arrow.style.getPropertyValue("--horse-vec-x") !== x) arrow.style.setProperty("--horse-vec-x", x);
    if (arrow.style.getPropertyValue("--horse-vec-top") !== top) arrow.style.setProperty("--horse-vec-top", top);
  });
}

/** Add the arrow CSS to a root (the page or a field's shadow root) once. */
export function addArrowCss(root: Document | ShadowRoot): void {
  const host = root instanceof Document ? root.head : root;
  if (host.querySelector(`style[data-${CLASS}]`)) return;
  const style = document.createElement("style");
  style.setAttribute(`data-${CLASS}`, "");
  style.textContent = VECTOR_ARROW_CSS;
  host.append(style);
}

/** Keep a live field's vector arrows in place: MathLive redraws on every edit. */
export function watchArrows(shadow: ShadowRoot): () => void {
  addArrowCss(shadow);
  const run = () => centerArrows(shadow);
  run();
  // The math fonts may still be loading the first time; place them again once they're in.
  void document.fonts?.ready.then(run);
  // Our own changes are attributes, not childList changes, so this doesn't loop.
  const observer = new MutationObserver(run);
  observer.observe(shadow, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
