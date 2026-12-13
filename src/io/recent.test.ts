import { describe, expect, it, vi } from "vitest";
import {
  MAX_RECENT,
  RecentStore,
  addRecent,
  parseRecent,
  recentLabels,
  removeRecent,
  serializeRecent,
  type RecentEntry,
} from "./recent";

const at = (path: string, opened = 0): RecentEntry => ({ path, opened });

describe("addRecent", () => {
  it("puts the newest note first", () => {
    expect(addRecent([at("/a")], "/b", 5).map((e) => e.path)).toEqual(["/b", "/a"]);
  });

  it("moves a note that's already there to the top instead of listing it twice", () => {
    const list = addRecent([at("/a"), at("/b"), at("/c")], "/c", 9);
    expect(list).toEqual([at("/c", 9), at("/a"), at("/b")]);
  });

  it("keeps only the most recent few", () => {
    let list: RecentEntry[] = [];
    for (let i = 0; i < MAX_RECENT + 5; i++) list = addRecent(list, `/n${i}`, i);
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0].path).toBe(`/n${MAX_RECENT + 4}`);
  });
});

describe("removeRecent", () => {
  it("drops one note and leaves the order alone", () => {
    expect(removeRecent([at("/a"), at("/b"), at("/c")], "/b").map((e) => e.path)).toEqual(["/a", "/c"]);
  });
});

describe("parseRecent", () => {
  it("brings back what serializeRecent wrote", () => {
    const list = [at("/a.horse", 3), at("/b.horse", 2)];
    expect(parseRecent(serializeRecent(list))).toEqual(list);
  });

  it("treats a missing, empty or damaged file as an empty list", () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent("")).toEqual([]);
    expect(parseRecent("{not json")).toEqual([]);
    expect(parseRecent('{"recent": 5}')).toEqual([]);
    expect(parseRecent("[1,2]")).toEqual([]);
  });

  it("skips bad entries but keeps the good ones", () => {
    const text = JSON.stringify({ recent: [{ path: "/ok" }, 7, { path: "" }, { opened: 1 }, { path: "/ok2", opened: 4 }] });
    expect(parseRecent(text)).toEqual([at("/ok", 0), at("/ok2", 4)]);
  });
});

describe("recentLabels", () => {
  it("uses the file name", () => {
    expect(recentLabels([at("/Users/me/Notes/Orbits.horse")])).toEqual(["Orbits"]);
  });

  it("adds the folder only when two notes share a name", () => {
    expect(recentLabels([at("/x/Astronomy/Orbits.horse"), at("/x/School/Orbits.horse"), at("/x/Other.horse")])).toEqual([
      "Orbits — Astronomy",
      "Orbits — School",
      "Other",
    ]);
  });
});

function fakeFiles(initial: string | null, existing: string[]) {
  const saved: string[] = [];
  return {
    saved,
    files: {
      loadRecent: () => Promise.resolve(initial),
      saveRecent: (text: string) => (saved.push(text), Promise.resolve()),
      exists: (p: string) => Promise.resolve(existing.includes(p)),
    },
  };
}

describe("RecentStore", () => {
  it("starts empty when nothing was saved", async () => {
    const f = fakeFiles(null, []);
    const store = new RecentStore(f.files);
    await store.load();
    expect(store.getSnapshot()).toEqual([]);
  });

  it("loads the saved list and drops notes that are gone, then saves the cleaned list", async () => {
    const f = fakeFiles(serializeRecent([at("/here"), at("/gone"), at("/also-here")]), ["/here", "/also-here"]);
    const store = new RecentStore(f.files);
    await store.load();
    expect(store.getSnapshot().map((e) => e.path)).toEqual(["/here", "/also-here"]);
    await store.flush();
    expect(parseRecent(f.saved[f.saved.length - 1] ?? null).map((e) => e.path)).toEqual(["/here", "/also-here"]);
  });

  it("keeps an entry when it can't tell whether the note exists", async () => {
    const files = { ...fakeFiles(serializeRecent([at("/maybe")]), []).files, exists: () => Promise.reject(new Error("no access")) };
    const store = new RecentStore(files);
    await store.load();
    expect(store.getSnapshot().map((e) => e.path)).toEqual(["/maybe"]);
  });

  it("add puts the note first, tells subscribers, and saves the list", async () => {
    const f = fakeFiles(null, []);
    const store = new RecentStore(f.files, () => 42);
    const listener = vi.fn();
    store.subscribe(listener);
    store.add("/new.horse");
    expect(store.getSnapshot()).toEqual([at("/new.horse", 42)]);
    expect(listener).toHaveBeenCalledTimes(1);
    await store.flush();
    expect(parseRecent(f.saved[f.saved.length - 1] ?? null)).toEqual([at("/new.horse", 42)]);
  });

  it("remove and clear change the list and save it; removing something absent does nothing", async () => {
    const f = fakeFiles(null, []);
    const store = new RecentStore(f.files);
    store.add("/a");
    store.add("/b");
    store.remove("/nope");
    store.remove("/a");
    expect(store.getSnapshot().map((e) => e.path)).toEqual(["/b"]);
    store.clear();
    await store.flush();
    expect(store.getSnapshot()).toEqual([]);
    expect(parseRecent(f.saved[f.saved.length - 1] ?? null)).toEqual([]);
  });

  it("writes never overlap, and the last one holds the newest list", async () => {
    let running = 0;
    let overlapped = false;
    const written: number[] = [];
    const files = {
      loadRecent: () => Promise.resolve(null),
      exists: () => Promise.resolve(true),
      saveRecent: (text: string) =>
        new Promise<void>((resolve) => {
          running++;
          if (running > 1) overlapped = true;
          setTimeout(() => {
            written.push(parseRecent(text).length);
            running--;
            resolve();
          }, 5);
        }),
    };
    const store = new RecentStore(files);
    store.add("/a");
    store.add("/b");
    store.add("/c");
    await store.flush();
    expect(overlapped).toBe(false);
    expect(written[written.length - 1]).toBe(3);
  });
});
