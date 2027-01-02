// Stalls are plain folders under ~/Documents/horse/ (ARCHITECTURE.md, D-003):
// no database. This is the rule for what a stall may be called. Listing and
// creating them is in the file backend; the Start Center (step 5) is where you
// first see them.
import { isMac } from "../platform";

export const MAX_STALL_NAME = 80;

export type StallName = { ok: true; name: string } | { ok: false; reason: string };

/** Is `raw` fine as a folder name? Returns the cleaned name, or a plain reason why not. */
export function validateStallName(raw: string, what = "stall", mac = isMac): StallName {
  const name = raw.trim();
  if (name === "") return { ok: false, reason: `A ${what} needs a name.` };
  if (name.length > MAX_STALL_NAME) {
    return { ok: false, reason: `Keep the name under ${MAX_STALL_NAME} characters.` };
  }
  // Slashes would make a folder inside a folder; a colon shows as a slash in Finder.
  if (/[/\\:]/.test(name)) return { ok: false, reason: "A name can't contain / \\ or :." };
  // A leading dot hides the folder in Finder; "." and ".." mean something else.
  if (name.startsWith(".")) return { ok: false, reason: "A name can't start with a dot." };
  if (!mac) {
    // Windows refuses these, or quietly changes them.
    if (/[<>"|?*]/.test(name)) return { ok: false, reason: `A name can't contain < > " | ? or * on Windows.` };
    if (name.endsWith(".")) return { ok: false, reason: "A name can't end with a dot on Windows." };
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return { ok: false, reason: "Windows keeps that name for itself. Pick another." };
  }
  return { ok: true, name };
}
