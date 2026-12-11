import { describe, expect, it } from "vitest";
import { isDigitKey, isVariableAtom } from "./exponent";

describe("a digit after a variable is an exponent (D-013)", () => {
  it("treats letters and Greek letters as variables", () => {
    for (const a of ["x", "y", "A", "n", "\\theta", "\\pi", "\\alpha", "\\Gamma"]) expect(isVariableAtom(a)).toBe(true);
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
