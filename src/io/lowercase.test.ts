import { describe, expect, it } from "vitest";
import { lowercaseOutsideQuotes } from "./lowercase";

describe("lowercaseOutsideQuotes", () => {
  it("lowercases the message but keeps quoted names as they are", () => {
    expect(lowercaseOutsideQuotes("Delete “Orbits AB”? This can’t be undone.")).toBe("delete “Orbits AB”? this can’t be undone.");
  });

  it("handles several names, and text with none", () => {
    expect(lowercaseOutsideQuotes("Move “A” into “B”?")).toBe("move “A” into “B”?");
    expect(lowercaseOutsideQuotes("A Stall Needs A Name.")).toBe("a stall needs a name.");
  });

  it("leaves an unclosed quote's text lowercased rather than failing", () => {
    expect(lowercaseOutsideQuotes("Bad “Name")).toBe("bad “name");
  });
});
