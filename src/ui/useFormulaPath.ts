// Where the caret is in the formula, for the status bar: ["(2)", "integral", "lower"].
import { useMemo } from "react";
import type { Editor } from "@tiptap/react";
import { namesOf } from "../math/structure";
import { useCaretStructure } from "./useCaretStructure";

export function useFormulaPath(editor: Editor | null): readonly string[] {
  const view = useCaretStructure(editor);
  // As one string, so the same list is handed back until something really changes.
  const key = view?.typing ? [view.place, ...namesOf(view.chain)].join("\n") : "";
  return useMemo(() => (key ? key.split("\n") : NONE), [key]);
}

const NONE: readonly string[] = [];
