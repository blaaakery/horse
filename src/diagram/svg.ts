// A diagram as a standalone SVG string, for exports that draw it (Word).
// Light theme colors, because it's going onto paper, and labels as plain SVG
// text: a canvas can't draw HTML inside SVG.
import tokens from "../../design/tokens.json";
import { arrowHead, center, labelSpot, lineEnds, outline, type Point } from "./geometry";
import { labelRuns } from "./labels";
import { PX_PER_INCH, isShape, readDiagram, type Diagram, type Item } from "./model";
import { contentBox } from "./ops";
import { paint } from "./paint";

export function diagramSize(d: Diagram, width = d.width): { width: number; height: number } {
  const box = contentBox(d);
  // Never cut off what was drawn on a wider page.
  return { width: Math.ceil(Math.max(width, box ? box.x + box.w + 4 : 0)), height: Math.round(d.height * PX_PER_INCH) };
}

const n = (v: number) => String(Math.round(v * 100) / 100);
const points = (list: Point[]) => list.map((p) => `${n(p.x)},${n(p.y)}`).join(" ");
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function linePath(e: { a: Point; b: Point; c: Point }, curved: boolean): string {
  return curved
    ? `M${n(e.a.x)} ${n(e.a.y)}Q${n(e.c.x)} ${n(e.c.y)} ${n(e.b.x)} ${n(e.b.y)}`
    : `M${n(e.a.x)} ${n(e.a.y)}L${n(e.b.x)} ${n(e.b.y)}`;
}

function textSvg(d: Diagram, item: Item, color: string): string {
  if (!item.label) return "";
  const at = labelSpot(d, item);
  const runs = labelRuns(item.label);
  let offset = 0;
  const spans = runs
    .map((r) => {
      const want = r.shift === "sub" ? 3 : r.shift === "sup" ? -6 : 0;
      const dy = want - offset;
      offset = want;
      const size = r.shift ? ' font-size="10"' : "";
      return `<tspan${dy ? ` dy="${dy}"` : ""}${size}>${escape(r.text)}</tspan>`;
    })
    .join("");
  const anchor = at.ax > 0 ? "start" : at.ax < 0 ? "end" : "middle";
  // The baseline, so the text sits above, below or across the spot.
  const y = at.y + (at.ay < 0 ? -3 : at.ay > 0 ? 12 : 5);
  return `<text x="${n(at.x)}" y="${n(y)}" text-anchor="${anchor}" fill="${color}" xml:space="preserve">${spans}</text>`;
}

export function diagramToSvg(attrs: unknown): string {
  const d = readDiagram(attrs);
  const colors = tokens.themes.light;
  const size = diagramSize(d);
  const body = d.items.map((item) => {
    const p = paint(item, (token) => colors[token]);
    const stroke = `stroke="${p.stroke}" stroke-width="${p.width}"${item.dashed ? ' stroke-dasharray="6 4"' : ""}`;
    const fill = `fill="${p.fill}"${p.fillOpacity < 1 ? ` fill-opacity="${p.fillOpacity}"` : ""}`;
    if (isShape(item)) {
      const c = center(item);
      const shape =
        item.type === "ellipse" || item.type === "dot"
          ? `<ellipse cx="${n(c.x)}" cy="${n(c.y)}" rx="${n(item.w / 2)}" ry="${n(item.h / 2)}" ${fill} ${stroke}/>`
          : item.type === "text" && !item.fill
            ? ""
            : item.type === "polygon" || item.angle
              ? `<polygon points="${points(outline(item)!)}" stroke-linejoin="round" ${fill} ${stroke}/>`
              : `<rect x="${n(item.x)}" y="${n(item.y)}" width="${n(item.w)}" height="${n(item.h)}" ${fill} ${stroke}/>`;
      return shape + textSvg(d, item, p.text);
    }
    const e = lineEnds(d, item);
    const head = item.type === "line" ? "" : `<polygon points="${points(arrowHead(e))}" fill="${p.stroke}"/>`;
    return `<path d="${linePath(e, item.type === "curve")}" fill="none" ${stroke} stroke-linecap="round"/>${head}${textSvg(d, item, p.text)}`;
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${size.width} ${size.height}" ` +
    `font-family="'STIX Two Text', 'Times New Roman', serif" font-size="14">${body.join("")}</svg>`
  );
}
