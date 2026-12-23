import { describe, expect, it } from "vitest";
import { COLUMN_MAX, DEFAULT_LAYOUT, loadLayout, pickTab, saveLayout } from "./layoutPrefs";

function fakeStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_k: string, v: string) => {
      value = v;
    },
  };
}

describe("layout prefs", () => {
  it("starts with scratch open", () => {
    expect(loadLayout(fakeStorage())).toEqual(DEFAULT_LAYOUT);
    expect(DEFAULT_LAYOUT).toMatchObject({ open: true, view: "scratch" });
  });

  it("remembers what was saved", () => {
    const s = fakeStorage();
    const mine = { ...DEFAULT_LAYOUT, open: false, view: "navigator" as const, width: 300, toolbar: false };
    saveLayout(mine, s);
    expect(loadLayout(s)).toEqual(mine);
  });

  it("remembers the structure pane", () => {
    expect(loadLayout(fakeStorage('{"view":"structure"}')).view).toBe("structure");
  });

  it("ignores junk, unknown views and silly sizes", () => {
    expect(loadLayout(fakeStorage("not json"))).toEqual(DEFAULT_LAYOUT);
    expect(loadLayout(fakeStorage('{"open":"yes","view":"gallery","width":"wide"}'))).toEqual(DEFAULT_LAYOUT);
    expect(loadLayout(fakeStorage('{"width":99999}')).width).toBe(COLUMN_MAX);
  });

  it("opens on scratch if it was saved when structure and scratch shared a tab", () => {
    const old = '{"open":true,"view":"bench","width":300,"structure":true,"scratch":false,"structureHeight":200}';
    expect(loadLayout(fakeStorage(old))).toEqual({ ...DEFAULT_LAYOUT, width: 300 });
  });

  it("doesn't throw when storage does", () => {
    const fail = () => {
      throw new Error("blocked");
    };
    const broken = { getItem: fail, setItem: fail };
    expect(loadLayout(broken)).toEqual(DEFAULT_LAYOUT);
    expect(() => saveLayout(DEFAULT_LAYOUT, broken)).not.toThrow();
  });
});

describe("the right column", () => {
  it("shows the tab you click, and closes when you click it again", () => {
    const nav = pickTab(DEFAULT_LAYOUT, "navigator");
    expect(nav).toMatchObject({ open: true, view: "navigator" });
    const closed = pickTab(nav, "navigator");
    expect(closed.open).toBe(false);
    expect(pickTab(closed, "navigator").open).toBe(true);
  });
});
