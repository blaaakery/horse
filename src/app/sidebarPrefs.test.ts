import { describe, expect, it } from "vitest";
import { DEFAULT_SIDEBAR, loadSidebarPrefs, saveSidebarPrefs } from "./sidebarPrefs";

function fakeStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_k: string, v: string) => {
      value = v;
    },
    peek: () => value,
  };
}

describe("sidebar prefs", () => {
  it("starts open on Properties when nothing is saved", () => {
    expect(loadSidebarPrefs(fakeStorage())).toEqual({ open: true, deck: "properties" });
    expect(loadSidebarPrefs(undefined)).toEqual(DEFAULT_SIDEBAR);
  });

  it("remembers what was saved", () => {
    const s = fakeStorage();
    saveSidebarPrefs({ open: false, deck: "navigator" }, s);
    expect(loadSidebarPrefs(s)).toEqual({ open: false, deck: "navigator" });
  });

  it("ignores junk and unknown decks", () => {
    expect(loadSidebarPrefs(fakeStorage("not json"))).toEqual(DEFAULT_SIDEBAR);
    expect(loadSidebarPrefs(fakeStorage('{"open":"yes","deck":"gallery"}'))).toEqual(DEFAULT_SIDEBAR);
    expect(loadSidebarPrefs(fakeStorage('{"open":false,"deck":"gallery"}'))).toEqual({ open: false, deck: "properties" });
  });

  it("doesn't throw when storage does", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadSidebarPrefs(broken)).toEqual(DEFAULT_SIDEBAR);
    expect(() => saveSidebarPrefs(DEFAULT_SIDEBAR, broken)).not.toThrow();
  });
});
