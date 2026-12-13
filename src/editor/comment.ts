// Insert ▸ Comment: a note attached to some text. The text gets a soft
// highlight, and the comment shows when you point at it. Stored as a mark, so
// it saves with the note like bold or italic.
import { Mark, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    comment: {
      /** Put a comment on the selected text (replacing any comment already there). */
      setComment: (text: string) => ReturnType;
      /** Take the comment off the selected text. */
      unsetComment: () => ReturnType;
    };
  }
}

export const Comment = Mark.create({
  name: "comment",
  inclusive: false, // typing at the end of commented text doesn't extend the comment

  addAttributes() {
    return {
      text: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-comment") ?? "",
        renderHTML: (attrs) => ({ "data-comment": attrs.text, title: attrs.text }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-comment]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "comment" }), 0];
  },

  addCommands() {
    return {
      setComment:
        (text) =>
        ({ commands }) =>
          commands.setMark(this.name, { text }),
      unsetComment:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name, { extendEmptyMarkRange: true }),
    };
  },
});
