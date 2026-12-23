import { describe, expect, it } from "vitest";
import { BUILT_IN } from "./index";
import { filterTemplates, nextRow } from "./search";

describe("finding a template", () => {
  it("filters by name, description and contents, names first", () => {
    expect(filterTemplates(BUILT_IN, "")).toHaveLength(BUILT_IN.length);
    expect(filterTemplates(BUILT_IN, "lab")[0]!.id).toBe("lab-report");
    expect(filterTemplates(BUILT_IN, "vis-viva").map((t) => t.id)).toEqual(["astronomy"]);
    expect(filterTemplates(BUILT_IN, "nothing like this")).toEqual([]);
  });

  it("moves up and down a grid", () => {
    // Three across: 0 1 2 / 3 4
    const spots = [0, 1, 2, 3, 4].map((i) => ({ left: (i % 3) * 100, top: Math.floor(i / 3) * 200 }));
    expect(nextRow(spots, 1, 1)).toBe(4);
    expect(nextRow(spots, 2, 1)).toBe(4);
    expect(nextRow(spots, 4, -1)).toBe(1);
    expect(nextRow(spots, 4, 1)).toBe(4);
    expect(nextRow(spots, 0, -1)).toBe(0);
  });
});
