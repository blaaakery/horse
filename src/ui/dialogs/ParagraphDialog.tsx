// Format ▸ Paragraph…: style, alignment and line spacing for the selected paragraphs.
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { PARAGRAPH_STYLES, applyParagraphStyle, currentAlignment, currentParagraphStyle, type Alignment, type ParagraphStyleId } from "../../editor/format";
import { LINE_SPACINGS, currentLineSpacing } from "../../editor/lineSpacing";
import { Field, Modal } from "../Modal";

export function ParagraphDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const startStyle = currentParagraphStyle(editor);
  const [style, setStyle] = useState<ParagraphStyleId>(startStyle);
  const [align, setAlign] = useState<Alignment>(currentAlignment(editor));
  const [spacing, setSpacing] = useState<number | null>(currentLineSpacing(editor.state.selection.$from.parent.attrs));

  const apply = () => {
    if (style !== startStyle) applyParagraphStyle(editor, style);
    editor.chain().focus().setTextAlign(align).setLineSpacing(spacing).run();
    onClose();
  };

  return (
    <Modal title="Paragraph" onClose={onClose} confirm={{ label: "OK", onConfirm: apply }}>
      <Field label="Style">
        <select aria-label="Style" value={style} onChange={(e) => setStyle(e.target.value as ParagraphStyleId)}>
          {PARAGRAPH_STYLES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Alignment">
        <select aria-label="Alignment" value={align} onChange={(e) => setAlign(e.target.value as Alignment)}>
          <option value="left">Left</option>
          <option value="center">Centered</option>
          <option value="right">Right</option>
          <option value="justify">Justified</option>
        </select>
      </Field>
      <Field label="Line spacing">
        <select
          aria-label="Line spacing"
          value={spacing ?? ""}
          onChange={(e) => setSpacing(e.target.value === "" ? null : Number(e.target.value))}
        >
          <option value="">Default</option>
          {LINE_SPACINGS.map((s) => (
            <option key={s} value={s}>
              {s === 1 ? "Single" : s === 2 ? "Double" : `${s} lines`}
            </option>
          ))}
        </select>
      </Field>
    </Modal>
  );
}
