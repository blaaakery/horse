// Draws a scene as SVG markup. One drawing for the screen and for export: the
// screen passes theme variables as colors, the Word exporter the light
// theme's actual colors, so the picture stands on its own (no CSS needed).
import { tokens } from "../theme/tokens";
import { SERIES, readGraph, type GraphAttrs, type GraphView } from "./graphModel";
import { plainMath } from "./label";
import { formatNumber, isPiRange, piLabel, piTicks, svgPath, ticks, toPixels } from "./plot";
import type { Point } from "./sample";
import { buildScene, type Expression, type Scene, type Drawn } from "./scene";

export type ColorOf = (token: string) => string;

/** Dashes tell some series apart without relying on color (green and orange look alike to some). */
const DASHES: Record<string, string> = { l3: "8 3", l5: "10 3 2 3", l6: "3 3" };

export const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const n = (v: number) => (Math.round(v * 10) / 10).toString();

/** Text with a halo of the background behind it, so it reads over lines. */
function text(x: number, y: number, s: string, color: ColorOf, more = ""): string {
  return `<text x="${n(x)}" y="${n(y)}" fill="${color("pageText")}" stroke="${color("chartBg")}" stroke-width="3" stroke-linejoin="round" paint-order="stroke" ${more}>${escapeXml(s)}</text>`;
}

const line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"/>`;

/** The area above or below a shaded inequality's edge. */
function shading(s: Drawn, scene: Scene): string {
  const item = s.item;
  if (item.type !== "shade") return "";
  const { view, width, height } = scene;
  const far = 10 * (item.of === "fx" ? view.ymax - view.ymin : view.xmax - view.xmin);
  const edge = item.of === "fx" ? (item.above ? view.ymax + far : view.ymin - far) : item.above ? view.xmax + far : view.xmin - far;
  return s.lines
    .map((l) => {
      const first = l[0]!;
      const last = l[l.length - 1]!;
      const close: Point[] =
        item.of === "fx"
          ? [...l, [last[0], edge], [first[0], edge]]
          : [...l, [edge, last[1]], [edge, first[1]]];
      return `${svgPath([close], view, width, height)}Z`;
    })
    .join("");
}

/** Where to put the legend: the corner with the fewest curve points behind it. */
function legend(scene: Scene, color: ColorOf): string {
  const { width, height, view } = scene;
  if (scene.series.length < 2 || width < 260 || height < 120) return "";
  const rows = scene.series.slice(0, 6).map((s) => ({ s, label: plainMath(s.latex) }));
  const w = Math.min(width - 16, 34 + Math.max(...rows.map((r) => r.label.length)) * 6.6);
  const h = rows.length * 15 + 6;
  const pts = scene.series.flatMap((s) => [...s.lines.flat(), ...s.points]).map((p) => toPixels(p, view, width, height));
  const corners: Point[] = [
    [width - w - 6, 6],
    [width - w - 6, height - h - 18],
    [6, height - h - 18],
    [6, 26],
  ];
  const hidden = ([x, y]: Point) => pts.filter(([px, py]) => px >= x && px <= x + w && py >= y && py <= y + h).length;
  const [x, y] = corners.reduce((best, c) => (hidden(c) < hidden(best) ? c : best));
  return (
    `<g class="graph__legend"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${color("chartBg")}" fill-opacity="0.92" stroke="${color("grid")}"/>` +
    rows
      .map(({ s, label }, i) => {
        const cy = y + 11 + i * 15;
        const mark =
          s.item.type === "points"
            ? `<circle cx="${n(x + 15)}" cy="${n(cy)}" r="3.5" fill="${color(s.color)}"/>`
            : `<line x1="${n(x + 6)}" y1="${n(cy)}" x2="${n(x + 26)}" y2="${n(cy)}" stroke="${color(s.color)}" stroke-width="2" stroke-dasharray="${DASHES[s.color] ?? ""}"/>`;
        return `${mark}<text class="user-text" x="${n(x + 30)}" y="${n(cy + 3.5)}" fill="${color("pageText")}">${escapeXml(label)}</text>`;
      })
      .join("") +
    `</g>`
  );
}

