// Pictures for the Word export, made from what's on screen: a graph or diagram
// is copied out of the page, redrawn in the light theme's colors (it's going
// onto white paper), and painted to a PNG. Browser only; docxExport.ts takes it
// as a function so the rest can be tested without one.
import { readDiagram } from "../diagram/model";
import { diagramSize, diagramToSvg } from "../diagram/svg";
import { cssVarName, tokens } from "../theme/tokens";
import type { Picture, PictureRequest } from "./docxExport";

/** How many picture pixels per page pixel: sharp when printed. */
const SCALE = 3;

/** The style properties an SVG needs to look the same once it's on its own. */
const PAINT = [
  "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-linecap",
  "stroke-linejoin", "opacity", "font-family", "font-size", "font-weight", "font-style", "text-anchor",
  "dominant-baseline", "visibility", "display", "color", "marker-start", "marker-end",
];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The picture couldn't be drawn."));
    image.src = url;
  });
}

async function paint(url: string, width: number, height: number): Promise<Picture> {
  const image = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture couldn't be saved.");
  return { png: new Uint8Array(await blob.arrayBuffer()), width, height };
}

const svgUrl = (source: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;

/** A diagram, drawn from its data: on the page its labels sit over the picture, not in it. */
function paintDiagram(attrs: unknown): Promise<Picture> {
  const { width, height } = diagramSize(readDiagram(attrs));
  return paint(svgUrl(diagramToSvg(attrs)), width, height);
}

/** The graph inside a block on the page, painted in the light theme. */
async function paintGraph(index: number): Promise<Picture | null> {
  const block = document.querySelectorAll(`.note [data-type="graph"]`)[index];
  if (!block) return null;
  // An off-screen copy with the light theme's colors, so the styles resolve to them.
  const holder = document.createElement("div");
  holder.className = "note";
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = "position:fixed;left:-20000px;top:0;width:816px;min-height:0";
  for (const [name, color] of Object.entries(tokens.themes.light)) holder.style.setProperty(cssVarName(name), color);
  const copy = block.cloneNode(true) as Element;
  // No selection outlines or handles in the file.
  copy.classList.remove("is-selected", "ProseMirror-selectednode");
  holder.append(copy);
  document.body.append(holder);
  try {
    const svg = copy.querySelector("svg");
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    const width = Number(svg.getAttribute("width")) || box.width;
    const height = Number(svg.getAttribute("height")) || box.height;
    if (!(width > 0 && height > 0)) return null;
    const drawing = svg.cloneNode(true) as SVGSVGElement;
    const originals = [svg, ...svg.querySelectorAll("*")];
    [drawing, ...drawing.querySelectorAll("*")].forEach((element, i) => {
      const style = getComputedStyle(originals[i]);
      element.setAttribute("style", PAINT.map((p) => `${p}:${style.getPropertyValue(p)}`).join(";"));
    });
    drawing.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    drawing.setAttribute("width", String(width));
    drawing.setAttribute("height", String(height));
    if (!drawing.hasAttribute("viewBox")) drawing.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const source = new XMLSerializer().serializeToString(drawing);
    return await paint(svgUrl(source), width, height);
  } finally {
    holder.remove();
  }
}

export async function screenPicture(request: PictureRequest): Promise<Picture | null> {
  if (request.kind !== "image") return request.kind === "diagram" ? paintDiagram(request.node.attrs) : paintGraph(request.index);
  // SVG and WebP pictures: Word can't be relied on to show them, so redraw as PNG.
  const image = await loadImage(request.src);
  const width = image.naturalWidth || 600;
  const height = image.naturalHeight || 400;
  return paint(request.src, width, height);
}
