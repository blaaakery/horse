// The number at the right margin of a display formula: "(2)", or a faint "(#)"
// while you point at an un-numbered one. Clicking it turns the number on or off.
import type { Editor } from "@tiptap/core";
import type { Decoration } from "@tiptap/pm/view";
import { toggleNumberAt } from "../toggleNumber";
import { keyText } from "../../platform";

export interface NumberButton {
  dom: HTMLButtonElement;
  /** Show the number from the numbering plugin's decorations. */
  show(decorations: readonly Decoration[]): void;
}

export function numberButton(editor: Editor, pos: () => number | undefined): NumberButton {
  const dom = document.createElement("button");
  dom.type = "button";
  dom.className = "eq-num";
  // Tab is taken in the editor; the keyboard way is ⌘⇧N.
  dom.tabIndex = -1;
  // The caret stays where it was.
  dom.addEventListener("mousedown", (e) => e.preventDefault());
  dom.addEventListener("click", () => {
    const at = pos();
    if (at !== undefined) toggleNumberAt(editor, at);
  });
  return {
    dom,
    show(decorations) {
      const n = decorations.find((d) => d.spec.eqNumber)?.spec.eqNumber as number | undefined;
      dom.textContent = n ? `(${n})` : "";
      dom.title = keyText(n ? "Stop numbering this equation (⌘⇧N)" : "Number this equation (⌘⇧N)");
      dom.setAttribute("aria-label", n ? `Equation ${n}. Stop numbering it` : "Number this equation");
    },
  };
}
