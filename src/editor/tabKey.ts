// Tab in Text Mode, like Writer: in a list it changes the item's level;
// anywhere else it types a tab character. Either way focus stays in the
// note. Without this, the browser's own Tab moved focus to the next focusable
// thing on the page, which was a math field (it entered an earlier formula).
// Inside a math field, Tab belongs to Math Mode (slots), not to this.
import { Extension } from "@tiptap/core";

export const TabKey = Extension.create({
  name: "tabKey",
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => editor.commands.sinkListItem("listItem") || editor.commands.insertContent("\t"),
      // Always handled, so Shift-Tab never moves focus out of the note either.
      "Shift-Tab": ({ editor }) => {
        editor.commands.liftListItem("listItem");
        return true;
      },
    };
  },
});
