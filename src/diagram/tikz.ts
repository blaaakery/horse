// A diagram as TikZ, for the LaTeX export: the same shapes and lines, with
// labels typeset by LaTeX itself. One unit is one CSS pixel (0.75 pt), and y
// points down as it does here.
import tokens from "../../design/tokens.json";
import { center, labelSpot, lineEnds, outline, type Point } from "./geometry";
import { parseLabel } from "./labels";
import { isShape, readDiagram, type Item } from "./model";
import { paint } from "./paint";

const n = (v: number) => String(Math.round(v * 10) / 10);
const at = (p: Point) => `(${n(p.x)},${n(p.y)})`;

export interface LabelWriters {
  text: (s: string) => string;
  math: (latex: string) => string;
}

const labelWords = (label: string, write: LabelWriters): string =>
  parseLabel(label)
    .map((p) => (p.math ? write.math(p.value) : write.text(p.value)))
    .join("");

export function diagramToTikz(attrs: unknown, write: LabelWriters): string {
  const d = readDiagram(attrs);
  const colors: Record<string, string> = tokens.themes.light;
  /** Each color used, named once at the top. */
  const named = new Map<string, string>();
  const color = (hex: string): string => {
    const key = hex.replace("#", "").toUpperCase();
    const name = named.get(key) ?? `horse${String.fromCharCode(65 + named.size)}`;
    named.set(key, name);
    return name;
  };

  const label = (item: Item, ink: string): string => {
    if (!item.label) return "";
    const spot = labelSpot(d, item);
    const upDown = spot.ay < 0 ? "south" : spot.ay > 0 ? "north" : "";
    const leftRight = spot.ax > 0 ? "west" : spot.ax < 0 ? "east" : "";
    const anchor = `${upDown} ${leftRight}`.trim() || "center";
    return `\n  \\node[anchor=${anchor}, inner sep=1pt, text=${color(ink)}] at ${at(spot)} {${labelWords(item.label, write)}};`;
  };

  const draw = (item: Item): string => {
    const p = paint(item, (token) => colors[token] ?? "#000000");
    const opts = [`draw=${p.stroke === "none" ? "none" : color(p.stroke)}`, `line width=${n(p.width * 0.75)}pt`];
    if (item.dashed) opts.push("dashed");
    if (isShape(item)) {
      if (p.fill.startsWith("#")) {
        opts.push(`fill=${color(p.fill)}`);
        if (p.fillOpacity < 1) opts.push(`fill opacity=${p.fillOpacity}`);
      }
      const bare = item.type === "text" && !item.fill;
      const round = item.type === "ellipse" || item.type === "dot";
      const shape = round
        ? `${at(center(item))} ellipse [x radius=${n(item.w / 2)}, y radius=${n(item.h / 2)}]`
        : item.type === "polygon" || item.angle
          ? `${outline(item)!.map(at).join(" -- ")} -- cycle`
          : `${at(item)} rectangle ${at({ x: item.x + item.w, y: item.y + item.h })}`;
      return (bare ? "" : `  \\path[${opts.join(", ")}] ${shape};`) + label(item, p.text);
    }
    const e = lineEnds(d, item);
    if (item.type !== "line") opts.push("-{Latex}");
    // TikZ curves have two control points; ours have one.
    const via = (from: Point) => at({ x: from.x + (2 / 3) * (e.c.x - from.x), y: from.y + (2 / 3) * (e.c.y - from.y) });
    const path = item.type === "curve" ? `.. controls ${via(e.a)} and ${via(e.b)} ..` : "--";
    return `  \\path[${opts.join(", ")}] ${at(e.a)} ${path} ${at(e.b)};${label(item, p.text)}`;
  };

  const body = d.items.map(draw).filter((s) => s.trim());
  if (!body.length) return "% an empty diagram";
  return [
    "\\begin{center}",
    ...[...named].map(([hex, name]) => `\\definecolor{${name}}{HTML}{${hex}}`),
    "\\begin{tikzpicture}[x=0.75pt, y=-0.75pt]",
    ...body,
    "\\end{tikzpicture}",
    "\\end{center}",
  ].join("\n");
}

/** What the labels say, for exports that can't draw it. */
export function diagramLabels(attrs: unknown, write: LabelWriters): string[] {
  return readDiagram(attrs)
    .items.filter((i) => i.label)
    .map((i) => labelWords(i.label, write));
}
