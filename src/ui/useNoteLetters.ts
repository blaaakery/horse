// The note's formulas, and the letters in them that nothing defines yet.
// Recounted after a short pause, not on every key: a note can hold hundreds of
// formulas, and a letter shouldn't flash by while you're still typing it.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { readFormula, undefinedLetters, type Letter } from "../math/letters";
import { noteSymbols } from "../math/symbols";

const PAUSE_MS = 400;

export function formulasOf(doc: PMNode): { latex: string; pos: number }[] {
  const out: { latex: string; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "inlineMath" && node.type.name !== "displayMath") return true;
    out.push({ latex: String(node.attrs.latex ?? ""), pos });
    return false;
  });
  return out;
}

/** Where a letter first appears, for "go to first use". */
export function firstUse(doc: PMNode, name: string): number | null {
  const found = formulasOf(doc).find(({ latex }) => {
    const { uses, defines } = readFormula(latex);
    return uses.some((l) => l.name === name) || defines.some((l) => l.name === name);
  });
  return found?.pos ?? null;
}

export function useUndefinedLetters(editor: Editor): Letter[] {
  const symbols = useSyncExternalStore(noteSymbols.subscribe, noteSymbols.getSnapshot);
  const read = () => formulasOf(editor.state.doc).map((f) => f.latex);
  const [formulas, setFormulas] = useState(read);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => setFormulas(formulasOf(editor.state.doc).map((f) => f.latex));
    const changed = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return;
      clearTimeout(timer);
      timer = setTimeout(update, PAUSE_MS);
    };
    editor.on("transaction", changed);
    update();
    return () => {
      clearTimeout(timer);
      editor.off("transaction", changed);
    };
  }, [editor]);
  return useMemo(() => undefinedLetters(formulas, symbols.map((s) => s.name)), [formulas, symbols]);
}
