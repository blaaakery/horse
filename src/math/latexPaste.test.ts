import { describe, expect, it } from "vitest";
import { openBlock, splitMath } from "./latexPaste";

const math = (s: string) => splitMath(s).flatMap((p) => (p.kind === "text" ? [] : [`${p.kind}:${p.latex}`]));

describe("finding formulas in pasted text", () => {
  it("reads the four kinds of delimiter", () => {
    expect(math("$x^2$ $$a$$ \\(b\\) \\[c\\]")).toEqual(["inline:x^2", "display:a", "inline:b", "display:c"]);
    expect(math("($n$), $2x$.")).toEqual(["inline:n", "inline:2x"]);
  });

  it("leaves money and lone dollars alone", () => {
    for (const s of ["$5 and $10", "$5/$10", "from $5-$10", "cost: $ 5 $", "a$b$", "US$5 or US$6", "\\$x$", "$x\n$", "$$", "$5 each, or$"]) {
      expect(math(s), s).toEqual([]);
    }
  });

  it("keeps the text around a formula exactly", () => {
    expect(splitMath("if $5 then $y$!")).toEqual([
      { kind: "text", text: "if $5 then " },
      { kind: "inline", latex: "y" },
      { kind: "text", text: "!" },
    ]);
  });

  it("knows a line that opens a block", () => {
    expect(openBlock("$$")).toBe("$$");
    expect(openBlock("\\[ a")).toBe("\\]");
    expect(openBlock("$$a$$")).toBeNull();
  });
});
