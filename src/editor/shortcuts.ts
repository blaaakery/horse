// Turns accelerator strings ("CmdOrCtrl+Shift+X") into the two other forms we
// need: a label for menus and tooltips (⌘⇧X) and a ProseMirror key ("Mod-Shift-x").
import { Extension } from "@tiptap/core";
import { ACTIONS, type EditorAction } from "./actions";
import { isMac } from "../platform";

const KEY_SYMBOLS: Record<string, string> = {
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Comma: ",",
  Period: ".",
  Equal: "=",
  Minus: "-",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
};

function parse(accel: string): { mods: Set<string>; key: string } {
  const parts = accel.split("+");
  const key = parts.pop() ?? "";
  return { mods: new Set(parts.map((p) => p.toLowerCase())), key };
}

function keyChar(key: string): string {
  if (/^Digit\d$/.test(key)) return key.slice(5);
  if (/^Key[A-Z]$/.test(key)) return key.slice(3);
  return KEY_SYMBOLS[key] ?? key;
}

/**
 * "CmdOrCtrl+Shift+X" -> "⇧⌘X" on a Mac, in its standard order ⌃⌥⇧⌘, and
 * "Ctrl+Shift+X" on Windows.
 */
export function formatAccelerator(accel: string, mac = isMac): string {
  const { mods, key } = parse(accel);
  if (!mac) {
    const names = [
      /ctrl|control|cmd/.test([...mods].join(" ")) && "Ctrl",
      (mods.has("alt") || mods.has("option")) && "Alt",
      mods.has("shift") && "Shift",
    ];
    return [...names.filter(Boolean), keyChar(key)].join("+");
  }
  let out = "";
  if (mods.has("ctrl") || mods.has("control")) out += "⌃";
  if (mods.has("alt") || mods.has("option")) out += "⌥";
  if (mods.has("shift")) out += "⇧";
  if (mods.has("cmdorctrl") || mods.has("cmd") || mods.has("super")) out += "⌘";
  return out + keyChar(key).toUpperCase();
}

/** "CmdOrCtrl+Shift+X" -> "Mod-Shift-x" (ProseMirror keymap syntax). */
export function toProseMirrorKey(accel: string): string {
  const { mods, key } = parse(accel);
  const out: string[] = [];
  if (mods.has("cmdorctrl") || mods.has("cmd") || mods.has("super")) out.push("Mod");
  if (mods.has("ctrl") || mods.has("control")) out.push("Ctrl");
  if (mods.has("alt") || mods.has("option")) out.push("Alt");
  if (mods.has("shift")) out.push("Shift");
  out.push(keyChar(key).toLowerCase());
  return out.join("-");
}

/** Does this key press mean `accel`? (Windows, where the web page catches the menu's shortcuts itself.) */
export function matchesAccelerator(accel: string, e: KeyboardEvent): boolean {
  // AltGr types letters like ś and ć, and reports itself as Ctrl+Alt.
  if (e.metaKey || e.getModifierState("AltGraph")) return false;
  const { mods, key } = parse(accel);
  const ctrl = mods.has("cmdorctrl") || mods.has("ctrl");
  if (e.ctrlKey !== ctrl || e.altKey !== mods.has("alt")) return false;
  // Zooming in is "Ctrl and +", which needs Shift on most keyboards.
  if (key === "Equal" && (e.key === "+" || e.key === "=")) return true;
  if (e.shiftKey !== mods.has("shift")) return false;
  // By letter, so it follows the keyboard's layout; by place for digits and signs, which Shift changes.
  return e.key.toLowerCase() === keyChar(key).toLowerCase() || e.code === key;
}

/** The tooltip text for a toolbar button: "Bold (⌘B)". */
export function tooltip(a: EditorAction): string {
  return a.shortcut ? `${a.label} (${formatAccelerator(a.shortcut)})` : a.label;
}

/**
 * Binds every shortcut in ACTIONS inside the editor, ahead of TipTap's own
 * defaults (higher priority). TipTap defaults that clash with standard Mac
 * keys are removed at the source, in extensions.ts.
 */
export const HorseShortcuts = Extension.create({
  name: "horseShortcuts",
  priority: 1000,

  addKeyboardShortcuts() {
    const map: Record<string, () => boolean> = {};
    for (const a of Object.values(ACTIONS) as EditorAction[]) {
      if (a.shortcut) map[toProseMirrorKey(a.shortcut)] = () => a.run(this.editor);
    }
    return map;
  },
});
