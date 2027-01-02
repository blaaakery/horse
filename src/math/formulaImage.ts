// A formula as a PNG (Math ▸ Copy as Image, and Word export).
//
// WebKit won't let us read back a canvas that had HTML drawn into it through
// SVG's <foreignObject>, so we do the drawing ourselves: MathLive typesets the
// formula off screen, and we copy what the browser laid out onto a canvas:
// every letter with fillText at its measured spot, every fraction bar and
// border as a rectangle, and MathLive's little SVG pieces (roots, braces,
// long arrows) as paths.
import { convertLatexToMarkup } from "mathlive";
import "mathlive/fonts.css";
import "mathlive/static.css";
import { mathSettings } from "./mathSettings";
import { addArrowCss, centerArrows } from "./vectorArrow";

export interface FormulaImageOptions {
  /** Pixels per CSS pixel; 3 is sharp when pasted into a document or slide. */
  scale?: number;
  /** Font size in CSS px. */
  fontSize?: number;
  /** CSS color of the ink. Default black (it's going onto paper, not our dark page). */
  color?: string;
  /** Background; default transparent. */
  background?: string;
}

export interface FormulaImage {
  png: Blob;
  /** Size in CSS px (the PNG is `scale` times bigger). */
  width: number;
  height: number;
  /** How far the formula's baseline is above the bottom edge, CSS px. */
  descent: number;
  /** Where the image's top-left corner is, from the typeset formula's (for tests). */
  left: number;
  top: number;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** One thing to paint, in CSS px on the page. `ink` is the area it covers. */
interface Mark {
  ink: Rect;
  clips: Rect[];
  paint: (ctx: CanvasRenderingContext2D) => void;
}

/** Empty slots are left out of the picture. */
export function withoutEmptySlots(latex: string): string {
  return latex.replace(/\\placeholder(\[[^\]]*\])?\{[^{}]*\}/g, "{}");
}

/**
 * The formula typeset the way the picture will be, in a box of its own. The
 * caller adds it to the page and removes it.
 */
export function typesetFormula(latex: string, fontSize: number, color: string): HTMLElement {
  const box = document.createElement("div");
  box.className = "horse-raster";
  Object.assign(box.style, {
    position: "fixed",
    left: "0",
    top: "0",
    width: "max-content",
    padding: "0",
    margin: "0",
    whiteSpace: "nowrap",
    textAlign: "left",
    // horse's own text is shown lowercase (D-024); a formula must keep its capitals.
    textTransform: "none",
    letterSpacing: "normal",
    lineHeight: "normal",
    fontStyle: "normal",
    fontWeight: "normal",
    fontSize: `${fontSize}px`,
    color,
  });
  const upright = !mathSettings().italicVariables;
  box.innerHTML = convertLatexToMarkup(withoutEmptySlots(latex), upright ? { letterShapeStyle: "upright" } : undefined);
  return box;
}

/**
 * CSS ::before and ::after boxes (fraction bars, the line over a root, the
 * vector arrow) can't be measured. Swap each for a real element styled the same.
 */
function realisePseudoElements(root: HTMLElement): void {
  const PROPS = [
    "display", "position", "left", "top", "right", "bottom", "width", "height", "min-width", "min-height",
    "margin-top", "margin-right", "margin-bottom", "margin-left",
    "padding-top", "padding-right", "padding-bottom", "padding-left",
    "border-top-width", "border-top-style", "border-top-color",
    "border-bottom-width", "border-bottom-style", "border-bottom-color",
    "border-left-width", "border-left-style", "border-left-color",
    "border-right-width", "border-right-style", "border-right-color",
    "box-sizing", "background-color", "color", "-webkit-text-fill-color", "transform", "transform-origin",
    "font-family", "font-size", "font-style", "font-weight", "line-height", "vertical-align", "z-index",
  ];
  const found: { host: Element; before: boolean; span: HTMLSpanElement }[] = [];
  for (const host of root.querySelectorAll("*")) {
    if (host.closest("svg")) continue;
    for (const which of ["before", "after"] as const) {
      const style = getComputedStyle(host, `::${which}`);
      const content = style.content;
      if (!content || content === "none" || content === "normal" || style.display === "none") continue;
      const span = document.createElement("span");
      for (const p of PROPS) {
        const value = style.getPropertyValue(p);
        if (value && value !== "auto") span.style.setProperty(p, value);
      }
      span.textContent = /^"(.*)"$/.exec(content)?.[1] ?? "";
      found.push({ host, before: which === "before", span });
    }
  }
  for (const { host, before, span } of found) {
    host.setAttribute(before ? "data-no-before" : "data-no-after", "");
    if (before) host.prepend(span);
    else host.append(span);
  }
}

