import { useEditor, type Editor } from "@tiptap/react";
import { noteExtensions } from "./extensions";

/**
 * Keep the caret away from the bottom of the pane while you type, so the line
 * you're writing sits nearer the middle of the screen, not on the bottom edge.
 * The page pane has half a screen of empty space under the note (App.css,
 * .app__document) so there is always room to scroll that far. Measured once,
 * when the editor starts: a third of the window's height.
 */
function scrollProps() {
  const room = Math.round((typeof window === "undefined" ? 900 : window.innerHeight) / 3);
  return {
    scrollThreshold: { top: 0, right: 0, bottom: room, left: 0 },
    scrollMargin: { top: 5, right: 0, bottom: room, left: 0 },
  };
}

/** Props App sets again when spelling is switched (setOptions replaces editorProps). */
export const SCROLL_PROPS = scrollProps();

/**
 * Creates the document editor. Content starts empty and isn't saved yet:
 * .horse save/open is Milestone 3.
 */
export function useNoteEditor(): Editor | null {
  return useEditor({
    extensions: noteExtensions(),
    content: "<p></p>",
    autofocus: "end",
    editorProps: {
      ...SCROLL_PROPS,
      attributes: {
        class: "note",
        "aria-label": "Document",
        spellcheck: "true",
      },
    },
  });
}
