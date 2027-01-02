// Which computer horse is running on, and the few things that follow from it:
// which key is "the command key", what shortcuts are called, and what the
// place deleted notes go to is called. Everything else is the same everywhere.

/** macOS or not? (Windows is the only "not" horse is built for.) */
export function isMacPlatform(platform: string | undefined): boolean {
  return !/^win|linux/i.test(platform ?? "");
}

export const isMac = isMacPlatform(typeof navigator === "undefined" ? undefined : navigator.platform);

export const TRASH = isMac ? "Trash" : "Recycle Bin";

type Keys = Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey">;

/** Is ⌘ (Ctrl on Windows) held? */
export const mod = (e: Pick<Keys, "metaKey" | "ctrlKey">, mac = isMac): boolean => (mac ? e.metaKey : e.ctrlKey);

/**
 * ⌘ (Ctrl on Windows) and nothing else but perhaps Shift. AltGr, which types
 * letters on many keyboards, reports itself as Ctrl+Alt, so it isn't this.
 */
export const onlyMod = (e: Keys, mac = isMac): boolean => mod(e, mac) && !e.altKey && !(mac ? e.ctrlKey : e.metaKey);

/** The key that deletes the selected thing in a list: ⌘⌫ on a Mac, Delete on Windows. */
export const isDeleteKey = (e: Keys & Pick<KeyboardEvent, "key">, mac = isMac): boolean =>
  (e.key === "Backspace" && mod(e, mac)) || (!mac && e.key === "Delete");

const MOD_NAMES: [symbol: string, name: string][] = [
  ["⌃", "Ctrl"],
  ["⌘", "Ctrl"],
  ["⌥", "Alt"],
  ["⇧", "Shift"],
];
const KEY_NAMES: Record<string, string> = { "↵": "Enter", "⌫": "Backspace" };

/**
 * Text that names keys the Mac way, in the words used on this computer:
 * "⌘⇧N" → "Ctrl+Shift+N", "⌘-click" → "Ctrl-click", "⇧Space" → "Shift+Space".
 */
export function keyText(text: string, mac = isMac): string {
  if (mac) return text;
  return text
    .replace(/⌘⌫/g, "Delete")
    .replace(/\bReturn\b/g, "Enter")
    .replace(/([⌃⌥⇧⌘]+)([^\s\-)]?)/g, (_, mods: string, key: string) => {
      const names = [...new Set(MOD_NAMES.filter(([s]) => mods.includes(s)).map(([, name]) => name))].join("+");
      return key ? `${names}+${KEY_NAMES[key] ?? key}` : names;
    });
}
