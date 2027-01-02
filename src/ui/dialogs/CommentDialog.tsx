// Insert ▸ Comment…: attach a comment to the selected text (point at the text
// to read it). With the caret in commented text it edits that comment; empty removes it.
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { Modal } from "../Modal";
import { keyText } from "../../platform";

export function CommentDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current = (editor.getAttributes("comment").text as string | undefined) ?? "";
  const onText = !editor.state.selection.empty || current !== "";
  const [text, setText] = useState(current);

  const apply = () => {
    const chain = editor.chain().focus().extendMarkRange("comment");
    if (text.trim() === "") chain.unsetComment().run();
    else chain.setComment(text.trim()).run();
    onClose();
  };

  if (!onText) {
    return (
      <Modal title="Comment" onClose={onClose}>
        <p className="modal__note">Select the text you want to comment on first.</p>
      </Modal>
    );
  }
  return (
    <Modal title="Comment" onClose={onClose} confirm={{ label: current ? "Update" : "Add", onConfirm: apply }}>
      <textarea
        aria-label="Comment"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) apply();
        }}
      />
      <p className="modal__note">{keyText("⌘Return to save.")}{current && " Clear the text to remove the comment."}</p>
    </Modal>
  );
}
