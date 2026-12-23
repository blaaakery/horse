// The "recent documents" list: which notes you opened or saved lately, newest
// first. It lives in a small recent.json in the app's data folder (not in the
// notes, and not in a database), and feeds File ▸ Recent Documents and, in
// step 5, the Start Center.
import { baseName, type FileBackend } from "./files";

export interface RecentEntry {
  path: string;
  /** When it was last opened or saved, in milliseconds since 1970. */
  opened: number;
}

export const MAX_RECENT = 20;

/** Put `path` at the top of the list (moving it up if it's already there), keeping at most `max`. */
export function addRecent(list: RecentEntry[], path: string, now: number, max: number = MAX_RECENT): RecentEntry[] {
  return [{ path, opened: now }, ...list.filter((e) => e.path !== path)].slice(0, max);
}

export function removeRecent(list: RecentEntry[], path: string): RecentEntry[] {
  return list.filter((e) => e.path !== path);
}

export function serializeRecent(list: RecentEntry[]): string {
  return JSON.stringify({ version: 1, recent: list }, null, 2);
}

/** Read recent.json. A missing or damaged file is just an empty list: it's only a convenience. */
export function parseRecent(text: string | null): RecentEntry[] {
  if (!text) return [];
  try {
    const data: unknown = JSON.parse(text);
    const raw = typeof data === "object" && data !== null ? (data as { recent?: unknown }).recent : undefined;
    if (!Array.isArray(raw)) return [];
    const entries: RecentEntry[] = [];
    for (const item of raw) {
      if (typeof item !== "object" || item === null) continue;
      const { path, opened } = item as { path?: unknown; opened?: unknown };
      if (typeof path === "string" && path !== "") {
        entries.push({ path, opened: typeof opened === "number" ? opened : 0 });
      }
    }
    return entries.slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

/**
 * Menu text for each entry: the file name. If two entries share a name, the
 * folder is added so you can tell them apart ("Orbits — Astronomy").
 */
export function recentLabels(list: RecentEntry[]): string[] {
  const names = list.map((e) => baseName(e.path));
  return list.map((e, i) => {
    if (names.filter((n) => n === names[i]).length === 1) return names[i];
    const parts = e.path.split(/[\\/]/);
    const folder = parts.length > 1 ? parts[parts.length - 2] : "";
    return folder ? `${names[i]} — ${folder}` : names[i];
  });
}

type RecentFiles = Pick<FileBackend, "loadRecent" | "saveRecent" | "exists">;

/** The list in memory, saved to disk whenever it changes. */
export class RecentStore {
  private entries: RecentEntry[] = [];
  private writing: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly files: RecentFiles,
    private readonly now: () => number = Date.now,
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): RecentEntry[] => this.entries;

  private set(next: RecentEntry[]): void {
    this.entries = next;
    this.listeners.forEach((l) => l());
  }

  /** Read the saved list, dropping notes that have been moved or deleted since. */
  load(): Promise<void> {
    const done = this.read();
    // Saves wait for this, so a note opened while loading can't wipe the older entries.
    this.writing = done.catch(() => undefined);
    return done;
  }

  private async read(): Promise<void> {
    const saved = parseRecent(await this.files.loadRecent());
    const kept: RecentEntry[] = [];
    for (const entry of saved) {
      // If we can't tell (an error), keep it: better a stale entry than a lost one.
      const here = await this.files.exists(entry.path).catch(() => true);
      if (here) kept.push(entry);
    }
    // Anything opened while we were reading stays at the top.
    const added = this.entries;
    const merged = [...added, ...kept.filter((k) => !added.some((a) => a.path === k.path))].slice(0, MAX_RECENT);
    this.set(merged);
    if (kept.length !== saved.length || added.length > 0) this.persist();
  }

  add(path: string): void {
    this.set(addRecent(this.entries, path, this.now()));
    this.persist();
  }

  remove(path: string): void {
    if (!this.entries.some((e) => e.path === path)) return;
    this.set(removeRecent(this.entries, path));
    this.persist();
  }

  clear(): void {
    this.set([]);
    this.persist();
  }

  /** Saves happen one at a time, in order, so a slow write can't overwrite a newer list. */
  private persist(): void {
    this.writing = this.writing
      .then(() => this.files.saveRecent(serializeRecent(this.entries)))
      .catch((err: unknown) => console.warn("Could not save the recent documents list", err));
  }

  /** Resolves when every pending save has finished (for tests). */
  flush(): Promise<void> {
    return this.writing;
  }
}
