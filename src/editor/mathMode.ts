// Text Mode vs Math Mode (ARCHITECTURE.md: "Modes").
//
// The mode is "math" exactly when a math field has the keyboard focus. That
// single fact is what the status bar, the toolbar button and the field
// shading all show, so they can never disagree.
//
// This is a tiny observable store (not React state) because it's written by
// ProseMirror node views, which live outside React.

import type { Trigger } from "../math/commands";
import type { MathfieldElement } from "../math/mathlive";

export type Mode = "text" | "math";
export type LeaveDirection = "forward" | "backward";

/** What the store needs from the math field that currently has focus. */
export interface ActiveMathField {
  /** A formula in the note, or a line in the scratch pane. */
  readonly kind: "inline" | "display" | "scratch";
  /** The live field, for reading the caret (the structure pane). Change the formula through the methods below. */
  readonly mf: MathfieldElement;
  /** Where the formula is in the note; undefined for a scratch line. */
  pos(): number | undefined;
  /** Leave the field; the caret goes after it ("forward") or before it. */
  leave(direction: LeaveDirection): void;
  /** Run an editing command inside the field (used by the Edit menu). */
  command(name: "undo" | "redo"): void;
  /** Insert a command or symbol at the caret, as if its word had been typed (the Math deck's dictionary). */
  insert(trigger: Trigger): void;
  /** The field's whole formula as LaTeX (Math ▸ Copy as LaTeX). */
  latex(): string;
}

export class ModeStore {
  private current: Mode = "text";
  private field: ActiveMathField | null = null;
  private lockOn = false;
  private readonly listeners = new Set<() => void>();
  private readonly lockListeners = new Set<() => void>();
  private readonly caretListeners = new Set<() => void>();
  private caretVersion = 0;

  /**
   * The math lock (D-030): turned on and off only by the Math Lock button.
   * While it's on, Enter in a formula starts a new formula line, Space at
   * the end doesn't leave, and typing in text starts a formula. The mode
   * above still says whether a field has the keyboard right now.
   */
  get locked(): boolean {
    return this.lockOn;
  }

  setLocked(on: boolean): void {
    if (on === this.lockOn) return;
    this.lockOn = on;
    this.lockListeners.forEach((l) => l());
  }

  subscribeLock = (listener: () => void): (() => void) => {
    this.lockListeners.add(listener);
    return () => this.lockListeners.delete(listener);
  };

  getLockSnapshot = (): boolean => this.lockOn;

  get mode(): Mode {
    return this.current;
  }

  get active(): ActiveMathField | null {
    return this.field;
  }

  /** A math field got focus. */
  enter(field: ActiveMathField): void {
    this.field = field;
    this.set("math");
    this.caretMoved(field);
  }

  /**
   * The caret moved inside the active field, the formula changed, or another
   * field took over. Watched by the structure pane and the status bar.
   */
  caretMoved(field: ActiveMathField): void {
    if (field !== this.field) return;
    this.tellCaret();
  }

  private tellCaret(): void {
    this.caretVersion++;
    this.caretListeners.forEach((l) => l());
  }

  subscribeCaret = (listener: () => void): (() => void) => {
    this.caretListeners.add(listener);
    return () => this.caretListeners.delete(listener);
  };

  /** Changes every time the caret does, so React knows to look again. */
  getCaretSnapshot = (): number => this.caretVersion;

  /** A math field lost focus. Ignored if another field already took over. */
  exit(field: ActiveMathField): void {
    if (this.field !== field) return;
    this.field = null;
    this.set("text");
    this.tellCaret();
  }

  // For React's useSyncExternalStore: arrow functions keep `this` bound.
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Mode => this.current;

  private set(mode: Mode): void {
    if (mode === this.current) return;
    this.current = mode;
    this.listeners.forEach((l) => l());
  }
}
