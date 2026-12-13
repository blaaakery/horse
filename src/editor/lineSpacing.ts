// Format ▸ Paragraph… line spacing: 1, 1.15, 1.5 or 2 lines, per paragraph.
import { Extension } from "@tiptap/core";

export const LINE_SPACINGS = [1, 1.15, 1.5, 2] as const;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    lineSpacing: {
      /** Set the selected paragraphs' line spacing, or null for the style's default. */
      setLineSpacing: (spacing: number | null) => ReturnType;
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
    };
  },
});

/** The line spacing of the paragraph the caret is in (null = default). */
export function currentLineSpacing(attrs: Record<string, unknown>): number | null {
  const v = attrs.lineSpacing;
  return typeof v === "number" ? v : null;
}
