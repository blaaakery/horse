// Connects the slot rules (slots.ts) to a live MathLive field: remembers
// where each inserted structure's slots are, keeps that up to date as you
// type, and moves the caret on Tab / Shift-Tab.
//
// Why not MathLive's own Tab? It jumps to the next empty box anywhere in the
// formula, and leaves the field when there is none. MATH_INPUT.md wants Tab
// from a structure's last slot to land right after that structure, and Tab
// order to follow the JSON's slotOrder (log: argument before base).
import type { MathfieldElement } from "mathlive";
import type { Trigger } from "./commands";
import { PLACEHOLDER, buildStructure, innermost, inside, shiftStructure, tabMove, type Item, type Span, type Structure } from "./slots";

/** The `unit` / `text` commands are an invisible-bracket group; this is how to spot one. */
const UPRIGHT_OPEN = "\\left.";
const UPRIGHT_CLOSE = "\\right.";

export class MathSlots {
  private structures: Structure[] = [];
  /**
   * Where the edit MathLive is about to make happens, and the item count
   * before it. `fromKey`: taken on keydown, so the `beforeinput` that the
   * same keystroke sends belongs to it.
   */
  private pending: { at: number; last: number; fromKey: boolean } | null = null;
  /** True during our own edits, which we account for ourselves. */
  private busy = false;
  /** The value right after restyle() last ran, so its own change isn't styled again. */
  private styled = "";

  constructor(private readonly mf: MathfieldElement) {}

  /**
   * Keydown, before MathLive acts on the key. This is the reliable moment:
   * typing over a selected empty slot first deletes the box *without* any
   * event, so by `beforeinput` the count has already changed.
   */
  beforeKey(): void {
    if (this.busy) return;
    this.settle();
    this.pending = { at: this.mf.position, last: this.mf.lastOffset, fromKey: true };
  }

  /**
   * MathLive's `beforeinput`, sent right before every change. After a
   * keydown it belongs to that key; otherwise (input methods, dictation)
   * it starts a new edit at the caret.
   */
  beforeEdit(): void {
    if (this.busy) return;
    if (this.pending?.fromKey) {
      this.pending.fromKey = false;
      return;
    }
    this.settle();
    this.pending = { at: this.mf.position, last: this.mf.lastOffset, fromKey: false };
  }

  /** Run one of our own edits (autocomplete insert, `*` -> ·) at caret `at`, keeping slots in place. */
  ownEdit(at: number, edit: () => void): number {
    this.settle();
    const last = this.mf.lastOffset;
    this.busy = true;
    try {
      edit();
    } finally {
      this.busy = false;
    }
    const d = this.mf.lastOffset - last;
    this.shift(at, d);
    return d;
  }

  /** Start tracking a structure just inserted between `from` and `end`; caret into its first slot. */
  add(t: Trigger, from: number, end: number): void {
    const depth = this.item(from)?.depth ?? 0;
    const s = buildStructure((k) => this.item(k), from, end, t.tabOrder, depth);
    if (!s) return; // not what we expected: MathLive's own placement and Tab stay
    this.structures.push(s);
    this.goTo(s, 0);
  }

  /**
   * Keep the inside of every `unit` / `text` group upright (D-015). MathLive
   * types new letters in italic, so after each edit this sets them right.
   * Those groups are the invisible-bracket ones (\left. ... \right.), found
   * by scanning the formula, so it works for groups typed earlier, reloaded,
   * or entered again with the arrow keys: no state to go stale. The style is a
   * font attribute, so no offsets change.
   */
  restyle(): void {
    if (this.busy) return;
    const value = this.mf.value;
    if (value === this.styled) return; // our own change coming back as an input event
    if (!value.includes(UPRIGHT_OPEN)) {
      this.styled = value;
      return;
    }
    const groups: [number, number][] = [];
    for (let k = 1; k <= this.mf.lastOffset; k++) {
      const info = this.mf.getElementInfo(k);
      if (!info || !info.latex?.startsWith(UPRIGHT_OPEN) || !info.latex.endsWith(UPRIGHT_CLOSE)) continue;
      // The text is every deeper item just before the bracket item itself.
      let j = k - 1;
      while (j >= 1 && (this.mf.getElementInfo(j)?.depth ?? 0) > (info.depth ?? 0)) j--;
      if (j + 1 <= k - 1) groups.push([j + 1, k - 1]);
    }
    this.busy = true;
    try {
      for (const range of groups) this.mf.applyStyle({ variantStyle: "up" }, { operation: "set", range });
    } finally {
      this.busy = false;
    }
    this.styled = this.mf.value;
  }

  /** Tab (1) or Shift-Tab (-1). Returns false if MathLive should handle the key. */
  tab(dir: 1 | -1): boolean {
    this.settle();
    const p = this.mf.position;
    const move = tabMove(this.structures, p, this.item(p)?.depth ?? 0, dir);
    switch (move.kind) {
      case "slot":
        this.goTo(move.structure, move.step);
        return true;
      case "leave":
        this.mf.position = move.to;
        this.structures = this.structures.filter((s) => s !== move.structure);
        return true;
      case "nested":
        this.mf.executeCommand(dir > 0 ? "moveAfterParent" : "moveBeforeParent");
        return true;
      case "none":
        return false;
    }
  }

  /**
   * The tracked slot the caret at `p` is directly in. Only looks: an edit still
   * under way is worked in without settling it, since its key may not be done.
   */
  slotAt(p: number): Span | null {
    const edit = this.pending;
    const d = edit ? this.mf.lastOffset - edit.last : 0;
    const now = edit && d !== 0 ? this.structures.map((s) => shiftStructure(s, edit.at, d)) : this.structures;
    const s = innermost(now, p);
    const i = s ? s.slots.findIndex((x) => inside(x, p)) : -1;
    return s && i >= 0 && s.depths[i] === (this.item(p)?.depth ?? 0) ? s.slots[i]! : null;
  }

  /** Forget everything: after undo, or when the field's value is replaced from outside. */
  reset(): void {
    this.structures = [];
    this.pending = null;
  }

  private settle(): void {
    const p = this.pending;
    this.pending = null;
    if (p) this.shift(p.at, this.mf.lastOffset - p.last);
  }

  private shift(at: number, d: number): void {
    if (d !== 0) this.structures = this.structures.map((s) => shiftStructure(s, at, d));
    // Drop anything that no longer fits the field (e.g. deleted wholesale).
    const last = this.mf.lastOffset;
    this.structures = this.structures.filter((s) => s.span.a >= 0 && s.span.b <= last && s.span.a < s.span.b);
  }

  /** Put the caret in Tab step `step`: select the box if it's empty, else go to the end of what's there. */
  private goTo(s: Structure, step: number): void {
    const slot = s.slots[s.tabOrder[step]];
    s.step = step;
    if (this.item(slot.b)?.latex === PLACEHOLDER) {
      this.mf.selection = { ranges: [[slot.b - 1, slot.b]], direction: "forward" };
    } else {
      this.mf.position = slot.b;
    }
  }

  private item(k: number): Item | undefined {
    return this.mf.getElementInfo(k);
  }
}
