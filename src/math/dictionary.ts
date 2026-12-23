// The math dictionary (the sidebar's Math deck): every way to type a symbol
// or structure in Math Mode, grouped and searchable. It's all built from
// the same words autocomplete uses (spec/commands.json, plus your own), so it
// can never list something the keyboard doesn't actually do.
import { REPLACEMENTS, type Trigger } from "./commands";
import { liveTriggers } from "./userCommands";

export interface DictionaryEntry {
  /** What you type, e.g. "int", "alpha", "->". */
  code: string;
  name: string;
  /** LaTeX to show (slots as \placeholder{}). */
  latex: string;
  /** What clicking inserts. */
  trigger: Trigger;
}

export interface DictionarySection {
  id: string;
  title: string;
  /** One line on how this group is typed. */
  hint: string;
  entries: DictionaryEntry[];
}

/** The section with the commands you made. */
export const OWN_SECTION = "yours";

const entry = (t: Trigger): DictionaryEntry => ({ code: t.trigger, name: t.name, latex: t.latex, trigger: t });

/** A replacement ("->" -> →) as an insertable entry. */
function replacementEntry(keys: string, latex: string): DictionaryEntry {
  const trigger: Trigger = {
    trigger: keys,
    name: latex,
    kind: "command",
    latex,
    slots: 0,
    tabOrder: [],
    priority: 0,
    auto: true,
    listed: false,
  };
  return { code: keys, name: `typed as ${keys}`, latex, trigger };
}

export function buildDictionary(triggers: readonly Trigger[] = liveTriggers(), replacements = REPLACEMENTS): DictionarySection[] {
  const byName = (a: DictionaryEntry, b: DictionaryEntry) => a.code.localeCompare(b.code);
  const commands = triggers.filter((t) => t.kind === "command" && !t.own);
  return [
    {
      // Always first, and there even when empty: the deck has the "new command" buttons in it.
      id: OWN_SECTION,
      title: "Your commands",
      hint: "Words that insert your own formulas.",
      entries: triggers.filter((t) => t.own).map(entry),
    },
    {
      id: "structures",
      title: "Structures",
      hint: "Type the code, then Tab or Space moves between the slots.",
      entries: commands.filter((t) => t.slots > 0).map(entry).sort(byName),
    },
    {
      id: "symbols",
      title: "Symbols",
      hint: "Type the code; it turns into the symbol.",
      entries: commands.filter((t) => t.slots === 0).map(entry).sort(byName),
    },
    {
      id: "greek",
      title: "Greek letters",
      hint: "Type the name. A capital first letter gives the capital.",
      entries: triggers.filter((t) => t.kind === "greek").map(entry),
    },
    {
      id: "functions",
      title: "Functions",
      hint: "Type the name; it's set upright automatically.",
      entries: triggers.filter((t) => t.kind === "function").map(entry).sort(byName),
    },
    {
      id: "shortcuts",
      title: "Shortcuts",
      hint: "Two keys that turn into one symbol as you type.",
      entries: Object.entries(replacements).map(([keys, latex]) => replacementEntry(keys, latex)),
    },
  ];
}

/** Keep the entries whose code or name contains `query` (case-insensitive). Empty sections drop out. */
export function searchDictionary(sections: DictionarySection[], query: string): DictionarySection[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  return sections
    .map((s) => ({
      ...s,
      entries: s.entries.filter((e) => e.code.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)),
    }))
    .filter((s) => s.entries.length > 0);
}
