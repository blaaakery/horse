// The constants shelf (spec/constants.json): one click puts one in the note's symbols.
import spec from "../../spec/constants.json";
import { nameToLatex } from "./letters";
import type { NoteSymbol } from "./symbols";

export interface Constant extends NoteSymbol {
  value: number;
  /** Extra words the search finds it by. */
  also: string;
}

export const CONSTANTS: readonly Constant[] = spec.constants.map((c) => ({ ...c, latex: nameToLatex(c.name) }));

/** Every word typed has to be in the name, meaning, unit or extra words. */
export function searchConstants(query: string): readonly Constant[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return CONSTANTS.filter((c) => {
    const text = `${c.name} ${c.meaning} ${c.also} ${c.unit}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/**
 * The symbol to save when a constant is picked, or null if the note already
 * has its own number for that letter (which is never overwritten).
 */
export function withConstant(current: NoteSymbol | undefined, c: Constant): NoteSymbol | null {
  if (current && current.value !== null) return null;
  return {
    name: c.name,
    latex: current?.latex ?? c.latex,
    meaning: current?.meaning || c.meaning,
    value: c.value,
    unit: current?.unit || c.unit,
  };
}
