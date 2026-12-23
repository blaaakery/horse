// Loads spec/commands.json into one table of triggers for autocomplete.
// CLAUDE.md: every command lives in that JSON, never hard-coded here.
import spec from "../../spec/commands.json";

export type TriggerKind = "command" | "greek" | "function";

export interface Trigger {
  /** The word typed in Math Mode, e.g. "int", "alpha", "sin". */
  trigger: string;
  /** Shown in the suggestion list, e.g. "Integral". */
  name: string;
  kind: TriggerKind;
  /** MathLive LaTeX to insert. Slots are \placeholder{}. */
  latex: string;
  /** Number of slots (0 for symbols like α or ∞). */
  slots: number;
  /**
   * The order Tab visits the slots, as indexes of the placeholders from left
   * to right on screen. From the JSON's slotOrder: for log (\log_{#0}#1,
   * slotOrder [1, 0]) it's [1, 0], so the argument comes before the base.
   */
  tabOrder: number[];
  /** Higher ranks first in the list. */
  priority: number;
  /**
   * The JSON's `auto` flag. Since D-009 every trigger inserts as soon as its
   * whole word is typed and nothing longer starts with it, so this is kept
   * only as data; autocomplete.ts doesn't need it.
   */
  auto: boolean;
  /** Shown in the suggestion list. Function names never are. */
  listed: boolean;
  /** One you made yourself (userCommands.ts), not from the JSON. */
  own?: boolean;
}

interface CommandSpec {
  trigger: string;
  name: string;
  latex: string;
  slots: string[];
  slotOrder: number[];
  priority?: number;
  auto?: boolean;
}

export interface CommandsSpec {
  commands: CommandSpec[];
  greek: { letters: string[]; capitals: string[] };
  functions: { names: string[] };
  replacements: Record<string, string>;
}

/** Greek letters have no priority in the JSON; they rank after commands. */
const GREEK_PRIORITY = 1;

/** "\int_{#0}^{#1}" -> "\int_{\placeholder{}}^{\placeholder{}}" */
export function toMathLiveLatex(template: string): string {
  return template.replace(/#\d+/g, "\\placeholder{}");
}

/**
 * slotOrder names slots by their #n number; MathLive knows placeholders by
 * their left-to-right position. Convert: for each slot in slotOrder, where
 * does its #n appear on screen?
 */
function tabOrder(c: CommandSpec): number[] {
  const onScreen = [...c.latex.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
  return c.slotOrder.map((slot) => onScreen.indexOf(slot));
}

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

export function buildTriggers(s: CommandsSpec = spec as CommandsSpec): Trigger[] {
  const out: Trigger[] = [];
  for (const c of s.commands) {
    out.push({
      trigger: c.trigger,
      name: c.name,
      kind: "command",
      latex: toMathLiveLatex(c.latex),
      slots: c.slots.length,
      tabOrder: tabOrder(c),
      priority: c.priority ?? 0,
      auto: c.auto === true,
      listed: true,
    });
  }
  for (const g of [...s.greek.letters, ...s.greek.capitals]) {
    out.push({
      trigger: g,
      name: g === g.toLowerCase() ? capitalize(g) : `Capital ${g}`,
      kind: "greek",
      latex: `\\${g}`,
      slots: 0,
      tabOrder: [],
      priority: GREEK_PRIORITY,
      auto: true,
      listed: true,
    });
  }
  for (const f of s.functions.names) {
    out.push({
      trigger: f,
      name: f,
      kind: "function",
      latex: `\\${f}`,
      slots: 0,
      tabOrder: [],
      priority: 0,
      auto: true,
      listed: false,
    });
  }
  return out;
}

/** The built-in words, built once: the JSON doesn't change while the app runs. With yours added: liveTriggers() in userCommands.ts. */
export const TRIGGERS: readonly Trigger[] = buildTriggers();

/** `*` -> \cdot and friends, from the JSON (minus its "$comment"). */
export function buildReplacements(s: CommandsSpec = spec as CommandsSpec): Record<string, string> {
  return Object.fromEntries(Object.entries(s.replacements).filter(([k]) => !k.startsWith("$")));
}

export const REPLACEMENTS: Readonly<Record<string, string>> = buildReplacements();
