// Paragraph spacing, per paragraph: line spacing (1, 1.15, 1.5 or 2 lines;
// Format ▸ Paragraph…) and space above and below in inches (Properties deck).
import { Extension } from "@tiptap/core";

export const LINE_SPACINGS = [1, 1.15, 1.5, 2] as const;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    lineSpacing: {
      /** Set the selected paragraphs' line spacing, or null for the style's default. */
      setLineSpacing: (spacing: number | null) => ReturnType;
      /** Set the space above or below the selected paragraphs, in inches (null for the style's default). */
      setParagraphSpace: (side: "above" | "below", inches: number | null) => ReturnType;
    };
  }
}

export const LineSpacing = Extension.create({
  name: "lineSpacing",

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          lineSpacing: {
            default: null,
            parseHTML: (el) => {
              const v = Number.parseFloat(el.style.lineHeight);
              return Number.isFinite(v) ? v : null;
            },
            renderHTML: (attrs) => (attrs.lineSpacing ? { style: `line-height: ${attrs.lineSpacing}` } : {}),
          },
          spaceAbove: {
            default: null,
            parseHTML: (el) => inches(el.style.marginTop),
            renderHTML: (attrs) => (attrs.spaceAbove === null ? {} : { style: `margin-top: ${attrs.spaceAbove}in` }),
          },
          spaceBelow: {
            default: null,
            parseHTML: (el) => inches(el.style.marginBottom),
            renderHTML: (attrs) => (attrs.spaceBelow === null ? {} : { style: `margin-bottom: ${attrs.spaceBelow}in` }),
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setLineSpacing:
        (spacing) =>
        ({ commands }) =>
          ["paragraph", "heading"].map((t) => commands.updateAttributes(t, { lineSpacing: spacing })).some(Boolean),
      setParagraphSpace:
        (side, value) =>
        ({ commands }) => {
          const key = side === "above" ? "spaceAbove" : "spaceBelow";
          return ["paragraph", "heading"].map((t) => commands.updateAttributes(t, { [key]: value })).some(Boolean);
        },
    };
  },
});

/** "0.14in" -> 0.14; anything else -> null. */
function inches(css: string): number | null {
  const m = /^([\d.]+)in$/.exec(css.trim());
  return m ? Number(m[1]) : null;
}

/** The line spacing of the paragraph the caret is in (null = default). */
export function currentLineSpacing(attrs: Record<string, unknown>): number | null {
  const v = attrs.lineSpacing;
  return typeof v === "number" ? v : null;
}
