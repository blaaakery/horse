// Notebooks are plain folders under ~/Documents/noted/ (ARCHITECTURE.md, D-003):
// no database. This is the rule for what a notebook may be called. Listing and
// creating them is in the file backend; the Start Center (step 5) is where you
// first see them.
export const MAX_NOTEBOOK_NAME = 80;

export type NotebookName = { ok: true; name: string } | { ok: false; reason: string };

/** Is `raw` fine as a folder name? Returns the cleaned name, or a plain reason why not. */
export function validateNotebookName(raw: string): NotebookName {
  const name = raw.trim();
  if (name === "") return { ok: false, reason: "A notebook needs a name." };
  if (name.length > MAX_NOTEBOOK_NAME) {
    return { ok: false, reason: `Keep the name under ${MAX_NOTEBOOK_NAME} characters.` };
  }
  // Slashes would make a folder inside a folder; a colon shows as a slash in Finder.
  if (/[/\\:]/.test(name)) return { ok: false, reason: "A name can't contain / \\ or :." };
  // A leading dot hides the folder in Finder; "." and ".." mean something else.
  if (name.startsWith(".")) return { ok: false, reason: "A name can't start with a dot." };
  return { ok: true, name };
}
