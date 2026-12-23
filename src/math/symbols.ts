// The note's symbols: what each letter means, and its value if it has one
// ("G, gravitational constant, 6.674e-11, N m^2/kg^2"). The structure pane
// lists letters that aren't here yet, and the scratch pane uses the values.
//
// They belong to the note, so they're saved in it (symbols.json inside the
// .horse zip). There is one open note, so there is one store.
import { strFromU8, strToU8 } from "fflate";

export interface NoteSymbol {
  /**
   * The name formulas use, as src/graph/evaluate.ts spells it: "G", "theta",
   * "v_0", "x_max" (a subscript is part of the name).
   */
  name: string;
  /** How it's written, for showing it: "G", "\\theta", "v_0", "x_{max}". */
  latex: string;
  /** In words: "gravitational constant". */
  meaning: string;
  /** Its number, or null if it's only a name (a variable). */
  value: number | null;
  /** The unit as typed, e.g. "m/s^2". "" if none. */
  unit: string;
}

export const SYMBOLS_FILE = "symbols.json";

export class SymbolStore {
  private symbols: readonly NoteSymbol[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly editListeners = new Set<() => void>();

  getSnapshot = (): readonly NoteSymbol[] => this.symbols;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** Only changes you make, not loading a note: these mark the note as changed. */
  onEdit = (listener: () => void): (() => void) => {
    this.editListeners.add(listener);
    return () => this.editListeners.delete(listener);
  };

  find(name: string): NoteSymbol | undefined {
    return this.symbols.find((s) => s.name === name);
  }

  /** Add a symbol, or replace the one with the same name. */
  put(symbol: NoteSymbol): void {
    const at = this.symbols.findIndex((s) => s.name === symbol.name);
    this.set(at < 0 ? [...this.symbols, symbol] : this.symbols.map((s, i) => (i === at ? symbol : s)));
    this.editListeners.forEach((l) => l());
  }

  remove(name: string): void {
    if (!this.find(name)) return;
    this.set(this.symbols.filter((s) => s.name !== name));
    this.editListeners.forEach((l) => l());
  }

  /** Read them out of a note that was just opened (none if it has no symbols file). */
  load(extras: Readonly<Record<string, Uint8Array>>): void {
    this.set(parse(extras[SYMBOLS_FILE]));
  }

  /** What to put in the note's zip: `null` means "leave the file out". */
  toFile(): Uint8Array | null {
    return this.symbols.length === 0 ? null : strToU8(JSON.stringify(this.symbols, null, 2));
  }

  private set(next: readonly NoteSymbol[]): void {
    this.symbols = next;
    this.listeners.forEach((l) => l());
  }
}

/** Forgiving, like the rest of the file reader: a damaged entry is skipped, not a reason to refuse the note. */
function parse(bytes: Uint8Array | undefined): NoteSymbol[] {
  if (!bytes) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(bytes));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((r: unknown) => {
    const o = (typeof r === "object" && r !== null ? r : {}) as Partial<Record<keyof NoteSymbol, unknown>>;
    if (typeof o.name !== "string" || o.name === "" || seen.has(o.name)) return [];
    seen.add(o.name);
    return [
      {
        name: o.name,
        latex: typeof o.latex === "string" ? o.latex : o.name,
        meaning: typeof o.meaning === "string" ? o.meaning : "",
        value: typeof o.value === "number" && Number.isFinite(o.value) ? o.value : null,
        unit: typeof o.unit === "string" ? o.unit : "",
      },
    ];
  });
}

/** The open note's symbols. */
export const noteSymbols = new SymbolStore();
