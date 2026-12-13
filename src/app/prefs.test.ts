import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, loadPrefs, pageSetup, savePrefs, stepZoom } from "./prefs";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("prefs", () => {
  it("defaults when nothing is saved, and round-trips what is", () => {
    const s = memory();
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
    savePrefs({ ...DEFAULT_PREFS, zoom: 150, paper: "a4", spellcheck: false }, s);
    expect(loadPrefs(s)).toMatchObject({ zoom: 150, paper: "a4", spellcheck: false });
  });

  it("replaces invalid values with the defaults", () => {
    const s = memory();
    s.setItem("horse.prefs", JSON.stringify({ zoom: 333, paper: "legal", marginInches: 9, spellcheck: "yes" }));
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
    s.setItem("horse.prefs", "not json");
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
  });

  it("zooms in steps and stops at the ends", () => {
    expect(stepZoom(100, 1)).toBe(110);
    expect(stepZoom(100, -1)).toBe(90);
    expect(stepZoom(200, 1)).toBe(200);
    expect(stepZoom(50, -1)).toBe(50);
  });

  it("gives the print job its paper in points", () => {
    expect(pageSetup(DEFAULT_PREFS)).toEqual({ width: 612, height: 792, margin: 72 });
    expect(pageSetup({ ...DEFAULT_PREFS, paper: "a4", marginInches: 0.5 })).toEqual({ width: 595, height: 842, margin: 36 });
  });
});
