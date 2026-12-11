import { useEditor, type Editor } from "@tiptap/react";
import { noteExtensions } from "./extensions";

/**
 * Creates the document editor. Content starts empty and isn't saved yet:
 * .mnote save/open is Milestone 3.
 */
export function useNoteEditor(): Editor | null {
  return useEditor({
    extensions: noteExtensions(),
    content: "<p></p>",
    autofocus: "end",
    editorProps: {
      attributes: {
        class: "note",
        "aria-label": "Document",
        spellcheck: "true",
      },
    },
  });
}
