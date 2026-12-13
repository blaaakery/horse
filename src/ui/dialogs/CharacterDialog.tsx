// Format ▸ Character…: font, size, style and position for the selected text, in one go.
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { FONTS, FONT_SIZES, applyFont, applyFontSize, readToolbarState } from "../../editor/format";
import { Field, Modal } from "../Modal";

type Position = "normal" | "superscript" | "subscript";

export function CharacterDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const start = readToolbarState(editor);
  const [font, setFont] = useState(start.font);
  const [size, setSize] = useState(start.sizePt);
  const [bold, setBold] = useState(start.bold);
  const [italic, setItalic] = useState(start.italic);
  const [underline, setUnderline] = useState(start.underline);
  const [strike, setStrike] = useState(start.strike);
  const [position, setPosition] = useState<Position>(
    start.superscript ? "superscript" : start.subscript ? "subscript" : "normal",
  );

  const apply = () => {
    if (font !== start.font) applyFont(editor, font);
    if (size !== start.sizePt) applyFontSize(editor, size);
    const c = editor.chain().focus();
    if (bold) c.setBold();
    else c.unsetBold();
    if (italic) c.setItalic();
    else c.unsetItalic();
    if (underline) c.setUnderline();
    else c.unsetUnderline();
    if (strike) c.setStrike();
    else c.unsetStrike();
    c.unsetSuperscript().unsetSubscript();
    if (position === "superscript") c.setSuperscript();
    if (position === "subscript") c.setSubscript();
    c.run();
    onClose();
  };

  const fonts = FONTS.includes(font) ? FONTS : [font, ...FONTS];
  const sizes = FONT_SIZES.includes(size) ? FONT_SIZES : [...FONT_SIZES, size].sort((a, b) => a - b);
  return (
    <Modal title="Character" onClose={onClose} confirm={{ label: "OK", onConfirm: apply }}>
      <Field label="Font">
        <select aria-label="Font" value={font} onChange={(e) => setFont(e.target.value)}>
          {fonts.map((f) => (
            <option key={f} value={f} className="user-text">
              {f}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Size">
        <select aria-label="Size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
          {sizes.map((s) => (
            <option key={s} value={s}>
              {s} pt
            </option>
          ))}
        </select>
      </Field>
      <Field label="Style">
        <label><input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} /> bold</label>
        <label><input type="checkbox" checked={italic} onChange={(e) => setItalic(e.target.checked)} /> italic</label>
      </Field>
      <Field label="Effects">
        <label><input type="checkbox" checked={underline} onChange={(e) => setUnderline(e.target.checked)} /> underline</label>
        <label><input type="checkbox" checked={strike} onChange={(e) => setStrike(e.target.checked)} /> strikethrough</label>
      </Field>
      <Field label="Position">
        <select aria-label="Position" value={position} onChange={(e) => setPosition(e.target.value as Position)}>
          <option value="normal">Normal</option>
          <option value="superscript">Superscript</option>
          <option value="subscript">Subscript</option>
        </select>
      </Field>
    </Modal>
  );
}
