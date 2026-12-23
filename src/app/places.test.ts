import { describe, expect, it } from "vitest";
import { MAX_PLACES, movedPlace, parsePlaces, withPlace, type Places } from "./places";

const none: Places = { last: null, notes: {} };

describe("places", () => {
  it("remembers the latest note and position", () => {
    const p = withPlace(withPlace(none, "/a", { pos: 3, heading: "H", at: 1 }), "/b", { pos: 9, heading: "", at: 2 });
    expect(p.last).toBe("/b");
    expect(p.notes["/a"].pos).toBe(3);
  });

  it("forgets the oldest beyond the limit", () => {
    let p = none;
    for (let i = 0; i <= MAX_PLACES; i++) p = withPlace(p, `/${i}`, { pos: 1, heading: "", at: i });
    expect(Object.keys(p.notes)).toHaveLength(MAX_PLACES);
    expect(p.notes["/0"]).toBeUndefined();
  });

  it("follows a rename", () => {
    const p = movedPlace(withPlace(none, "/a", { pos: 3, heading: "", at: 1 }), "/a", "/b");
    expect(p).toEqual({ last: "/b", notes: { "/b": { pos: 3, heading: "", at: 1 } } });
  });

  it("survives damaged storage", () => {
    expect(parsePlaces("nonsense")).toEqual(none);
    expect(parsePlaces('{"notes":{"/a":{"pos":"x"},"/b":{"pos":4}},"last":7}')).toEqual({
      last: null,
      notes: { "/b": { pos: 4, heading: "", at: 0 } },
    });
  });
});
