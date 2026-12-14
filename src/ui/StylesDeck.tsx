// The sidebar's Styles deck: the paragraph styles, each shown in its own look.
// The one the caret is in is highlighted; click another to apply it.
import type { MouseEvent } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { PARAGRAPH_STYLES, applyParagraphStyle, currentParagraphStyle, type ParagraphStyleId } from "../editor/format";
import "./StylesDeck.css";

const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

/** How each style looks in the list (a small version of Note.css). */
const PREVIEW: Record<ParagraphStyleId, string> = {
  default: "styles__item--default",
  h1: "styles__item--h1",
  h2: "styles__item--h2",
  h3: "styles__item--h3",
  quote: "styles__item--quote",
};

export function StylesDeck({ editor }: { editor: Editor }) {
  const current = useEditorState({ editor, selector: ({ editor: e }) => currentParagraphStyle(e) });
  return (
    <div className="styles" role="listbox" aria-label="Paragraph styles">
      {PARAGRAPH_STYLES.map((s) => (
        <button
          key={s.id}
          type="button"
          role="option"
          aria-selected={s.id === current}
          className={`styles__item ${PREVIEW[s.id]}`}
          onMouseDown={keepEditorFocus}
          onClick={() => applyParagraphStyle(editor, s.id)}
        >
          {s.label}
        </button>
      ))}
      <p className="styles__note">Click a style to apply it to the paragraph the cursor is in.</p>
    </div>
  );
}
