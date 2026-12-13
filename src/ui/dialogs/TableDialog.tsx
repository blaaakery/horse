// Insert ▸ Table… / Table ▸ Insert Table…
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { Field, Modal } from "../Modal";

const clamp = (n: number) => Math.min(30, Math.max(1, Math.round(n) || 1));

export function TableDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  const apply = () => {
    editor.chain().focus().insertTable({ rows: clamp(rows), cols: clamp(cols), withHeaderRow: header }).run();
    onClose();
  };
  return (
    <Modal title="Insert Table" onClose={onClose} confirm={{ label: "Insert", onConfirm: apply }}>
      <Field label="Columns">
        <input type="number" aria-label="Columns" min={1} max={30} value={cols} onChange={(e) => setCols(Number(e.target.value))} />
      </Field>
      <Field label="Rows">
        <input type="number" aria-label="Rows" min={1} max={30} value={rows} onChange={(e) => setRows(Number(e.target.value))} />
      </Field>
      <Field label="Heading">
        <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} />
        <span>first row is a header</span>
      </Field>
    </Modal>
  );
}
