// Which theme tokens each item is painted with, shared by the screen view
// (CSS variables) and the SVG export (the light theme's values).
import { isShape, type Item } from "./model";

type Token = "shapeFill" | "shapeLine" | "shapeText" | "l1" | "l2" | "l3" | "ink" | "pageText";

export interface Paint {
  stroke: string;
  fill: string;
  fillOpacity: number;
  text: string;
  width: number;
}

export function paint(item: Item, color: (t: Token) => string): Paint {
  const blue = item.color === "blue";
  const base = item.color === "blue" ? color("shapeLine") : color(item.color);
  const text = color("pageText");
  if (!isShape(item)) return { stroke: base, fill: "none", fillOpacity: 1, text, width: 1.75 };
  if (item.type === "dot") {
    return { stroke: base, fill: item.fill ? base : "none", fillOpacity: 1, text, width: 1.5 };
  }
  if (item.type === "text") {
    return {
      stroke: "none",
      fill: item.fill ? (blue ? color("shapeFill") : base) : "none",
      fillOpacity: blue ? 1 : 0.25,
      text: blue ? (item.fill ? color("shapeText") : text) : base,
      width: 1.25,
    };
  }
  return {
    stroke: base,
    fill: item.fill ? (blue ? color("shapeFill") : base) : "none",
    fillOpacity: blue ? 1 : 0.25,
    text: blue && item.fill ? color("shapeText") : text,
    width: 1.25,
  };
}
