// What the structure pane calls things. The names and slot names come from
// spec/commands.json (CLAUDE.md: commands live there); this file only finds
// the command a MathLive item belongs to, by the way its LaTeX begins.
import spec from "../../spec/commands.json";

export interface StructureName {
  trigger: string;
  name: string;
  /** Slot names, left to right on screen. */
  slots: string[];
}

/** "\int_{r_1}^{r_2}" -> "int", "\sqrt[3]{x}" -> "sqrt[", "\left\lVert v\right\rVert" -> "left\lVert". */
export function headOf(latex: string): string {
  const m = /^\\(left\\lVert|left\\\||left\||left\.|left[([{]|begin\{[a-zA-Z*]+\}|sqrt\[|[A-Za-z]+)/.exec(latex);
  return m?.[1] ?? "";
}

/** Shorter words than the suggestion list uses, so the tree stays narrow. */
const SHORTER: Record<string, string> = {
  "square root": "root",
  "nth root": "root",
  logarithm: "log",
  "binomial coefficient": "binomial",
  "matrix 2×2": "matrix",
};

function build(): Map<string, StructureName> {
  const out = new Map<string, StructureName>();
  for (const c of spec.commands) {
    if (c.slots.length === 0) continue;
    const head = headOf(c.latex.replace(/#\d+/g, "x"));
    // The first command with a head wins: frac before deriv, unit before text.
    if (!head || out.has(head)) continue;
    const name = c.name.replace(/\s*\(.*\)$/, "").toLowerCase();
    // #0, #1 number the slots in the JSON's order; put the names in screen order.
    const slots = [...c.latex.matchAll(/#(\d+)/g)].map((m) => c.slots[Number(m[1])] ?? "");
    out.set(head, { trigger: c.trigger, name: SHORTER[name] ?? name, slots });
  }
  return out;
}

const BY_HEAD = build();

export function structureName(head: string): StructureName | undefined {
  return BY_HEAD.get(head);
}

/** A command by the word you type, for heads shared by two (frac and deriv). */
export function commandByTrigger(trigger: string): StructureName | undefined {
  const c = spec.commands.find((x) => x.trigger === trigger);
  return c && { trigger, name: c.name.toLowerCase(), slots: c.slots };
}
