// Insert ▸ Hyperlink… (⌘K): link the selected text, or type new text with a
// link. With the caret in a link it edits that link; an empty address removes it.
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { Field, Modal } from "../Modal";
import { keyText } from "../../platform";

/** "example.com" -> "https://example.com", "me@x.org" -> "mailto:me@x.org". */
export function normalizeUrl(raw: string): string {
  const url = raw.trim();
  if (url === "") return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  if (/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(url)) return `mailto:${url}`;
  return `https://${url}`;
}

export function LinkDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const needsText = editor.state.selection.empty && !current;
  const [url, setUrl] = useState(current);
  const [text, setText] = useState("");

  const apply = () => {
    const href = normalizeUrl(url);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!href) chain.unsetLink().run();
    else if (needsText) {
      chain.insertContent({ type: "text", text: text.trim() || href, marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
    onClose();
  };

  return (
    <Modal title="Hyperlink" onClose={onClose} confirm={{ label: current ? "Update" : "Insert", onConfirm: apply }}>
      <Field label="Address">
        <input type="text" inputMode="url" aria-label="Address" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
      </Field>
      {needsText && (
        <Field label="Text">
          <input type="text" aria-label="Text" placeholder="(the address)" value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
      <p className="modal__note">{keyText("⌘-click a link to open it in your browser.")}{current && " Clear the address to remove the link."}</p>
    </Modal>
  );
}
