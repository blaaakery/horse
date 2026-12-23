// Your own math commands ("kepler" -> T² = 4π²a³/GM), and the live set of
// words Math Mode knows: horse's own, from spec/commands.json, plus yours.
//
// Why a store and not a constant: you can add a command while formulas are
// open. Everything that needs the words (autocomplete, the dictionary, the
// recent list, equation search) asks liveTriggers() each time it's used, so a
// new command works in the very next formula, with nothing to rebuild.
//
// They belong to the app, not to a note (localStorage, like the settings in
// src/app/prefs.ts). A note only ever holds the LaTeX a command put there, so
// it opens the same on a Mac without your commands.
import { browserStorage, type ThemeStorage } from "../theme/theme";
import { TRIGGERS, type Trigger } from "./commands";
import { PLACEHOLDER } from "./slots";

export interface UserCommand {
  /** The word you type: letters only, 2 or more. */
  code: string;
  /** Shown in the suggestion list. */
  name: string;
  /** What it inserts. Empty slots are \placeholder{}, visited left to right. */
  latex: string;
}

const STORAGE_KEY = "horse.commands";
export const MIN_CODE = 2;
export const MAX_CODE = 24;
/** Above every built-in (they go up to 10): you made it because you use it. */
const PRIORITY = 20;

const CODE = new RegExp(`^[A-Za-z]{${MIN_CODE},${MAX_CODE}}$`);

export const countSlots = (latex: string): number => latex.split(PLACEHOLDER).length - 1;

/** The command as autocomplete sees it: exactly like one from the JSON. */
export function toTrigger(c: UserCommand): Trigger {
  const slots = countSlots(c.latex);
  return {
    trigger: c.code,
    name: c.name,
    kind: "command",
    latex: c.latex,
    slots,
    tabOrder: Array.from({ length: slots }, (_, i) => i),
    priority: PRIORITY,
    auto: false,
    listed: true,
    own: true,
  };
}

/** Read the saved list. Anything damaged is skipped, so one bad entry can't take the others with it. */
export function parseUserCommands(text: string | null | undefined): UserCommand[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((r: unknown) => {
    const { code, name, latex } = (typeof r === "object" && r !== null ? r : {}) as Partial<Record<keyof UserCommand, unknown>>;
    if (typeof code !== "string" || !CODE.test(code) || seen.has(code)) return [];
    if (typeof latex !== "string" || latex.trim() === "") return [];
    seen.add(code);
    return [{ code, latex, name: typeof name === "string" && name.trim() !== "" ? name : code }];
  });
}

export class UserCommandStore {
  private commands: readonly UserCommand[];
  private triggers: readonly Trigger[] = TRIGGERS;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: ThemeStorage | undefined) {
    let saved: string | null | undefined = null;
    try {
      saved = storage?.getItem(STORAGE_KEY);
    } catch {
      // Storage can be blocked. You start with none, and new ones last for this session.
    }
    this.commands = parseUserCommands(saved);
    this.build();
  }

  getSnapshot = (): readonly UserCommand[] => this.commands;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Every word that counts right now: yours and the built-in ones. The same array until something changes. */
  getTriggers = (): readonly Trigger[] => this.triggers;

  /** Add a command at the end, or put it in the place of the one called `replacing`. */
  put(command: UserCommand, replacing?: string): void {
    const at = this.commands.findIndex((c) => c.code === (replacing ?? command.code));
    this.set(at < 0 ? [...this.commands, command] : this.commands.map((c, i) => (i === at ? command : c)));
  }

  /** Take a command out. Returns where it was, for insertAt (undo). */
  remove(code: string): number {
    const at = this.commands.findIndex((c) => c.code === code);
    if (at >= 0) this.set(this.commands.filter((_, i) => i !== at));
    return at;
  }

  /** Put a removed command back where it was. */
  insertAt(index: number, command: UserCommand): void {
    if (this.commands.some((c) => c.code === command.code)) return;
    this.set([...this.commands.slice(0, index), command, ...this.commands.slice(index)]);
  }

  private set(next: readonly UserCommand[]): void {
    this.commands = next;
    this.build();
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Not saving is fine; it still works for this session.
    }
    this.listeners.forEach((l) => l());
  }

  private build(): void {
    this.triggers = this.commands.length === 0 ? TRIGGERS : [...this.commands.map(toTrigger), ...TRIGGERS];
  }
}

export const userCommands = new UserCommandStore(browserStorage());

/** Every word Math Mode knows right now. Ask each time; don't keep the array. */
export const liveTriggers = (): readonly Trigger[] => userCommands.getTriggers();

/** What to say about a code while it's being typed. */
export interface CodeCheck {
  /** It can't be used, and why. Null when it can. */
  problem: string | null;
  /** It can be used, but it changes how something else behaves. */
  warning: string | null;
}

/**
 * Check a code against every word there is. `others` leaves out the command
 * being edited, so keeping its own code is fine.
 *
 * The warning is about D-009: a word inserts at once only if nothing longer
 * starts with it. So "integral" makes "int" stop and wait for Tab, and a code
 * like "in" will itself wait because of "int". Neither is wrong, but it would
 * be a mystery later, so it's said now.
 */
export function checkCode(code: string, others: readonly Trigger[]): CodeCheck {
  const stop = (problem: string): CodeCheck => ({ problem, warning: null });
  if (/[^A-Za-z]/.test(code)) return stop("Letters only: no numbers, spaces or signs.");
  if (code.length < MIN_CODE) return stop("Use 2 letters or more.");
  if (code.length > MAX_CODE) return stop(`Keep it to ${MAX_CODE} letters or fewer.`);
  const taken = others.find((t) => t.trigger === code);
  if (taken) return stop(taken.own ? `You already have “${code}”.` : `“${code}” is already built in. Try another word.`);

  const startsWith = (long: string, short: string) => long !== short && long.startsWith(short);
  // Words that insert at once today and would stop doing that. Function names
  // (sin, log) are set upright either way, so they're left out.
  const willWait = others
    .filter((t) => t.kind !== "function" && startsWith(code, t.trigger) && !others.some((o) => startsWith(o.trigger, t.trigger)))
    .map((t) => t.trigger);
  if (willWait.length > 0) {
    return warn(`${quoteList(willWait)} will now wait for Tab, because “${code}” starts with it.`);
  }
  const longer = [...new Set(others.filter((t) => startsWith(t.trigger, code)).map((t) => t.trigger))];
  if (longer.length > 0) {
    const start = longer.length === 1 ? "starts" : "start";
    return warn(`“${code}” will wait for Tab, because ${quoteList(longer.slice(0, 2))} ${start} with it.`);
  }
  // A two-letter word is also two variables multiplied (GM, ke).
  if (code.length === MIN_CODE) return warn(`Short word: typing “${code}” in a formula will always insert this.`);
  return { problem: null, warning: null };
}

const warn = (warning: string): CodeCheck => ({ problem: null, warning });

const quoteList = (words: readonly string[]): string => [...new Set(words)].map((w) => `“${w}”`).join(" and ");
