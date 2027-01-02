// Formatting options and commands, shared by the toolbar and (soon) the
// native Format menu. Nothing here knows about React or the DOM.
import type { Editor } from "@tiptap/core";
import { isMac } from "../platform";

// ---------- Paragraph styles ----------

export type ParagraphStyleId = "default" | "h1" | "h2" | "h3" | "quote";

export const PARAGRAPH_STYLES: readonly { id: ParagraphStyleId; label: string }[] = [
  { id: "default", label: "Default Paragraph Style" },
  { id: "h1", label: "Heading 1" },
  { id: "h2", label: "Heading 2" },
  { id: "h3", label: "Heading 3" },
  { id: "quote", label: "Quotations" },
];

const HEADING_LEVEL = { h1: 1, h2: 2, h3: 3 } as const;

export function currentParagraphStyle(editor: Editor): ParagraphStyleId {
  for (const id of ["h1", "h2", "h3"] as const) {
    if (editor.isActive("heading", { level: HEADING_LEVEL[id] })) return id;
  }
  if (editor.isActive("blockquote")) return "quote";
  return "default";
}

export function applyParagraphStyle(editor: Editor, id: ParagraphStyleId): void {
  let chain = editor.chain().focus();
  const inQuote = editor.isActive("blockquote");
  if (inQuote && id !== "quote") chain = chain.lift("blockquote");

  if (id === "default") chain = chain.setParagraph();
  else if (id === "quote") {
    chain = chain.setParagraph();
    if (!inQuote) chain = chain.setBlockquote();
  } else chain = chain.setHeading({ level: HEADING_LEVEL[id] });
  chain.run();
}

// ---------- Fonts ----------

/** The document font. Choosing it removes any font override. */
export const DEFAULT_FONT = "STIX Two Text";

/** Fonts every Mac (or every Windows PC) has, plus the bundled STIX Two Text and Tinos. */
export const FONTS: readonly string[] = [
  "STIX Two Text",
  "Tinos",
  "Times New Roman",
  "Georgia",
  ...(isMac ? ["Palatino", "Helvetica Neue"] : ["Cambria", "Palatino Linotype", "Segoe UI"]),
  "Arial",
  ...(isMac ? ["Avenir Next"] : ["Calibri"]),
  "Verdana",
  isMac ? "Menlo" : "Consolas",
  "Courier New",
];

/** `"'Courier New'"` -> `Courier New`; nothing set -> the default font. */
export function fontLabel(fontFamily: unknown): string {
  if (typeof fontFamily !== "string" || fontFamily.trim() === "") return DEFAULT_FONT;
  return fontFamily.split(",")[0].trim().replace(/^['"]|['"]$/g, "");
}

export function applyFont(editor: Editor, font: string): void {
  const chain = editor.chain().focus();
  if (font === DEFAULT_FONT) chain.unsetFontFamily().run();
  else chain.setFontFamily(/\s/.test(font) ? `'${font}'` : font).run();
}

// ---------- Font sizes (in points, like Writer) ----------

export const FONT_SIZES: readonly number[] = [
  6, 7, 8, 9, 10, 10.5, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48, 54,
  60, 66, 72, 80, 88, 96,
];

/** CSS px -> pt. 16 px body text is 12 pt. */
const PT_PER_PX = 0.75;

/** The size a block has with no explicit font size (matches Note.css). */
export function defaultSizePt(style: ParagraphStyleId): number {
  switch (style) {
    case "h1":
      return 24 * PT_PER_PX; // 18 pt
    case "h2":
      return 18 * PT_PER_PX; // 13.5 pt
    default:
      return 12;
  }
}

/** Reads "14pt" or "16px" into points. Anything else -> null. */
export function parseSizePt(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^([\d.]+)\s*(pt|px)$/.exec(value.trim());
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return match[2] === "px" ? Math.round(n * PT_PER_PX * 10) / 10 : n;
}

export function formatSize(pt: number): string {
  return `${pt} pt`;
}

export function applyFontSize(editor: Editor, pt: number): void {
  editor.chain().focus().setFontSize(`${pt}pt`).run();
}

// ---------- Alignment ----------

export type Alignment = "left" | "center" | "right" | "justify";

export function currentAlignment(editor: Editor): Alignment {
  for (const a of ["center", "right", "justify"] as const) {
    if (editor.isActive({ textAlign: a })) return a;
  }
  return "left";
}

// ---------- Everything the toolbar shows ----------

export interface ToolbarState {
  style: ParagraphStyleId;
  font: string;
  sizePt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  superscript: boolean;
  subscript: boolean;
  align: Alignment;
  bulletList: boolean;
  orderedList: boolean;
}

export function readToolbarState(editor: Editor): ToolbarState {
  const style = currentParagraphStyle(editor);
  const textStyle = editor.getAttributes("textStyle");
  return {
    style,
    font: fontLabel(textStyle.fontFamily),
    sizePt: parseSizePt(textStyle.fontSize) ?? defaultSizePt(style),
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    strike: editor.isActive("strike"),
    superscript: editor.isActive("superscript"),
    subscript: editor.isActive("subscript"),
    align: currentAlignment(editor),
    bulletList: editor.isActive("bulletList"),
    orderedList: editor.isActive("orderedList"),
  };
}

export function sameToolbarState(a: ToolbarState | null, b: ToolbarState | null): boolean {
  if (a === null || b === null) return a === b;
  return (Object.keys(a) as (keyof ToolbarState)[]).every((k) => a[k] === b[k]);
}
