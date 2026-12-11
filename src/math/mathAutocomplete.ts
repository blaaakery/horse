// Connects the autocomplete rules (autocomplete.ts) to a live MathLive field:
// reads the letters before the caret, shows the list, inserts structures.
import type { MathfieldElement } from "mathlive";
import { decide, functionAtEnd } from "./autocomplete";
import { TRIGGERS, type Trigger } from "./commands";

/** What the controller needs from the on-screen list (src/ui/SuggestionList.ts). */
export interface SuggestionView {
  /** `anchor` returns the box around the typed letters, re-read on scroll. */
  show(items: readonly Trigger[], selected: number, anchor: () => DOMRect, onPick: (index: number) => void): void;
  select(index: number): void;
  hide(): void;
}

/** The run of letters just before the caret, as MathLive offsets. */
interface Run {
  text: string;
  start: number;
  end: number;
}

const LETTER = /^[A-Za-z]$/;

export class MathAutocomplete {
  private items: Trigger[] = [];
  private selected = 0;
  private open = false;
  /** Start of the run the user pressed Esc on: those letters stay letters. */
  private dismissedAt: number | null = null;
  /**
   * A space was typed here. MathLive doesn't draw spaces, but they still
   * split runs, so `r theta` gives r·θ instead of the unknown word "rtheta".
   */
  private barrier = 0;
  /** True while we change the field ourselves, so our own edits don't re-trigger. */
  private busy = false;

  constructor(
    private readonly mf: MathfieldElement,
    private readonly view: SuggestionView,
    /** Called after an insert, so the document can save the new value. */
    private readonly onChange: () => void,
    private readonly triggers: readonly Trigger[] = TRIGGERS,
  ) {}

  get isOpen(): boolean {
    return this.open;
  }

  /** After every edit in the field: decide whether to list, insert or do nothing. */
  onInput(): void {
    if (this.busy) return;
    const run = this.readRun();
    if (this.dismissedAt !== null && (run.text === "" || run.start !== this.dismissedAt)) this.dismissedAt = null;

    const d = decide(run.text, this.triggers, {
      dismissed: this.dismissedAt === run.start,
      functionBefore: this.functionBefore(run.start),
    });

    if (d.kind === "list") {
      this.items = d.items;
      this.selected = 0;
      this.open = true;
      this.view.show(this.items, 0, () => this.runRect(), (i) => this.accept(i));
    } else {
      this.close();
      if (d.kind === "insert") {
        const from = run.end - d.length - (d.mergeBefore ? 1 : 0);
        this.replace(from, run.end, d.trigger);
      }
    }
  }

  /**
   * Keys while the list is open (MATH_INPUT.md rule 4). Returns true if the
   * key was used, so the caller stops MathLive from also handling it.
   */
  onKeyDown(e: KeyboardEvent): boolean {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    if (!this.open) {
      if (e.key === " ") this.barrier = this.mf.position;
      return false;
    }
    switch (e.key) {
      case "Tab":
        if (e.shiftKey) return false;
        this.accept(this.selected);
        return true;
      case "Enter":
        this.accept(this.selected);
        return true;
      case "ArrowDown":
      case "ArrowUp": {
        const n = this.items.length;
        this.selected = (this.selected + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
        this.view.select(this.selected);
        return true;
      }
      case "Escape":
        // Close the list and keep the letters as variables (D-006).
        this.dismissedAt = this.readRun().start;
        this.close();
        return true;
      default:
        if (e.key.length === 1 && !LETTER.test(e.key)) {
          // Any non-letter closes the list and keeps the letters. If they
          // spell a function (e.g. "log" then "("), it still goes upright.
          const run = this.readRun();
          this.close();
          const fn = functionAtEnd(run.text, this.triggers);
          if (fn) this.replace(run.end - fn.trigger.length, run.end, fn);
          if (e.key === " ") this.barrier = this.mf.position;
        }
        return false; // let MathLive type the key
    }
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.view.hide();
  }

  private accept(index: number): void {
    const t = this.items[index];
    const run = this.readRun();
    this.close();
    if (t) this.replace(run.start, run.end, t);
  }

  /** Replace offsets [from, to) with the trigger's structure; caret into its first slot. */
  private replace(from: number, to: number, t: Trigger): void {
    this.busy = true;
    try {
      this.mf.selection = { ranges: [[from, to]], direction: "forward" };
      this.mf.insert(t.latex, {
        insertionMode: "replaceSelection",
        selectionMode: t.slots > 0 ? "placeholder" : "after",
        format: "latex",
      });
      // MathLive selects the leftmost slot; slotOrder may start elsewhere (log).
      for (let i = 0; i < (t.tabOrder[0] ?? 0); i++) this.mf.executeCommand("moveToNextPlaceholder");
    } finally {
      this.busy = false;
    }
    this.barrier = 0;
    this.dismissedAt = null;
    this.onChange();
  }

  private readRun(): Run {
    const end = this.mf.position;
    if (this.barrier > end) this.barrier = 0;
    let start = end;
    let text = "";
    while (start > this.barrier) {
      const ch = this.mf.getValue(start - 1, start, "latex");
      if (!LETTER.test(ch)) break;
      text = ch + text;
      start--;
    }
    return { text, start, end };
  }

  /** "sin" if the item right before `offset` is the upright function \sin. */
  private functionBefore(offset: number): string | undefined {
    if (offset === 0) return undefined;
    const m = /^\\([a-z]+)$/.exec(this.mf.getValue(offset - 1, offset, "latex"));
    return m?.[1];
  }

  /** Screen box around the typed letters, for placing the list. */
  private runRect(): DOMRect {
    const run = this.readRun();
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (let k = run.start + 1; k <= run.end; k++) {
      const b = this.mf.getElementInfo(k)?.bounds;
      if (!b) continue;
      left = Math.min(left, b.left);
      top = Math.min(top, b.top);
      right = Math.max(right, b.right);
      bottom = Math.max(bottom, b.bottom);
    }
    return left === Infinity ? this.mf.getBoundingClientRect() : new DOMRect(left, top, right - left, bottom - top);
  }
}
