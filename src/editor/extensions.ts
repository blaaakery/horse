// The TipTap extensions that make up a noted document.
// Math nodes (inlineMath, displayMath) are added here in Milestone 2.
import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import Superscript from "@tiptap/extension-superscript";
import Subscript from "@tiptap/extension-subscript";
import { Indent } from "./indent";

export const HEADING_LEVELS = [1, 2, 3] as const;

export function noteExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      // Off for now: clicking a link would navigate the whole app window away.
      // Hyperlinks come back with a handler that opens the system browser.
      link: false,
      // Writer has no code blocks or inline code; keep the schema small.
      code: false,
      codeBlock: false,
    }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
    }),
    // Font family, size and color. Background color and line height come later
    // (Highlight below is Writer's "Character Highlighting").
    TextStyleKit.configure({ backgroundColor: false, lineHeight: false }),
    Highlight.configure({ multicolor: true }),
    Superscript,
    Subscript,
    Indent,
  ];
}