/** The inside of the <svg>. `id` must be different for each graph on the page. */
export function sceneMarkup(scene: Scene, look: GraphView, color: ColorOf, id: string): string {
  const { width, height, view, polar } = scene;
  const at = (p: Point) => toPixels(p, view, width, height);
  const [ox, oy] = at([0, 0]);
  const pi = !polar && (look.pi ?? isPiRange(view.xmin, view.xmax));

  const wide = Math.max(...[view.xmin, view.xmax].map((v) => formatNumber(v, 4).length));
  const xCount = Math.max(2, Math.round(width / Math.max(62, wide * 7 + 22)));
  const xs = pi ? piTicks(view.xmin, view.xmax, xCount) : ticks(view.xmin, view.xmax, xCount);
  const ys = ticks(view.ymin, view.ymax, Math.max(4, Math.round(height / 45)));

  let out = `<rect class="graph__bg" width="${width}" height="${height}" fill="${color("chartBg")}"/>`;
  out += `<defs><clipPath id="${id}"><rect width="${width}" height="${height}"/></clipPath></defs>`;

  if (look.grid) {
    out += `<g class="graph__grid" stroke="${color("grid")}" stroke-width="1" fill="none" clip-path="url(#${id})">`;
    if (polar) {
      // Rings of equal r and a spoke every 30°.
      const far = Math.max(...[view.xmin, view.xmax].flatMap((x) => [view.ymin, view.ymax].map((y) => Math.hypot(x, y))));
      const perUnit = width / (view.xmax - view.xmin);
      const rings = ticks(0, Math.min(view.xmax - view.xmin, view.ymax - view.ymin) / 2, 3)[1] ?? 1;
      for (let r = rings, k = 0; r <= far && k < 40; r += rings, k++) out += `<circle cx="${n(ox)}" cy="${n(oy)}" r="${n(r * perUnit)}"/>`;
      for (let deg = 0; deg < 360; deg += 30) {
        const a = (deg * Math.PI) / 180;
        out += line(ox, oy, ox + Math.cos(a) * far * perUnit, oy - Math.sin(a) * far * perUnit);
      }
    } else {
      for (const x of xs) out += line(at([x, 0])[0], 0, at([x, 0])[0], height);
      for (const y of ys) out += line(0, at([0, y])[1], width, at([0, y])[1]);
    }
    out += `</g>`;
  }

  out += `<g class="graph__axes" stroke="${color("pageText")}" stroke-width="1" stroke-opacity="0.7">`;
  if (oy >= 0 && oy <= height) {
    out += line(0, oy, width, oy);
    for (const x of xs) out += line(at([x, 0])[0], oy - 3, at([x, 0])[0], oy + 3);
  }
  if (ox >= 0 && ox <= width) {
    out += line(ox, 0, ox, height);
    for (const y of ys) out += line(ox - 3, at([0, y])[1], ox + 3, at([0, y])[1]);
  }
  out += `</g>`;

  out += `<g clip-path="url(#${id})">`;
  for (const s of scene.series) {
    const d = shading(s, scene);
    if (d) out += `<path class="graph__shade" d="${d}" fill="${color(s.color)}" fill-opacity="0.18"/>`;
  }
  for (const s of scene.series) {
    if (s.item.type !== "points") {
      const dash = s.item.type === "shade" && s.item.strict ? "5 4" : scene.series.length > 1 ? (DASHES[s.color] ?? "") : "";
      out += `<path class="graph__curve" d="${svgPath(s.lines, view, width, height)}" fill="none" stroke="${color(s.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="${dash ? "butt" : "round"}" stroke-dasharray="${dash}"/>`;
    }
  }
  if (polar) out += `<circle class="graph__focus" cx="${n(ox)}" cy="${n(oy)}" r="3" fill="${color("pageText")}"/>`;
  for (const s of scene.series) {
    for (const p of s.points) {
      const [x, y] = at(p);
      out += `<circle class="graph__point" cx="${n(x)}" cy="${n(y)}" r="4.5" fill="${color(s.color)}" stroke="${color("chartBg")}" stroke-width="2"/>`;
    }
  }
  out += `</g>`;

  out += `<g class="graph__labels">`;
  const below = Math.min(Math.max(oy + 14, 12), height - 4);
  for (const x of xs) {
    const s = pi ? piLabel(x) : formatNumber(x, 6);
    const px = at([x, 0])[0];
    const half = s.length * 3.2;
    if ((x !== 0 || ox < 0 || ox > width) && px - half >= 1 && px + half <= width - 1) out += text(px, below, s, color, `text-anchor="middle"`);
  }
  // Left of the axis, or to its right when there's no room on the left.
  const widest = Math.max(1, ...ys.map((y) => formatNumber(y, 6).length)) * 6.4;
  const left = Math.min(ox - 6, width - 3);
  const inside = left - widest < 2;
  const yx = inside ? Math.max(ox + 6, 4) : left;
  for (const y of ys) {
    const py = at([0, y])[1];
    if ((y !== 0 || oy < 0 || oy > height) && py >= 8 && py <= height - 4) out += text(yx, py + 3.5, formatNumber(y, 6), color, `text-anchor="${inside ? "start" : "end"}"`);
  }
  if (polar && look.grid && width >= 260) {
    for (const [deg, x, y, anchor] of [
      [0, width - 4, oy - 5, "end"],
      [90, ox + 5, 12, "start"],
      [180, 4, oy - 5, "start"],
      [270, ox + 5, height - 6, "start"],
    ] as const) {
      out += text(x, y, `${deg}°`, color, `text-anchor="${anchor}" fill-opacity="0.7"`);
    }
  }
  const xlabel = look.xlabel ?? scene.axis;
  if (xlabel) out += text(width - 5, Math.min(Math.max(oy - 7, 24), height - 18), xlabel, color, `class="user-text" text-anchor="end" font-style="italic" font-size="12"`);
  if (look.ylabel) out += text(Math.min(Math.max(ox + 7, 6), width - 6), 12, look.ylabel, color, `class="user-text" text-anchor="${ox > width / 2 + 40 ? "end" : "start"}" font-style="italic" font-size="12"`);
  out += `</g>`;

  return out + legend(scene, color);
}

// Several exported pictures may end up in one document; their clip paths must not collide.
let exported = 0;

/** A complete, standalone SVG in the light theme's colors (for Word and other exports). */
export function graphToSvg(
  attrs: GraphAttrs | Record<string, unknown>,
  latexList: readonly (string | { id?: string; latex: string; color?: Expression["color"] })[],
): string {
  const graph = readGraph(attrs as Record<string, unknown>);
  const list: Expression[] = latexList.map((e, i) => {
    const own = graph.expressions[i];
    const given = typeof e === "string" ? { latex: e } : e;
    return { id: given.id ?? own?.id ?? `e${i}`, latex: given.latex, color: given.color ?? own?.color ?? SERIES[i % SERIES.length]! };
  });
  const scene = buildScene(graph, list);
  const light = tokens.themes.light;
  const color: ColorOf = (t) => light[t] ?? "#000000";
  const font = (tokens.fonts.ui ?? "sans-serif").replace(/"/g, "'");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}" font-family="${font}" font-size="10">${sceneMarkup(scene, graph.view, color, `horse-graph-clip-${++exported}`)}</svg>`;
}
