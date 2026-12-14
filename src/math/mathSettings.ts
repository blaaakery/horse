// The Math panel's switches (Properties deck): whether words turn into
// commands, whether letters are italic, and whether function names (sin, log)
// are set upright. The math fields live outside React (ProseMirror node
// views), so this is a tiny store they read and listen to; App keeps it in
// step with the saved settings.

export interface MathSettings {
  /** Words like int and theta turn into ∫ and θ (MATH_INPUT.md). Off: letters stay letters. */
  autocomplete: boolean;
  /** Variables in italic, like a textbook. Off: upright. */
  italicVariables: boolean;
  /** sin, log, max… set upright as you type them. */
  uprightFunctions: boolean;
}

export const DEFAULT_MATH_SETTINGS: MathSettings = { autocomplete: true, italicVariables: true, uprightFunctions: true };

let current = DEFAULT_MATH_SETTINGS;
const listeners = new Set<() => void>();

export function mathSettings(): MathSettings {
  return current;
}

export function setMathSettings(next: MathSettings): void {
  if (
    next.autocomplete === current.autocomplete &&
    next.italicVariables === current.italicVariables &&
    next.uprightFunctions === current.uprightFunctions
  ) {
    return;
  }
  current = next;
  listeners.forEach((l) => l());
}

export function onMathSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
