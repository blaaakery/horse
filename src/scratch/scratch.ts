// The scratch pane's lines, outside React so the page can send formulas to it
// and they survive hiding the pane or opening another note. Never saved.
import { noteSymbols, type SymbolStore } from "../math/symbols";
import { Sheet, type Result } from "./sheet";

export interface Line {
  id: number;
  latex: string;
  /** Came from the page: an equation there is read for its right side. */
  fromPage: boolean;
  /** You pressed Return on it (only then are its problems shown). */
  entered: boolean;
  /** The answer as last worked out, and what it was worked out from. */
  shown: { latex: string; result: Result } | null;
}

export interface ScratchState {
  lines: readonly Line[];
  /** Ask the pane to put the keyboard in a line (`focus`) or just scroll to it. */
  request: { id: number; focus: boolean; at: "start" | "end"; n: number } | null;
  /** Lines taken away by "clear", for "undo". */
  cleared: readonly Line[] | null;
}

export class ScratchStore {
  private nextId = 1;
  private requests = 0;
  private state: ScratchState;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly symbols: SymbolStore) {
    this.state = { lines: [this.blank()], request: null, cleared: null };
    symbols.subscribe(() => this.commit(this.state.lines));
  }

  getSnapshot = (): ScratchState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The sheet as it stands above line `index`, for a preview of that line. */
  sheetAbove(index: number): Sheet {
    const sheet = new Sheet(this.symbols.getSnapshot());
    this.state.lines.slice(0, index).forEach((l) => sheet.run(l.latex, l.fromPage));
    return sheet;
  }

  setLatex(id: number, latex: string): void {
    if (this.state.lines.find((l) => l.id === id)?.latex === latex) return;
    this.update({ lines: this.state.lines.map((l) => (l.id === id ? { ...l, latex } : l)), cleared: null });
  }

  /** Return: work everything out, and go to the next line (making one at the end). */
  enter(id: number): void {
    let lines = this.state.lines;
    const at = lines.findIndex((l) => l.id === id);
    if (at < 0) return;
    lines = lines.map((l, i) => (i === at ? { ...l, entered: true } : l));
    if (at === lines.length - 1) {
      if (lines[at]!.latex.trim() === "") return;
      lines = [...lines, this.blank()];
    }
    this.commit(lines);
    this.focus(lines[at + 1]!.id, "end");
  }

  /** Take a line away and go to the one above. The last one is only emptied. */
  remove(id: number): void {
    const at = this.state.lines.findIndex((l) => l.id === id);
    if (at < 0 || this.state.lines.length === 1) return;
    const lines = this.state.lines.filter((l) => l.id !== id);
    this.commit(lines);
    this.focus(lines[Math.max(0, at - 1)]!.id, "end");
  }

  /** ↑ / ↓ between lines. False at the top or bottom. */
  move(id: number, way: 1 | -1): boolean {
    const next = this.state.lines[this.state.lines.findIndex((l) => l.id === id) + way];
    if (!next) return false;
    this.focus(next.id, way > 0 ? "start" : "end");
    return true;
  }

  /** A formula from the page: a new line above the empty one, worked out, scrolled to. */
  send(latex: string): void {
    const lines = [...this.state.lines];
    const last = lines[lines.length - 1]!;
    const tail = last.latex.trim() === "" ? lines.pop()! : this.blank();
    const line: Line = { ...this.blank(), latex, fromPage: true, entered: true };
    this.commit([...lines, line, tail]);
    this.ask(line.id, false, "end");
  }

  clear(): void {
    const old = this.state.lines;
    const line = this.blank();
    this.update({ lines: [line], cleared: old });
    this.focus(line.id, "end");
  }

  undoClear(): void {
    if (this.state.cleared) this.update({ lines: this.state.cleared, cleared: null });
  }

  focus(id: number, at: "start" | "end"): void {
    this.ask(id, true, at);
  }

  private ask(id: number, focus: boolean, at: "start" | "end"): void {
    this.update({ request: { id, focus, at, n: ++this.requests } });
  }

  private blank(): Line {
    return { id: this.nextId++, latex: "", fromPage: false, entered: false, shown: null };
  }

  /** Work the whole sheet out, top to bottom. */
  private commit(lines: readonly Line[]): void {
    const sheet = new Sheet(this.symbols.getSnapshot());
    this.update({
      lines: lines.map((l) => {
        const result = sheet.run(l.latex, l.fromPage);
        const hide = result.kind === "error" && !l.entered;
        return { ...l, shown: hide ? null : { latex: l.latex, result } };
      }),
      cleared: null,
    });
  }

  private update(part: Partial<ScratchState>): void {
    this.state = { ...this.state, ...part };
    this.listeners.forEach((l) => l());
  }
}

export const scratch = new ScratchStore(noteSymbols);

/** Math ▸ Work Out in Scratch: add a formula from the page as a new line and work it out. */
export function sendToScratch(latex: string): void {
  scratch.send(latex);
}
