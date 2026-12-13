// Turns accelerator strings ("CmdOrCtrl+Shift+X") into the two other forms we
// need: a label for menus and tooltips (⌘⇧X) and a ProseMirror key ("Mod-Shift-x").
import { Extension } from "@tiptap/core";
import { ACTIONS, type EditorAction } from "./actions";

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

/** "CmdOrCtrl+Shift+X" -> "⌘⇧X", in the Mac's standard order ⌃⌥⇧⌘. */
export function formatAccelerator(accel: string): string {
  const { mods, key } = parse(accel);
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
