import { describe, expect, it } from "vitest";
import { defaultSizePt, fontLabel, parseSizePt, sameToolbarState, type ToolbarState } from "./format";
import { clampIndent, indentFromMargin } from "./indent";

describe("font sizes", () => {
  it("reads points and pixels", () => {
    expect(parseSizePt("14pt")).toBe(14);
    expect(parseSizePt("10.5pt")).toBe(10.5);
    expect(parseSizePt("16px")).toBe(12);
  });

  it("rejects anything else", () => {
    expect(parseSizePt(undefined)).toBeNull();
    expect(parseSizePt("large")).toBeNull();
    expect(parseSizePt("0pt")).toBeNull();
  });

  it("knows each style's default size in points", () => {
    expect(defaultSizePt("default")).toBe(12); // 16 px
    expect(defaultSizePt("h1")).toBe(18); // 24 px
    expect(defaultSizePt("h2")).toBe(13.5); // 18 px
    expect(defaultSizePt("h3")).toBe(12);
  });
});

describe("fontLabel", () => {
  it("defaults to STIX Two Text", () => {
    expect(fontLabel(undefined)).toBe("STIX Two Text");
    expect(fontLabel("")).toBe("STIX Two Text");
  });

  it("strips quotes and fallbacks", () => {
    expect(fontLabel("'Courier New'")).toBe("Courier New");
    expect(fontLabel('"Helvetica Neue", sans-serif')).toBe("Helvetica Neue");
    expect(fontLabel("Arial")).toBe("Arial");
  });
});

describe("indent", () => {
  it("clamps levels to 0–8", () => {
    expect(clampIndent(-1)).toBe(0);
    expect(clampIndent(3)).toBe(3);
    expect(clampIndent(20)).toBe(8);
  });

  it("reads a level back from margin-left", () => {
    expect(indentFromMargin("1in")).toBe(2);
    expect(indentFromMargin("0.5in")).toBe(1);
    expect(indentFromMargin("")).toBe(0);
    expect(indentFromMargin("40px")).toBe(0);
  });
});

describe("sameToolbarState", () => {
  const base: ToolbarState = {
    style: "default",
    font: "STIX Two Text",
    sizePt: 12,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    superscript: false,
    subscript: false,
    align: "left",
    bulletList: false,
    orderedList: false,
  };

  it("compares every field", () => {
    expect(sameToolbarState(base, { ...base })).toBe(true);
    expect(sameToolbarState(base, { ...base, bold: true })).toBe(false);
    expect(sameToolbarState(base, { ...base, align: "center" })).toBe(false);
    expect(sameToolbarState(null, base)).toBe(false);
  });
});
