import { describe, expect, it } from "vitest";
import { compile } from "../graph/evaluate";
import { CONSTANTS, searchConstants, withConstant } from "./constants";
import { nameToLatex, parseLetter, readFormula, undefinedLetters } from "./letters";
import { formatValue, parseValue } from "./symbolValue";

const names = (latex: string) => readFormula(latex).uses.map((l) => l.name);
const missing = (...formulas: string[]) => undefinedLetters(formulas, []).map((l) => l.name);

describe("letters", () => {
  it("spells names the way the graph evaluator does", () => {
    const latex = "v_0+x_{\\max}+\\theta+M_{\\odot}+k_{B}";
    expect(names(latex)).toEqual(["v_0", "x_max", "theta", "M_odot", "k_B"]);
    expect([...compile("v_0+x_{\\max}+\\theta+k_{B}").names]).toEqual(["v_0", "x_max", "theta", "k_B"]);
  });

  it("defines what's left of the equals sign", () => {
    expect(missing("W=\\int_{r_1}^{r_2}F\\,dr")).toEqual(["r_1", "r_2", "F"]);
    expect(missing("f(x)=x^2+a")).toEqual(["a"]);
    expect(missing("f(x)=1", "y=f(x)")).toEqual([]);
  });

  it("leaves out indexes, variables of integration and constants", () => {
    expect(missing("\\sum_{i=1}^{n}a_i i")).toEqual(["n", "a_i"]);
    expect(missing("\\int_0^1 kx\\,dx")).toEqual(["k"]);
    expect(missing("\\lim_{h\\to0}h")).toEqual([]);
    expect(missing("e^{i\\pi}+d")).toEqual(["d"]);
    expect(missing("\\frac{dx}{dt}")).toEqual(["x"]);
    expect(missing("x\\,dx")).toEqual(["x"]);
  });

  it("skips units, words and function names, and reads through accents", () => {
    expect(missing("9.8\\left.\\mathrm{m}/\\mathrm{s}^2\\right.+\\sin\\theta+\\text{if}+\\mathbb{R}")).toEqual(["theta"]);
    expect(missing("\\vec{F}+\\Delta T+\\left(v'\\right)^{n}")).toEqual(["F", "T", "v", "n"]);
    expect(missing("\\placeholder{}+x_{\\placeholder{}}")).toEqual(["x"]);
  });

  it("knows which symbols the note has", () => {
    expect(undefinedLetters(["GMm"], ["G", "M"]).map((l) => l.name)).toEqual(["m"]);
  });

  it("reads a typed letter", () => {
    expect(parseLetter("v_0")).toEqual({ name: "v_0", latex: "v_{0}" });
    expect(parseLetter("theta")).toEqual({ name: "theta", latex: "\\theta" });
    expect(parseLetter("M_\\odot")).toEqual({ name: "M_odot", latex: "M_{\\odot}" });
    expect(parseLetter("x_{max}")?.latex).toBe("x_{\\mathrm{max}}");
    expect(parseLetter("two words")).toBeNull();
    expect(parseLetter("")).toBeNull();
    expect(nameToLatex("hbar")).toBe("\\hbar");
  });
});

describe("values", () => {
  it("accepts the ways people write big and small numbers", () => {
    for (const t of ["6.674e-11", "6.674×10^-11", "6.674 x 10^{-11}", "6.674*10^-11", "6.674·10^−11"])
      expect(parseValue(t)).toBe(6.674e-11);
    expect(parseValue("10^8")).toBe(1e8);
    expect(parseValue("-3.5")).toBe(-3.5);
    expect(parseValue("")).toBeNull();
    expect(parseValue("6.674 N")).toBeUndefined();
    expect(parseValue("1e999")).toBeUndefined();
    expect(formatValue(1.98841e30)).toBe("1.98841e30");
  });
});

describe("constants", () => {
  it("has one of each, spelled as formulas would", () => {
    expect(new Set(CONSTANTS.map((c) => c.name)).size).toBe(CONSTANTS.length);
    for (const c of CONSTANTS) expect(readFormula(c.latex).uses.map((l) => l.name), c.name).toEqual([c.name]);
  });

  it("searches, and never overwrites your own number", () => {
    expect(searchConstants("sun mass").map((c) => c.name)).toEqual(["M_odot"]);
    const G = CONSTANTS[0]!;
    expect(withConstant(undefined, G)?.value).toBe(6.6743e-11);
    expect(withConstant({ ...G, value: 7 }, G)).toBeNull();
    expect(withConstant({ ...G, value: null, meaning: "mine" }, G)?.meaning).toBe("mine");
  });

  it("doesn't call the d of a half-typed integral a letter", () => {
    const uses = readFormula("W=\\int_{\\placeholder{}}^{\\placeholder{}}\\placeholder{}\\,d\\placeholder{}").uses;
    expect(uses.map((l) => l.name)).toEqual(["W"]);
  });
});
