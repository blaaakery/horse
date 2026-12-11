import { describe, expect, it } from "vitest";
import { afterAutoExponent, isDigitKey, isVariableAtom } from "./exponent";

describe("a digit after a variable is an exponent (D-013)", () => {
  it("treats letters and Greek letters as variables", () => {
    for (const a of ["x", "y", "A", "n", "\\theta", "\\pi", "\\alpha", "\\Gamma"]) expect(isVariableAtom(a)).toBe(true);
  });

  it("treats upright letters (units) as variables too", () => {
    expect(isVariableAtom("\\mathrm{s}")).toBe(true);
    expect(isVariableAtom("\\mathrm{2}")).toBe(false);
  });

  it("does not treat numbers, operators, functions or structures as variables", () => {
    for (const a of ["2", "+", "=", "", ")", "\\sin", "\\log", "\\cdot", "\\frac{1}{2}", "x^2", "x_1", "\\int"]) {
      expect(isVariableAtom(a)).toBe(false);
    }
  });

  it("only plain digit keys start an exponent", () => {
    for (const k of "0123456789") expect(isDigitKey(k)).toBe(true);
    for (const k of ["a", "!", "@", ".", " ", "Tab", "10"]) expect(isDigitKey(k)).toBe(false);
  });
});

describe("the exponent from a digit closes itself (D-013)", () => {
  const key = (k: string, mods: { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean } = {}) =>
    afterAutoExponent({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...mods });

  it("keeps taking digits", () => {
    for (const k of "0123456789") expect(key(k)).toBe("stay");
  });

  it("closes on any other character, so x2+1 is x²+1", () => {
    for (const k of ["+", "-", "=", "y", "(", "/", ".", ","]) expect(key(k)).toBe("exit");
  });

  it("closes on Space without typing anything else", () => {
    expect(key(" ")).toBe("exit-consume");
  });

  it("waits through a lone Shift, so Shift then + still closes it", () => {
    expect(key("Shift")).toBe("ignore");
    expect(key("Meta")).toBe("ignore");
  });

  it("stops auto-closing when the user steers", () => {
    for (const k of ["Backspace", "ArrowLeft", "ArrowRight", "Enter", "Tab", "Escape", "Delete"]) expect(key(k)).toBe("forget");
    expect(key("z", { metaKey: true })).toBe("forget"); // ⌘Z
  });
});
