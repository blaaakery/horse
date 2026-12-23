// A whole made-up barn in memory, for `?demo` in the plain browser only:
// Playwright tests and screenshots of the barn need notes and stalls, which
// the browser stand-in (browserFiles.ts) doesn't have. Never used in the app,
// never touches a disk, and forgets everything on reload.
import { browserFiles } from "./browserFiles";
import { demoNotes } from "./demoNotes";
import { baseName, type FileBackend } from "./files";
import { newMeta, readHorseNote, writeHorseNote } from "./horseNote";
import { validateStallName } from "./stalls";

const ROOT = "/demo/horse";
const HOUR = 3_600_000;

interface Entry {
  bytes: Uint8Array;
  modified: number;
}

const disk = new Map<string, Entry>();
const folders = new Set<string>([ROOT]);
const trashed: string[] = [];

const folderOf = (path: string): string => path.slice(0, path.lastIndexOf("/"));
const at = (stall: string): string => (stall ? `${ROOT}/${stall}` : ROOT);

demoNotes().forEach((n, i) => {
  // The written ones are the newest; each later one a bit older.
  const modified = Date.now() - (i + 1) * (i < 9 ? 3 : 7) * HOUR;
  const parts = n.stall.split("/").filter(Boolean);
  parts.forEach((_, k) => folders.add(at(parts.slice(0, k + 1).join("/"))));
  const stamp = new Date(modified);
  const bytes = writeHorseNote({ content: n.content, meta: newMeta(n.name, n.stall, stamp), extras: {} }, "horse demo");
  disk.set(`${at(n.stall)}/${n.name}.horse`, { bytes, modified });
});

const put = (path: string, bytes: Uint8Array) => void disk.set(path, { bytes, modified: Date.now() });
const childrenOf = (folder: string): string[] => [...disk.keys()].filter((p) => folderOf(p) === folder);
const exists = (path: string): boolean => disk.has(path) || folders.has(path);
const fail = (message: string) => Promise.reject(new Error(message));

/** Move a file or a whole folder. */
function move(from: string, to: string): void {
  const moved = (p: string) => (p === from || p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
  for (const [path, entry] of [...disk]) {
    if (moved(path) !== path) {
      disk.delete(path);
      disk.set(moved(path), entry);
    }
  }
  for (const folder of [...folders]) {
    if (moved(folder) !== folder) {
      folders.delete(folder);
      folders.add(moved(folder));
    }
  }
}

export const demoFiles: FileBackend = {
  ...browserFiles,
  canAutosave: true,
  loadRecent: () =>
    Promise.resolve(
      JSON.stringify({
        recent: ["Astronomy/Kepler's laws", "Calculus/Integration by parts", "Physics/Orbital energy"].map((name) => ({
          path: `${ROOT}/${name}.horse`,
          opened: Date.now(),
        })),
      }),
    ),
  newDraftPath(stall = "") {
    for (let n = 1; ; n++) {
      const path = `${at(stall)}/${n === 1 ? "Untitled" : `Untitled ${n}`}.horse`;
      if (!disk.has(path)) return Promise.resolve(path);
    }
  },
  remove: (path) => Promise.resolve(void disk.delete(path)),
  trash: (path) => {
    disk.delete(path);
    folders.delete(path);
    trashed.push(path);
    return Promise.resolve();
  },
  exists: (path) => Promise.resolve(exists(path)),
  modified: (path) => Promise.resolve(disk.get(path)?.modified ?? 0),
  read: (path) => {
    const entry = disk.get(path);
    return entry ? Promise.resolve(entry.bytes) : fail(`${path} isn't there.`);
  },
  write: (path, bytes) => Promise.resolve(put(path, bytes)),
  saveKeptCopy(path, bytes) {
    const copy = path.replace(/\.horse$/, " (kept copy).horse");
    put(copy, bytes);
    return Promise.resolve(copy);
  },
  listStalls: (parent = "") =>
    Promise.resolve(
      [...folders]
        .filter((f) => f !== ROOT && folderOf(f) === at(parent))
        .map((f) => f.slice(f.lastIndexOf("/") + 1))
        .sort((a, b) => a.localeCompare(b)),
    ),
  listNotes: (stall) => Promise.resolve(childrenOf(at(stall))),
  listLooseNotes: () => Promise.resolve(childrenOf(ROOT)),
  createStall(name, parent = "") {
    const checked = validateStallName(name);
    if (!checked.ok) return fail(checked.reason);
    const folder = `${at(parent)}/${checked.name}`;
    if (exists(folder)) return fail(`There's already a stall called “${checked.name}”.`);
    return Promise.resolve(void folders.add(folder));
  },
  renameStall(from, to) {
    const checked = validateStallName(to);
    if (!checked.ok) return fail(checked.reason);
    const target = `${folderOf(at(from))}/${checked.name}`;
    if (target !== at(from) && exists(target)) return fail(`There's already a stall called “${checked.name}”.`);
    return Promise.resolve(move(at(from), target));
  },
  removeStall(name) {
    const folder = at(name);
    if ([...disk.keys(), ...folders].some((p) => p.startsWith(`${folder}/`))) {
      return fail("A stall can only be deleted when it is empty.");
    }
    return this.trash(folder);
  },
  moveNote(path, toStall) {
    const target = `${at(toStall)}/${path.slice(path.lastIndexOf("/") + 1)}`;
    if (target !== path && exists(target)) return fail("There's already a horse with that name there.");
    move(path, target);
    return Promise.resolve(target);
  },
  renameNote(path, to) {
    const checked = validateStallName(to, "horse");
    if (!checked.ok) return fail(checked.reason);
    const target = `${folderOf(path)}/${checked.name}.horse`;
    if (target !== path && exists(target)) return fail(`There's already a horse called “${checked.name}” in this stall.`);
    move(path, target);
    return Promise.resolve(target);
  },
  askUnsaved: () => Promise.resolve("cancel"),
};

declare global {
  interface Window {
    /** For Playwright: look at, and meddle with, the made-up disk. */
    __horseDemo?: {
      paths(): string[];
      trashed: string[];
      text(path: string): string;
      /** Change a file as another computer would. */
      overwrite(path: string, text: string): void;
    };
  }
}

window.__horseDemo = {
  paths: () => [...disk.keys()],
  trashed,
  text: (path) => JSON.stringify(readHorseNote(disk.get(path)!.bytes).content),
  overwrite: (path, text) =>
    put(
      path,
      writeHorseNote(
        {
          content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
          meta: newMeta(baseName(path)),
          extras: {},
        },
        "horse demo",
      ),
    ),
};
