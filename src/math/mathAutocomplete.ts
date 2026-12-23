// Connects the autocomplete rules (autocomplete.ts) to a live MathLive field:
// reads the letters before the caret, shows the list, inserts structures.
import type { MathfieldElement } from "mathlive";
import { decide, functionAtEnd, replacementAt } from "./autocomplete";
import { mathSettings } from "./mathSettings";
import { noteRecentMath } from "./recentMath";
import { REPLACEMENTS, type Trigger } from "./commands";
import type { MathSlots } from "./mathSlots";
import { liveTriggers } from "./userCommands";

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

/** Enough to put typed letters back if ⌘Z comes right after we replaced them. */
interface Restore {
  /** The field's LaTeX with the letters still there. */
  before: string;
  /** The field's LaTeX right after our insert. */
  after: string;
  /** Where the letters started and ended. */
  start: number;
  end: number;
}

/** The longest replacement key ("->" is 2), so we know how far back to look. */
const LONGEST_KEY = Math.max(...Object.keys(REPLACEMENTS).map((k) => k.length));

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
  /** Set after we turn letters into a command, until the next real edit. */
  private restore: Restore | null = null;
  /**
   * A Greek letter we just inserted from letters (x, i -> ξ). If more letters
   * follow and the whole run now spells something else (x, i, n, t -> x∫), we
   * take the Greek letter back. See retro().
   */
  private auto: { letters: string; trigger: Trigger; start: number; end: number } | null = null;

  constructor(
    private readonly mf: MathfieldElement,
    private readonly view: SuggestionView,
    /** Called after an insert, so the document can save the new value. */
    private readonly onChange: () => void,
    /** Tracks the slots of what we insert, for Tab. */
    private readonly slots: MathSlots,
    /** Asked on each key, so a command you just made works in fields that are already open. */
    private readonly allTriggers: () => readonly Trigger[] = liveTriggers,
    private readonly replacements: Readonly<Record<string, string>> = REPLACEMENTS,
  ) {
    this.seen = mf.value;
  }

  /** The field's value the last time we looked at it (see flush). */
  private seen: string;

  /** The words that count right now: function names drop out when the Math panel turns them off. */
  private get triggers(): readonly Trigger[] {
    const all = this.allTriggers();
    return mathSettings().uprightFunctions ? all : all.filter((t) => t.kind !== "function");
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** After every edit in the field: decide whether to list, insert or do nothing. */
  onInput(e?: InputEvent): void {
    this.handle(e);
    this.seen = this.mf.value;
  }

  /**
   * Catch up on letters MathLive hasn't reported yet. It sends its `input`
   * event a moment after the key, so a fast `int` + Tab reached us before the
   * ∫ existed, and Tab then jumped out of the formula. Called at the start of
   * every key; does nothing when we're already up to date.
   */
  flush(): void {
    if (!this.busy && this.mf.value !== this.seen) this.onInput();
  }

  /** The value was set from outside (undo of the document, reload): not typing, so don't act on it. */
  markSeen(): void {
    this.seen = this.mf.value;
  }

  private handle(e?: InputEvent): void {
    if (this.busy) return;
    const type = e?.inputType;

    if (type === "historyUndo" || type === "historyRedo") {
      this.auto = null;
      this.close();
      this.slots.reset();
      // ⌘Z right after an auto-insert or replacement: bring back what was
      // typed (D-006/D-009). MathLive's own undo would drop it entirely.
      if (type === "historyUndo" && this.restore) {
        const r = this.restore;
        this.restore = null;
        this.mf.setValue(r.before, { silenceNotifications: true });
        this.slots.reset();
        this.mf.position = r.end;
        this.dismissedAt = r.start;
        this.onChange();
        return;
      }
      // Never turn letters into a command because of undo or redo.
      this.dismissedAt = this.readRun().start;
      return;
    }
    // MathLive reports our own insert a moment later; anything else is a new
    // edit, after which ⌘Z means ordinary undo again.
    if (this.restore && this.mf.value !== this.restore.after) this.restore = null;

    // Math panel ▸ Autocomplete commands off: letters stay letters (replacements like * -> · still work).
    if (!mathSettings().autocomplete) {
      this.close();
      this.applyReplacement();
      return;
    }
    if (this.retro()) return;
    if (this.applyReplacement()) return;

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
        const after = d.after ?? "";
        const from = run.end - after.length - d.length - (d.mergeBefore ? 1 : 0);
        this.replace(from, run.end, d.trigger, after);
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

  /** Insert `t` at the caret (or over the selection), with its slots tracked like a typed command. */
  insertAtCaret(t: Trigger): void {
    this.close();
    const [a, b] = this.mf.selection.ranges[0] ?? [this.mf.position, this.mf.position];
    this.replace(Math.min(a, b), Math.max(a, b), t);
  }

  private accept(index: number): void {
    const t = this.items[index];
    const run = this.readRun();
    this.close();
    if (t) this.replace(run.start, run.end, t);
  }

  /** `*` -> ·, `->` -> →… right as the last key of the pair is typed. */
  private applyReplacement(): boolean {
    const end = this.mf.position;
    const before: string[] = [];
    for (let k = Math.max(0, end - LONGEST_KEY); k < end; k++) before.push(this.mf.getValue(k, k + 1, "latex"));
    const r = replacementAt(before, this.replacements);
    if (!r) return false;
    this.close();
    const valueBefore = this.mf.value;
    this.busy = true;
    try {
      this.slots.ownEdit(end, () => {
        this.mf.selection = { ranges: [[end - r.length, end]], direction: "forward" };
        this.mf.insert(r.latex, { insertionMode: "replaceSelection", selectionMode: "after", format: "latex" });
      });
    } finally {
      this.busy = false;
    }
    // ⌘Z right after gives back the typed `*`, for f*g or z^*.
    this.restore = { before: valueBefore, after: this.mf.value, start: end - r.length, end };
    this.onChange();
    return true;
  }

  /**
   * A Greek letter was made from letters, and more letters followed
   * straight after. If the letters together now spell a command at their end,
   * the Greek letter was a false alarm: `x`+`int` passes through "xi" on the
   * way. Rebuild as x, then the command. Returns true if it did.
   */
  private retro(): boolean {
    const a = this.auto;
    if (!a) return false;
    const pos = this.mf.position;
    // pos === a.end is MathLive reporting our own insert a moment late: keep waiting.
    if (pos === a.end) return false;
    if (pos < a.end || pos - a.end > 8) {
      this.auto = null;
      return false;
    }
    let typed = "";
    for (let k = a.end; k < pos; k++) {
      const atom = this.mf.getValue(k, k + 1, "latex");
      if (!LETTER.test(atom)) {
        this.auto = null;
        return false;
      }
      typed += atom;
    }
    const combined = a.letters + typed;
    const d = decide(combined, this.triggers);
    if (d.kind !== "insert" || d.mergeBefore || d.after || d.trigger.trigger === a.trigger.trigger) return false;
    this.close();
    this.replace(a.start, pos, d.trigger, "", combined.slice(0, combined.length - d.length));
    return true;
  }

  /**
   * Replace offsets [from, to) with the trigger's structure; caret into its first slot.
   * `after`: plain letters that follow the inserted symbol (Greek only, no slots).
   * `lead`: plain letters kept in front of it (x before the ∫ in "xint").
   */
  private replace(from: number, to: number, t: Trigger, after = "", lead = ""): void {
    const before = this.mf.value;
    const letters = this.mf.getValue(from, to, "latex");
    this.busy = true;
    try {
      const d = this.slots.ownEdit(to, () => {
        this.mf.selection = { ranges: [[from, to]], direction: "forward" };
        this.mf.insert(lead + t.latex + after, {
          insertionMode: "replaceSelection",
          selectionMode: t.slots > 0 ? "placeholder" : "after",
          format: "latex",
        });
      });
      // The structure now fills from `from` to `to + d`. Tracking it puts the
      // caret in its first slot by slotOrder (log starts in the argument).
      if (t.slots > 0) this.slots.add(t, from + lead.length, to + d);
    } finally {
      this.busy = false;
    }
    this.barrier = 0;
    this.dismissedAt = null;
    this.restore = { before, after: this.mf.value, start: from, end: to };
    if (t.kind !== "function") noteRecentMath(t.trigger);
    this.auto =
      t.kind === "greek" && !after && !lead ? { letters, trigger: t, start: from, end: this.mf.position } : null;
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
