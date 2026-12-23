// File ▸ Export as Word…: a note as a .docx, written by hand (WordprocessingML
// zipped with fflate). Formulas become real Word equations (omml.ts), headings
// real heading styles, comments real Word comments, so the file can be worked
// on in Word, not just read. Graphs and diagrams go in as pictures, made by a
// function passed in (docxPictures.ts in the app), so this runs in tests too.
import type { JSONContent } from "@tiptap/core";
import { strToU8, zipSync, type Zippable } from "fflate";
import { PAPER, loadPrefs, type Prefs } from "../app/prefs";
import { INDENT_STEP_IN, MAX_INDENT } from "../editor/indent";
import { dataUrlBytes, readImage, type ImageData } from "./docxImages";
import {
  BODY_LINE, LIST_STEP, commentsXml, contentTypes, coreProperties, fonts, numberingXml, part, relationships,
  settingsXml, stylesXml, type ListInstance, type Relationship,
} from "./docxParts";
import { equations, graphFormulas, num, str, walk, type Equations } from "./exportDoc";
import { toOmml } from "./omml";
import { plainMath } from "./plainMath";
import { xml } from "./xml";

/** A picture to draw: a graph or diagram block (the nth of its kind), or an image Word can't read. */
export type PictureRequest =
  | { kind: "graph" | "diagram"; index: number; node: JSONContent }
  | { kind: "image"; src: string };

/** A drawn picture. Width and height are the size on the page in CSS px (the PNG may be sharper). */
export interface Picture {
  png: Uint8Array;
  width: number;
  height: number;
}

export type PictureMaker = (request: PictureRequest) => Promise<Picture | null>;

export interface DocxOptions {
  prefs?: Pick<Prefs, "paper" | "marginInches">;
  picture?: PictureMaker;
  now?: Date;
}

type Attrs = Record<string, unknown>;
type Mark = NonNullable<JSONContent["marks"]>[number];

/** Where a block is: how far it's pushed in, and how wide it may be (twips). */
interface Context {
  left: number;
  width: number;
  quote: boolean;
  bold: boolean;
  level: number;
}

interface Paragraph {
  style?: string;
  numbering?: { id: number; level: number };
  border?: string;
  tabs?: string;
  spacing?: string;
  indent?: string;
  align?: string;
}

const TWIPS_PER_IN = 1440;
const EMU_PER_PX = 9525;
const ALIGN: Record<string, string> = { center: "center", right: "right", justify: "both", left: "left" };

function paragraph(p: Paragraph, content: string): string {
  const pPr =
    (p.style ? `<w:pStyle w:val="${p.style}"/>` : "") +
    (p.numbering ? `<w:numPr><w:ilvl w:val="${p.numbering.level}"/><w:numId w:val="${p.numbering.id}"/></w:numPr>` : "") +
    (p.border ? `<w:pBdr>${p.border}</w:pBdr>` : "") +
    (p.tabs ? `<w:tabs>${p.tabs}</w:tabs>` : "") +
    (p.spacing ? `<w:spacing ${p.spacing}/>` : "") +
    (p.indent ? `<w:ind ${p.indent}/>` : "") +
    (p.align ? `<w:jc w:val="${p.align}"/>` : "");
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${content}</w:p>`;
}

/** Text as a run; tabs and newlines become Word's own. */
function textRun(text: string, rPr = ""): string {
  const inner = text
    .split(/(\t|\n)/)
    .map((s) => (s === "\t" ? "<w:tab/>" : s === "\n" ? "<w:br/>" : s ? `<w:t xml:space="preserve">${xml(s)}</w:t>` : ""))
    .join("");
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}${inner}</w:r>`;
}

