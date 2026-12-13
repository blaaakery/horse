import { describe, expect, it } from "vitest";
import { equationMatches } from "./equationSearch";

const KEPLER = "T^2=\\frac{4\\pi^2a^3}{GM}";
const WORK = "W=\\int_0^1 \\frac{GMm}{r^2}\\,dr";

describe("equationMatches", () => {
  it("matches everything when the search is empty", () => {
    expect(equationMatches(KEPLER, "")).toBe(true);
    expect(equationMatches(KEPLER, "   ")).toBe(true);
  });

  it("finds what is written in the formula, ignoring case", () => {
    expect(equationMatches(KEPLER, "gm")).toBe(true);
    expect(equationMatches(KEPLER, "GM")).toBe(true);
    expect(equationMatches(KEPLER, "zeta")).toBe(false);
  });

  it("finds a command by its everyday name", () => {
    expect(equationMatches(WORK, "integral")).toBe(true);
    expect(equationMatches(KEPLER, "integral")).toBe(false);
    expect(equationMatches(KEPLER, "fraction")).toBe(true);
  });

  it("needs every word to match", () => {
    expect(equationMatches(WORK, "integral GM")).toBe(true);
    expect(equationMatches(WORK, "integral zeta")).toBe(false);
  });

  it("doesn't match a different command that only starts the same way", () => {
    expect(equationMatches("a\\integer b", "integral")).toBe(false);
  });

  it("keeps very short words to the written LaTeX", () => {
    expect(equationMatches(KEPLER, "in")).toBe(false);
  });
});