function addRasterCss(): void {
  if (document.head.querySelector("style[data-horse-raster]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-horse-raster", "");
  style.textContent =
    ".horse-raster [data-no-before]::before,.horse-raster [data-no-after]::after{content:none !important}";
  document.head.append(style);
}

const fontOf = (s: CSSStyleDeclaration): string => `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
const visible = (color: string): boolean => color !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(color);

/** Make sure the math fonts this formula uses are in before anything is measured. */
async function loadFonts(root: HTMLElement): Promise<void> {
  const wanted = new Map<string, string>();
  for (const el of root.querySelectorAll("*")) {
    const text = el.textContent;
    if (!text) continue;
    const font = fontOf(getComputedStyle(el));
    wanted.set(font, (wanted.get(font) ?? "") + text);
  }
  await Promise.all([...wanted].map(([font, text]) => document.fonts.load(font, text).catch(() => [])));
  await document.fonts.ready;
}

const rectOf = (r: DOMRect): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

function textMarks(node: Text, style: CSSStyleDeclaration, clips: Rect[], measure: CanvasRenderingContext2D, out: Mark[]): void {
  // Characters with any accents that combine with them.
  const pieces = node.data.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
  const color = style.getPropertyValue("-webkit-text-fill-color") || style.color;
  if (!visible(color) || !node.data.replace(/[\s\u200b\u2061-\u2064]/g, "")) return;
  // A zero-size box sits exactly on the line's baseline.
  const probe = document.createElement("span");
  probe.style.cssText = "display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline";
  node.parentNode!.insertBefore(probe, node);
  const baseline = probe.getBoundingClientRect().top;
  probe.remove();

  const font = fontOf(style);
  const range = document.createRange();
  let at = 0;
  for (const piece of pieces) {
    range.setStart(node, at);
    at += piece.length;
    range.setEnd(node, at);
    if (!piece.replace(/[\s\u200b\u2061-\u2064]/g, "")) continue;
    const rect = range.getBoundingClientRect();
    measure.font = font;
    const m = measure.measureText(piece);
    // Stretched or squeezed by CSS (the vector arrow is): the measured box says by how much.
    const stretch = m.width > 0 && rect.width > 0 ? rect.width / m.width : 1;
    const sx = Math.abs(stretch - 1) < 0.02 ? 1 : stretch;
    const x = rect.left;
    out.push({
      ink: {
        left: x - m.actualBoundingBoxLeft * sx,
        right: x + m.actualBoundingBoxRight * sx,
        top: baseline - m.actualBoundingBoxAscent,
        bottom: baseline + m.actualBoundingBoxDescent,
      },
      clips,
      paint(ctx) {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.translate(x, baseline);
        ctx.scale(sx, 1);
        ctx.fillText(piece, 0, 0);
      },
    });
  }
}

function fillMark(r: Rect, color: string, clips: Rect[]): Mark {
  return {
    ink: r,
    clips,
    paint(ctx) {
      ctx.fillStyle = color;
      ctx.fillRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    },
  };
}

/** Backgrounds and borders: fraction bars, lines over and under, boxes. */
function boxMarks(el: Element, style: CSSStyleDeclaration, clips: Rect[], out: Mark[]): void {
  const r = rectOf(el.getBoundingClientRect());
  if (visible(style.backgroundColor) && r.right > r.left && r.bottom > r.top) out.push(fillMark(r, style.backgroundColor, clips));
  for (const side of ["top", "bottom", "left", "right"] as const) {
    const width = Number.parseFloat(style.getPropertyValue(`border-${side}-width`));
    const color = style.getPropertyValue(`border-${side}-color`);
    if (!width || style.getPropertyValue(`border-${side}-style`) === "none" || !visible(color)) continue;
    const edge = { ...r };
    if (side === "top") edge.bottom = r.top + width;
    if (side === "bottom") edge.top = r.bottom - width;
    if (side === "left") edge.right = r.left + width;
    if (side === "right") edge.left = r.right - width;
    if (edge.right > edge.left && edge.bottom > edge.top) out.push(fillMark(edge, color, clips));
  }
}

/** The path of a shape inside one of MathLive's SVG pieces. */
function shapePath(el: Element): Path2D | null {
  const n = (name: string) => Number.parseFloat(el.getAttribute(name) ?? "0") || 0;
  if (el.tagName === "path") return new Path2D(el.getAttribute("d") ?? "");
  const path = new Path2D();
  if (el.tagName === "line") {
    path.moveTo(n("x1"), n("y1"));
    path.lineTo(n("x2"), n("y2"));
  } else if (el.tagName === "rect") {
    path.rect(n("x"), n("y"), n("width"), n("height"));
  } else return null;
  return path;
}

function svgMarks(svg: SVGSVGElement, clips: Rect[], out: Mark[]): void {
  const view = rectOf(svg.getBoundingClientRect());
  const inside = getComputedStyle(svg).overflow === "visible" ? clips : [...clips, view];
  for (const shape of svg.querySelectorAll<SVGGraphicsElement>("path, line, rect")) {
    const path = shapePath(shape);
    const m = shape.getScreenCTM();
    if (!path || !m) continue;
    const style = getComputedStyle(shape);
    const fill = shape.tagName === "line" ? "none" : style.fill;
    const stroke = style.stroke;
    const lineWidth = Number.parseFloat(style.strokeWidth) || 1;
    out.push({
      // MathLive draws far wider than the box and lets the box cut it off.
      ink: view,
      clips: inside,
      paint(ctx) {
        ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        if (fill !== "none" && visible(fill)) {
          ctx.fillStyle = fill;
          ctx.fill(path);
        }
        if (stroke !== "none" && visible(stroke)) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lineWidth;
          ctx.stroke(path);
        }
      },
    });
  }
}

/** Everything to paint under `el`, in the order the page paints it. */
function collect(el: Element, clips: Rect[], measure: CanvasRenderingContext2D, out: Mark[]): void {
  if (el instanceof SVGSVGElement) return svgMarks(el, clips, out);
  const style = getComputedStyle(el);
  if (style.display === "none" || style.opacity === "0") return;
  const shown = style.visibility !== "hidden";
  if (shown) boxMarks(el, style, clips, out);
  const cut = style.overflow !== "visible" && style.display !== "inline";
  const inner = cut ? [...clips, rectOf(el.getBoundingClientRect())] : clips;
  for (const child of Array.from(el.childNodes)) {
    if (child instanceof Element) collect(child, inner, measure, out);
    else if (child instanceof Text && shown) textMarks(child, style, inner, measure, out);
  }
}

/** The area actually painted: each mark's ink, cut by its clips. */
function inkBounds(marks: readonly Mark[]): Rect | null {
  let all: Rect | null = null;
  for (const { ink, clips } of marks) {
    const r = { ...ink };
    for (const c of clips) {
      // A clip with no width is a spacer; it never cuts real ink.
      if (c.right <= c.left) continue;
      r.left = Math.max(r.left, c.left);
      r.right = Math.min(r.right, c.right);
      r.top = Math.max(r.top, c.top);
      r.bottom = Math.min(r.bottom, c.bottom);
    }
    if (r.right <= r.left || r.bottom <= r.top) continue;
    all = all
      ? { left: Math.min(all.left, r.left), top: Math.min(all.top, r.top), right: Math.max(all.right, r.right), bottom: Math.max(all.bottom, r.bottom) }
      : r;
  }
  return all;
}

/** Air around the ink, CSS px, so antialiased edges aren't cut. */
const PAD = 1;

export async function formulaToPng(latex: string, options: FormulaImageOptions = {}): Promise<FormulaImage> {
  const { scale = 3, fontSize = 16, color = "#000000", background } = options;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This computer wouldn't make a picture. Try again.");

  addRasterCss();
  addArrowCss(document);
  const box = typesetFormula(latex, fontSize, color);
  // Far off to the side: laid out, never seen.
  box.style.left = "-20000px";
  document.body.append(box);
  try {
    await loadFonts(box);
    centerArrows(box);
    // The formula's own baseline, from a zero-size box beside it.
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    box.append(probe);
    const baseline = probe.getBoundingClientRect().top;
    probe.remove();
    const origin = box.getBoundingClientRect();
    realisePseudoElements(box);

    const marks: Mark[] = [];
    collect(box, [], ctx, marks);
    const ink = inkBounds(marks);
    if (!ink) throw new Error("This formula is empty. Type something in it first.");

    const left = ink.left - PAD;
    const top = ink.top - PAD;
    canvas.width = Math.ceil((ink.right + PAD - left) * scale);
    canvas.height = Math.ceil((Math.max(ink.bottom, baseline) + PAD - top) * scale);
    const width = canvas.width / scale;
    const height = canvas.height / scale;

    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    for (const mark of marks) {
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
      for (const c of mark.clips) {
        if (c.right <= c.left) continue;
        ctx.beginPath();
        ctx.rect(c.left, c.top, c.right - c.left, c.bottom - c.top);
        ctx.clip();
      }
      mark.paint(ctx);
      ctx.restore();
    }

    const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!png) throw new Error("This computer wouldn't make a picture. Try again.");
    return { png, width, height, descent: top + height - baseline, left: left - origin.left, top: top - origin.top };
  } finally {
    box.remove();
  }
}
