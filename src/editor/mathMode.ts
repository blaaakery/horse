// Text Mode vs Math Mode (ARCHITECTURE.md: "Modes").
//
// The mode is "math" exactly when a math field has the keyboard focus. That
// single fact is what the status bar, the toolbar button and the field
// shading all show, so they can never disagree.
//
// This is a tiny observable store (not React state) because it's written by
// ProseMirror node views, which live outside React.

import type { Trigger } from "../math/commands";

export type Mode = "text" | "math";
export type LeaveDirection = "forward" | "backward";

/** What the store needs from the math field that currently has focus. */
export interface ActiveMathField {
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
  private readonly listeners = new Set<() => void>();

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
  }

  /** A math field lost focus. Ignored if another field already took over. */
  exit(field: ActiveMathField): void {
    if (this.field !== field) return;
    this.field = null;
    this.set("text");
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