/** "#abc", "#aabbcc" or "rgb(…)" as Word's "AABBCC"; null for anything else. */
export function hexColor(css: unknown): string | null {
  const s = str(css).trim();
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(s);
  if (short) return short.slice(1).map((c) => c + c).join("").toUpperCase();
  if (/^#[\da-f]{6}$/i.test(s)) return s.slice(1).toUpperCase();
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(s);
  if (!rgb) return null;
  return rgb.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** A CSS font size ("14pt", "16px") in Word's half-points. */
export function halfPoints(css: unknown): number | null {
  const m = /^([\d.]+)\s*(pt|px)?$/.exec(str(css).trim());
  if (!m) return null;
  const size = Math.round(Number(m[1]) * (m[2] === "px" ? 1.5 : 2));
  return size >= 2 && size <= 3276 ? size : null;
}

function runProps(marks: readonly Mark[], bold: boolean): string {
  const by = new Map(marks.map((m) => [m.type, (m.attrs ?? {}) as Attrs]));
  const style = by.get("textStyle") ?? {};
  const font = str(style.fontFamily).split(",")[0].trim().replace(/^['"]|['"]$/g, "");
  const color = hexColor(style.color);
  const size = halfPoints(style.fontSize);
  const fill = by.has("highlight") ? (hexColor(by.get("highlight")?.color) ?? "FFFF00") : null;
  return (
    (by.has("link") ? '<w:rStyle w:val="Hyperlink"/>' : "") +
    (font ? fonts(font) : "") +
    (bold || by.has("bold") ? "<w:b/><w:bCs/>" : "") +
    (by.has("italic") ? "<w:i/><w:iCs/>" : "") +
    (by.has("strike") ? "<w:strike/>" : "") +
    (color ? `<w:color w:val="${color}"/>` : "") +
    (size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : "") +
    (by.has("underline") ? '<w:u w:val="single"/>' : "") +
    (fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : "") +
    (by.has("superscript") ? '<w:vertAlign w:val="superscript"/>' : by.has("subscript") ? '<w:vertAlign w:val="subscript"/>' : "")
  );
}

const markAttr = (n: JSONContent, type: string, attr: string): string => str(n.marks?.find((m) => m.type === type)?.attrs?.[attr]);

/**
 * Where each Word comment starts and ends. Neighbouring text with the same
 * comment is one comment, even across a formula or a line break.
 */
function commentRanges(doc: JSONContent) {
  const texts: string[] = [];
  const starts = new Map<JSONContent, number>();
  const ends = new Map<JSONContent, number>();
  let open: { text: string; id: number; last: JSONContent } | null = null;
  const close = () => {
    if (open) ends.set(open.last, open.id);
    open = null;
  };
  walk(doc, (n) => {
    const text = markAttr(n, "comment", "text");
    if (n.type === "text" || text) {
      if (open && open.text === text) open.last = n;
      else {
        close();
        if (text) {
          starts.set(n, texts.length);
          open = { text, id: texts.push(text) - 1, last: n };
        }
      }
    } else if (!["paragraph", "heading", "inlineMath", "equationRef", "hardBreak"].includes(n.type ?? "")) close();
  });
  close();
  return { texts, starts, ends };
}

class Writer {
  readonly rels: Relationship[] = [];
  readonly media: Record<string, Uint8Array> = {};
  readonly lists: ListInstance[] = [];
  private drawings = 0;

  constructor(
    private readonly doc: JSONContent,
    private readonly numbers: Equations,
    readonly comments: ReturnType<typeof commentRanges>,
    private readonly pictures: ReadonlyMap<JSONContent, ImageData & { pageWidth: number; pageHeight: number }>,
    private readonly textHeight: number,
  ) {}

  private relate(type: string, target: string, external = false): string {
    const id = `rId${this.rels.length + 1}`;
    this.rels.push({ id, type, target, external });
    return id;
  }

  // ---------- Text ----------

  private inlineNode(n: JSONContent, ctx: Context): string {
    switch (n.type) {
      case "text":
        return textRun(n.text ?? "", runProps(n.marks ?? [], ctx.bold));
      case "hardBreak":
        return "<w:r><w:br/></w:r>";
      case "inlineMath":
        return toOmml(str(n.attrs?.latex));
      case "equationRef":
        return textRun(`(${this.numbers.byId(n.attrs?.target) ?? "?"})`, runProps(n.marks ?? [], ctx.bold));
      default:
        return (n.content ?? []).map((c) => this.inlineNode(c, ctx)).join("");
    }
  }

  private inline(nodes: readonly JSONContent[], ctx: Context): string {
    let out = "";
    let link: { href: string; inner: string } | null = null;
    const closeLink = () => {
      if (link) out += `<w:hyperlink r:id="${this.relate("hyperlink", link.href, true)}">${link.inner}</w:hyperlink>`;
      link = null;
    };
    for (const n of nodes) {
      const start = this.comments.starts.get(n);
      const end = this.comments.ends.get(n);
      let xmlText = this.inlineNode(n, ctx);
      if (start !== undefined) xmlText = `<w:commentRangeStart w:id="${start}"/>${xmlText}`;
      if (end !== undefined) xmlText += `<w:commentRangeEnd w:id="${end}"/><w:r><w:commentReference w:id="${end}"/></w:r>`;
      // Spaces can't be in a link target; a link to nowhere stays plain text.
      const href = markAttr(n, "link", "href").trim().replace(/ /g, "%20");
      if (link && link.href !== href) closeLink();
      if (!href || href.startsWith("#")) out += xmlText;
      else (link ??= { href, inner: "" }).inner += xmlText;
    }
    closeLink();
    // A formula alone in a line of text would be centred as a display equation by Word.
    if (nodes.length > 0 && nodes.every((n) => n.type === "inlineMath") && out) out = textRun("\u200b") + out;
    return out;
  }

  /** Alignment, indent and spacing of a paragraph or heading. */
  private layout(n: JSONContent, ctx: Context): Paragraph {
    const a = (n.attrs ?? {}) as Attrs;
    const level = Math.min(MAX_INDENT, Math.max(0, Math.round(num(a.indent))));
    const left = ctx.left + level * INDENT_STEP_IN * TWIPS_PER_IN;
    const spacing: string[] = [];
    if (typeof a.spaceAbove === "number" && a.spaceAbove >= 0) spacing.push(`w:before="${Math.round(a.spaceAbove * TWIPS_PER_IN)}"`);
    if (typeof a.spaceBelow === "number" && a.spaceBelow >= 0) spacing.push(`w:after="${Math.round(a.spaceBelow * TWIPS_PER_IN)}"`);
    if (typeof a.lineSpacing === "number" && a.lineSpacing > 0) spacing.push(`w:line="${Math.round((BODY_LINE / 1.5) * a.lineSpacing)}" w:lineRule="atLeast"`);
    return {
      spacing: spacing.join(" ") || undefined,
      indent: left ? `w:left="${left}"` : undefined,
      align: ALIGN[str(a.textAlign)],
    };
  }

  private textBlock(n: JSONContent, ctx: Context, extra: Paragraph = {}, lead = ""): string {
    const heading = n.type === "heading" ? Math.min(3, Math.max(1, Math.round(num(n.attrs?.level, 1)))) : 0;
    const style = heading ? `Heading${heading}` : ctx.quote ? "Quote" : undefined;
    const layout = this.layout(n, ctx);
    return paragraph({ style, ...layout, ...extra }, lead + this.inline(n.content ?? [], ctx));
  }

  // ---------- Blocks ----------

  blocks(nodes: readonly JSONContent[] = [], ctx: Context): string {
    return nodes.map((n) => this.block(n, ctx)).join("");
  }

  private block(n: JSONContent, ctx: Context): string {
    switch (n.type) {
      case "paragraph":
      case "heading":
        return this.textBlock(n, ctx);
      case "bulletList":
      case "orderedList":
        return this.list(n, ctx);
      case "taskList":
        return this.checklist(n, ctx);
      case "blockquote":
        return this.blocks(n.content, { ...ctx, quote: true, left: ctx.left + 288, width: ctx.width - 288 });
      case "table":
        return this.table(n, ctx);
      case "displayMath":
        return this.equation(n, ctx);
      case "horizontalRule":
        return paragraph({ border: '<w:bottom w:val="single" w:sz="6" w:space="1" w:color="B0B0B0"/>', spacing: 'w:before="202" w:after="202"' }, "");
      case "pageBreak":
        return paragraph({}, '<w:r><w:br w:type="page"/></w:r>');
      case "image":
        return this.picture(n, ctx, `[image: ${str(n.attrs?.alt) || "picture"}]`);
      case "graphBlock": {
        const formulas = graphFormulas(this.doc, n).map(plainMath).join("; ");
        return this.picture(n, ctx, formulas ? `[graph: ${formulas}]` : "[graph]");
      }
      case "diagramBlock":
        return this.picture(n, ctx, "[diagram]");
      default:
        // Something newer than this export: keep its text.
        if (n.type === "text" || n.type === "inlineMath" || n.type === "equationRef") return paragraph({}, this.inline([n], ctx));
        return this.blocks(n.content, ctx);
    }
  }

  private equation(n: JSONContent, ctx: Context): string {
    const math = toOmml(str(n.attrs?.latex));
    const number = this.numbers.number(n);
    const spacing = 'w:before="86" w:after="86"';
    if (number !== null) {
      // The formula on a centre tab and its number on a right tab: opens the same everywhere.
      const tabs =
        `<w:tab w:val="center" w:pos="${ctx.left + Math.round(ctx.width / 2)}"/>` +
        `<w:tab w:val="right" w:pos="${ctx.left + ctx.width}"/>`;
      return paragraph(
        { tabs, spacing, indent: ctx.left ? `w:left="${ctx.left}"` : undefined },
        `<w:r><w:tab/></w:r>${math}<w:r><w:tab/><w:t>(${number})</w:t></w:r>`,
      );
    }
    if (!math) return paragraph({}, "");
    return paragraph(
      { spacing, align: "center" },
      `<m:oMathPara><m:oMathParaPr><m:jc m:val="center"/></m:oMathParaPr>${math}</m:oMathPara>`,
    );
  }

  private list(n: JSONContent, ctx: Context): string {
    const level = Math.min(8, ctx.level);
    const list: ListInstance = {
      numId: this.lists.length + 1,
      ordered: n.type === "orderedList",
      start: Math.max(0, Math.round(num(n.attrs?.start, 1))),
      level,
    };
    this.lists.push(list);
    const base = ctx.left - ctx.level * LIST_STEP; // what the list itself is inside (a quote)
    const textLeft = base + (level + 1) * LIST_STEP;
    const inner: Context = { ...ctx, left: textLeft, width: ctx.width - LIST_STEP, level: ctx.level + 1 };
    return (n.content ?? [])
      .map((item) => {
        const [first, ...rest] = item.content ?? [];
        const numbered: Paragraph = { numbering: { id: list.numId, level }, indent: `w:left="${textLeft}" w:hanging="${LIST_STEP}"` };
        const isText = first?.type === "paragraph" || first?.type === "heading";
        const head = isText ? this.textBlock(first, ctx, numbered) : paragraph(numbered, "");
        return head + this.blocks(isText ? rest : (item.content ?? []), inner);
      })
      .join("");
  }

  private checklist(n: JSONContent, ctx: Context): string {
    const textLeft = ctx.left + LIST_STEP;
    const inner: Context = { ...ctx, left: textLeft, width: ctx.width - LIST_STEP, level: ctx.level + 1 };
    return (n.content ?? [])
      .map((item) => {
        const [first, ...rest] = item.content ?? [];
        const checked = item.attrs?.checked === true;
        const box = textRun(checked ? "☑" : "☐", '<w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol"/>') + "<w:r><w:tab/></w:r>";
        const hanging: Paragraph = { indent: `w:left="${textLeft}" w:hanging="${LIST_STEP}"` };
        const isText = first?.type === "paragraph";
        // A ticked item is struck through, like on the page.
        const content = checked && isText ? { ...first, content: first.content?.map(struck) } : first;
        if (checked && isText) this.moveComments(first.content, content?.content);
        const head = isText && content ? this.textBlock(content, ctx, hanging, box) : paragraph(hanging, box);
        return head + this.blocks(isText ? rest : (item.content ?? []), inner);
      })
      .join("");
  }

  /** Copied nodes keep the comment markers of the ones they stand in for. */
  private moveComments(from: JSONContent[] = [], to: JSONContent[] = []): void {
    from.forEach((node, i) => {
      for (const map of [this.comments.starts, this.comments.ends]) {
        const id = map.get(node);
        if (id !== undefined) map.set(to[i], id);
      }
    });
  }

  private table(n: JSONContent, ctx: Context): string {
    const rows = (n.content ?? []).filter((r) => r.type === "tableRow");
    // Lay the cells on a grid, skipping places taken by a cell from a row above.
    type Slot = { cell: JSONContent; row: number; col: number; span: number };
    const grid: (Slot | undefined)[][] = rows.map(() => []);
    const span = (v: unknown, max: number) => Math.min(max, Math.max(1, Math.round(num(v, 1))));
    let cols = 1;
    rows.forEach((row, r) => {
      let c = 0;
      for (const cell of row.content ?? []) {
        while (grid[r][c]) c++;
        const slot: Slot = { cell, row: r, col: c, span: span(cell.attrs?.colspan, 63) };
        const down = span(cell.attrs?.rowspan, rows.length - r);
        for (let y = r; y < r + down; y++) for (let x = c; x < c + slot.span; x++) grid[y][x] ??= slot;
        c += slot.span;
        cols = Math.max(cols, c);
      }
    });

    const fixed: (number | undefined)[] = Array.from({ length: cols });
    for (const slot of new Set(grid.flat())) {
      const widths: unknown = slot?.cell.attrs?.colwidth;
      if (!slot || !Array.isArray(widths)) continue;
      widths.forEach((w, i) => {
        if (typeof w === "number" && w > 0) fixed[slot.col + i] ??= w * 15; // px to twips
      });
    }
    const known = fixed.reduce<number>((sum, w) => sum + (w ?? 0), 0);
    const unknown = cols - fixed.filter(Boolean).length;
    const share = unknown ? Math.max(360, (ctx.width - known) / unknown) : 0;
    const total = known + share * unknown;
    const scale = total > ctx.width ? ctx.width / total : 1;
    const widths = Array.from({ length: cols }, (_, i) => Math.round((fixed[i] ?? share) * scale));
    const widthOf = (col: number, n: number) => widths.slice(col, col + n).reduce((a, b) => a + b, 0);

    const xmlRows = rows.map((row, r) => {
      let cells = "";
      for (let c = 0; c < cols; ) {
        const slot = grid[r][c];
        const across = slot ? slot.span : 1;
        const width = widthOf(c, across);
        const down = slot && grid[slot.row + 1]?.[slot.col] === slot;
        const pr =
          `<w:tcW w:w="${width}" w:type="dxa"/>` +
          (across > 1 ? `<w:gridSpan w:val="${across}"/>` : "") +
          (slot && down ? (slot.row === r ? '<w:vMerge w:val="restart"/>' : "<w:vMerge/>") : "");
        let body = "";
        if (slot && slot.row === r) {
          const inner: Context = { left: 0, level: 0, quote: false, width: Math.max(360, width - 180), bold: slot.cell.type === "tableHeader" };
          body = this.blocks(slot.cell.content, inner);
        }
        // A cell must end with a paragraph.
        if (!body.endsWith("</w:p>") && !body.endsWith("<w:p/>")) body += "<w:p/>";
        cells += `<w:tc><w:tcPr>${pr}</w:tcPr>${body}</w:tc>`;
        c += across;
      }
      const header = (row.content ?? []).length > 0 && (row.content ?? []).every((c) => c.type === "tableHeader");
      return `<w:tr>${header && r === 0 ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells}</w:tr>`;
    });

    const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>`;
    const tblPr =
      `<w:tblW w:w="${widthOf(0, cols)}" w:type="dxa"/>` +
      (ctx.left ? `<w:tblInd w:w="${ctx.left}" w:type="dxa"/>` : "") +
      `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders>` +
      '<w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>';
    if (!rows.length) return "";
    // The empty paragraph after keeps two tables from merging into one.
    return (
      `<w:tbl><w:tblPr>${tblPr}</w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${xmlRows.join("")}</w:tbl>` +
      paragraph({ spacing: 'w:line="120" w:lineRule="exact"' }, "")
    );
  }

  private picture(n: JSONContent, ctx: Context, fallback: string): string {
    const image = this.pictures.get(n);
    if (!image) return paragraph({}, textRun(fallback));
    // Fit the text area, keeping the shape.
    const scale = Math.min(1, ctx.width / 15 / image.pageWidth, this.textHeight / 15 / image.pageHeight);
    const cx = Math.max(1, Math.round(image.pageWidth * scale * EMU_PER_PX));
    const cy = Math.max(1, Math.round(image.pageHeight * scale * EMU_PER_PX));
    const id = ++this.drawings;
    const name = `image${id}.${image.type}`;
    this.media[`word/media/${name}`] = image.bytes;
    const rId = this.relate("image", `media/${name}`);
    const alt = xml(str(n.attrs?.alt) || fallback.replace(/^\[|\]$/g, ""));
    const drawing =
      `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:docPr id="${id}" name="Picture ${id}" descr="${alt}"/>` +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      `<pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
      "</a:graphicData></a:graphic></wp:inline></w:drawing>";
    return paragraph(
      { spacing: 'w:before="90" w:after="90"', indent: ctx.left ? `w:left="${ctx.left}"` : undefined, align: "center" },
      `<w:r>${drawing}</w:r>`,
    );
  }
}

/** A copy of a text node with strike added. */
function struck(n: JSONContent): JSONContent {
  if (n.type !== "text" || n.marks?.some((m) => m.type === "strike")) return { ...n };
  return { ...n, marks: [...(n.marks ?? []), { type: "strike" }] };
}

type Loaded = ImageData & { pageWidth: number; pageHeight: number };

/** Get every picture ready first. One that fails is left out, and its place gets a line of text. */
async function loadPictures(doc: JSONContent, make: PictureMaker | undefined): Promise<Map<JSONContent, Loaded>> {
  const nodes: JSONContent[] = [];
  walk(doc, (n) => {
    if (n.type === "image" || n.type === "graphBlock" || n.type === "diagramBlock") nodes.push(n);
  });
  const out = new Map<JSONContent, Loaded>();
  const count = { graph: 0, diagram: 0 };
  for (const node of nodes) {
    try {
      let request: PictureRequest;
      if (node.type === "image") {
        const src = str(node.attrs?.src);
        const bytes = dataUrlBytes(src);
        const read = bytes && readImage(bytes);
        if (read) {
          out.set(node, { ...read, pageWidth: read.width, pageHeight: read.height });
          continue;
        }
        if (!src.startsWith("data:")) continue; // never fetch anything from a note
        request = { kind: "image", src };
      } else {
        const kind = node.type === "graphBlock" ? "graph" : "diagram";
        request = { kind, index: count[kind]++, node };
      }
      const made = await make?.(request);
      const read = made && readImage(made.png);
      if (made && read && made.width > 0 && made.height > 0) out.set(node, { ...read, pageWidth: made.width, pageHeight: made.height });
    } catch (error) {
      console.warn("A picture couldn't be exported", error);
    }
  }
  return out;
}

/** In the app, pictures are drawn from what's on screen; elsewhere (tests) there's nothing to draw with. */
async function screenPictures(): Promise<PictureMaker | undefined> {
  if (typeof document === "undefined") return undefined;
  return (await import("./docxPictures")).screenPicture;
}

export async function toDocx(doc: JSONContent, title: string, options: DocxOptions = {}): Promise<Uint8Array> {
  const prefs = options.prefs ?? loadPrefs();
  const paper = PAPER[prefs.paper];
  const page = { width: Math.round(paper.widthIn * TWIPS_PER_IN), height: Math.round(paper.heightIn * TWIPS_PER_IN) };
  const margin = Math.round(prefs.marginInches * TWIPS_PER_IN);
  const textWidth = page.width - 2 * margin;

  const pictures = await loadPictures(doc, options.picture ?? (await screenPictures()));
  const writer = new Writer(doc, equations(doc), commentRanges(doc), pictures, page.height - 2 * margin);
  for (const [type, target] of [["styles", "styles.xml"], ["numbering", "numbering.xml"], ["settings", "settings.xml"]]) {
    writer.rels.push({ id: `rId${writer.rels.length + 1}`, type, target });
  }
  const hasComments = writer.comments.texts.length > 0;
  if (hasComments) writer.rels.push({ id: `rId${writer.rels.length + 1}`, type: "comments", target: "comments.xml" });

  const body = writer.blocks(doc.content, { left: 0, width: textWidth, quote: false, bold: false, level: 0 });
  const section =
    `<w:sectPr><w:pgSz w:w="${page.width}" w:h="${page.height}"/>` +
    `<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>`;

  const files: Record<string, string> = {
    "[Content_Types].xml": contentTypes(hasComments),
    "_rels/.rels": relationships([
      { id: "rId1", type: "officeDocument", target: "word/document.xml" },
      { id: "rId2", type: "core-properties", target: "docProps/core.xml" },
    ]),
    "docProps/core.xml": coreProperties(title, options.now ?? new Date()),
    "word/document.xml": part("w:document", `<w:body>${body || "<w:p/>"}${section}</w:body>`),
    "word/styles.xml": stylesXml(),
    "word/numbering.xml": numberingXml(writer.lists),
    "word/settings.xml": settingsXml(),
    "word/_rels/document.xml.rels": relationships(writer.rels),
    ...(hasComments ? { "word/comments.xml": commentsXml(writer.comments.texts) } : {}),
  };
  const zip: Zippable = {};
  for (const [name, text] of Object.entries(files)) zip[name] = strToU8(text);
  for (const [name, bytes] of Object.entries(writer.media)) zip[name] = [bytes, { level: 0 }];
  return zipSync(zip);
}
