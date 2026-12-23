// File ▸ Save as Template…: the note as it is now, kept under a name. It stays
// open and says so if saving fails, so nothing is lost quietly.
import type { JSONContent } from "@tiptap/core";
import { useState } from "react";
import type { NoteSymbol } from "../../math/symbols";
import { templateStore } from "../../templates/files";
import { Field, Modal } from "../Modal";

interface Props {
  content: JSONContent;
  symbols: readonly NoteSymbol[];
  /** The note's name, offered as the template's ("Untitled" isn't). */
  noteName: string;
  onClose: () => void;
}

export function SaveTemplateDialog({ content, symbols, noteName, onClose }: Props) {
  const [name, setName] = useState(noteName.startsWith("Untitled") ? "" : noteName);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = () => {
    setBusy(true);
    setFailed(false);
    templateStore
      .add({ name: name.trim(), description: description.trim(), content, symbols })
      .then(onClose)
      .catch((err: unknown) => {
        console.warn("Could not save the template", err);
        setBusy(false);
        setFailed(true);
      });
  };

  return (
    <Modal title="Save as Template" onClose={onClose} confirm={{ label: "Save", onConfirm: save, disabled: busy || name.trim() === "" }}>
      <Field label="Name">
        <input autoFocus type="text" className="user-text" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Description">
        <input type="text" className="user-text" placeholder="One line (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <p className="modal__note" role="status">
        {failed
          ? "That didn’t save. Check there’s free disk space (large pictures need more), then try again."
          : "You’ll find it under Yours in File ▸ New from Template."}
      </p>
    </Modal>
  );
}
