// The real file backend: native macOS dialogs and the disk, through Tauri's plugins.
import { invoke } from "@tauri-apps/api/core";
import { appDataDir, documentDir, join } from "@tauri-apps/api/path";
import { message, open, save } from "@tauri-apps/plugin-dialog";
import { exists, mkdir, readDir, readFile, readTextFile, remove, rename, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { NOTE_EXTENSION, type FileBackend, type UnsavedChoice } from "./files";
import { loadPrefs, pageSetup } from "../app/prefs";
import { lowercaseOutsideQuotes } from "./lowercase";
import { validateStallName } from "./stalls";

/** The folder part of a path (works with / paths, which is all macOS has). */
const folderPart = (path: string): string => path.slice(0, path.lastIndexOf("/"));

const RECENT_FILE = "recent.json";
const FILTERS = [{ name: "horse note", extensions: [NOTE_EXTENSION] }];

/** ~/Documents/horse: every stall is a folder in here. Made if it isn't there. */
async function stallsRoot(): Promise<string> {
  const root = await join(await documentDir(), "horse");
  await mkdir(root, { recursive: true });
  return root;
}

/** Full paths of the .horse files directly inside a folder. */
async function notesIn(folder: string): Promise<string[]> {
  const entries = await readDir(folder);
  const names = entries
    .filter((e) => e.isFile && e.name.endsWith(`.${NOTE_EXTENSION}`) && !e.name.startsWith("."))
    .map((e) => e.name);
  return Promise.all(names.map((name) => join(folder, name)));
}

export const tauriFiles: FileBackend = {
  canAutosave: true,

  async newDraftPath(stall = "") {
    const root = await stallsRoot();
    const folder = stall === "" ? root : await join(root, stall);
    for (let n = 1; ; n++) {
      const path = await join(folder, `${n === 1 ? "Untitled" : `Untitled ${n}`}.${NOTE_EXTENSION}`);
      if (!(await exists(path))) return path;
    }
  },

  remove: (path) => remove(path),

  exists: (path) => exists(path),

  async loadRecent() {
    const path = await join(await appDataDir(), RECENT_FILE);
    return (await exists(path)) ? readTextFile(path) : null;
  },

  async saveRecent(text) {
    const folder = await appDataDir();
    await mkdir(folder, { recursive: true });
    await writeTextFile(await join(folder, RECENT_FILE), text);
  },

  async listStalls(parent = "") {
    const root = await stallsRoot();
    const entries = await readDir(parent === "" ? root : await join(root, parent));
    return entries
      .filter((e) => e.isDirectory && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
  },

  async listNotes(stall) {
    return notesIn(await join(await stallsRoot(), stall));
  },

  async listLooseNotes() {
    return notesIn(await stallsRoot());
  },

  async moveNote(path, toStall) {
    const root = await stallsRoot();
    const folder = toStall === "" ? root : await join(root, toStall);
    const target = await join(folder, path.slice(path.lastIndexOf("/") + 1));
    if (target === path) return path;
    if (await exists(target)) throw new Error("There's already a horse with that name there. Rename one of them first.");
    await rename(path, target);
    return target;
  },

  async createStall(name, parent = "") {
    const checked = validateStallName(name);
    if (!checked.ok) throw new Error(checked.reason);
    const root = await stallsRoot();
    const folder = await join(parent === "" ? root : await join(root, parent), checked.name);
    if (await exists(folder)) throw new Error(`There's already a stall called “${checked.name}”.`);
    await mkdir(folder);
  },

  async renameStall(from, to) {
    const checked = validateStallName(to);
    if (!checked.ok) throw new Error(checked.reason);
    const parent = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
    const oldName = from.slice(from.lastIndexOf("/") + 1);
    if (checked.name === oldName) return;
    const root = await stallsRoot();
    const target = await join(parent === "" ? root : await join(root, parent), checked.name);
    // Case-only changes ("moons" -> "Moons") look like "already exists" on macOS, so only block a different folder.
    if (checked.name.toLowerCase() !== oldName.toLowerCase() && (await exists(target))) {
      throw new Error(`There's already a stall called “${checked.name}”.`);
    }
    await rename(await join(root, from), target);
  },

  async removeStall(name) {
    const folder = await join(await stallsRoot(), name);
    // Only an empty stall can go: nothing is ever lost with this button.
    const entries = await readDir(folder);
    if (entries.some((e) => !e.name.startsWith("."))) throw new Error("A stall can only be deleted when it is empty.");
    await remove(folder, { recursive: true });
  },

  async renameNote(path, to) {
    const checked = validateStallName(to, "horse");
    if (!checked.ok) throw new Error(checked.reason);
    const target = await join(folderPart(path), `${checked.name}.${NOTE_EXTENSION}`);
    if (target === path) return path;
    if (target.toLowerCase() !== path.toLowerCase() && (await exists(target))) {
      throw new Error(`There's already a horse called “${checked.name}” in this stall.`);
    }
    await rename(path, target);
    return target;
  },

  async confirm(question, confirmLabel) {
    const ok = confirmLabel.toLowerCase();
    const answer = await message(lowercaseOutsideQuotes(question), {
      title: "horse",
      kind: "warning",
      buttons: { ok, cancel: "cancel" },
    });
    return answer === ok;
  },

  // The dialogs start in your stalls, not wherever the last app left off.
  async pickOpen() {
    const chosen = await open({
      multiple: false,
      directory: false,
      filters: FILTERS,
      defaultPath: await stallsRoot(),
    });
    return typeof chosen === "string" ? chosen : null;
  },

  async pickSave(suggestedName) {
    const folder = await stallsRoot();
    return save({
      defaultPath: await join(folder, `${suggestedName}.${NOTE_EXTENSION}`),
      filters: FILTERS,
    });
  },

  async pickSavePdf(suggestedName) {
    const folder = await stallsRoot();
    return save({
      defaultPath: await join(folder, `${suggestedName}.pdf`),
      filters: [{ name: "PDF document", extensions: ["pdf"] }],
    });
  },

  async pickSaveFile(suggestedName, extension, description) {
    return save({
      defaultPath: await join(await stallsRoot(), `${suggestedName}.${extension}`),
      filters: [{ name: description, extensions: [extension] }],
    });
  },

  writeText: (path, text) => writeTextFile(path, text),

  // The Rust side (src-tauri/src/pdf.rs) prints the window's page into the file.
  exportPdf: (path) => invoke("export_pdf", { path, page: pageSetup(loadPrefs()) }),

  read: (path) => readFile(path),

  write: (path, bytes) => writeFile(path, bytes),

  async askUnsaved(name): Promise<UnsavedChoice> {
    const answer = await message(`do you want to save the changes you made to “${name}”?`, {
      title: "horse",
      kind: "warning",
      buttons: { yes: "save", no: "don’t save", cancel: "cancel" },
    });
    if (answer === "save") return "save";
    if (answer === "don’t save") return "discard";
    return "cancel";
  },

  async showError(text) {
    await message(lowercaseOutsideQuotes(text), { title: "horse", kind: "error" });
  },
};
