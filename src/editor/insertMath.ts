// Putting a math command into the note from outside the keyboard (the Math
// deck's dictionary). In Math Mode it goes in at the caret, slots and all.
// In Text Mode a new inline formula is started first, then it goes in there.
import type { Editor } from "@tiptap/core";
import type { Trigger } from "../math/commands";

export function insertMath(editor: Editor, trigger: Trigger): void {
  const modes = editor.storage.inlineMath.modes;
  const active = modes.active;
  if (active) return active.insert(trigger);
  editor.chain().focus().insertInlineMath().run();
  // The new field takes focus a frame or two later; wait for it (up to ~0.5 s).
  let tries = 0;
  const attempt = () => {
    if (editor.isDestroyed) return;
    const field = modes.active;
    if (field) return field.insert(trigger);
    if (++tries < 30) requestAnimationFrame(attempt);
  };
  requestAnimationFrame(attempt);
}
