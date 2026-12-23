import { describe, expect, it } from "vitest";
import spec from "../../spec/commands.json";
import { toOmml } from "./omml";
import { wellFormed } from "./xmlCheck";

const fill = (template: string) => template.replace(/#(\d+)/g, (_, n: string) => "xyzw"[Number(n)] ?? "x");
const empty = (template: string) => template.replace(/#\d+/g, "\\placeholder{}");
const ns = (body: string) => `<root xmlns:m="m" xmlns:w="w">${body}</root>`;
const check = (latex: string) => {
  const out = toOmml(latex);
  expect(wellFormed(ns(out)), `${latex} → ${out}`).toBe(true);
  return out;
};
const text = (omml: string) => [...omml.matchAll(/<m:t[^>]*>([^<]*)<\/m:t>/g)].map((m) => m[1]).join("");

/** What each command with a structure must turn into. */
const STRUCTURE: Record<string, string[]> = {
  int: ["<m:nary>", 'm:val="∫"', "<m:sub>", "<m:sup>"],
  iint: ["<m:nary>", 'm:val="∬"', '<m:subHide m:val="1"/>'],
  oint: ["<m:nary>", 'm:val="∮"'],
  sum: ["<m:nary>", 'm:val="∑"', 'm:val="undOvr"'],
  prod: ["<m:nary>", 'm:val="∏"'],
  lim: ["<m:func>", "<m:limLow>", "<m:lim>"],
  sqrt: ["<m:rad>", '<m:degHide m:val="1"/>'],
  nthroot: ["<m:rad>", "<m:deg><m:r>"],
  frac: ["<m:f>", "<m:num>", "<m:den>"],
  deriv: ["<m:f>"],
  pderiv: ["<m:f>"],
  unit: ['<m:sty m:val="p"/>'],
  text: ['<m:sty m:val="p"/>'],
  vec: ["<m:acc>", 'm:val="\u20d7"'],
  hat: ["<m:acc>", 'm:val="\u0302"'],
  bar: ["<m:acc>", 'm:val="\u0305"'],
  dot: ["<m:acc>"],
  ddot: ["<m:acc>"],
  abs: ["<m:d>", '<m:begChr m:val="|"/>'],
  matrix: ["<m:d>", "<m:m>", "<m:mr>", '<m:count m:val="2"/>'],
  log: ["<m:func>", "<m:sSub>"],
  floor: ["<m:d>", '<m:begChr m:val="⌊"/>', '<m:endChr m:val="⌋"/>'],
  ceil: ["<m:d>", '<m:begChr m:val="⌈"/>'],
  norm: ["<m:d>", '<m:begChr m:val="‖"/>'],
  binom: ["<m:d>", '<m:type m:val="noBar"/>'],
};

describe("every command in spec/commands.json becomes a Word equation", () => {
  for (const c of spec.commands) {
    it(c.trigger, () => {
      const out = check(fill(c.latex));
      expect(out.startsWith("<m:oMath>")).toBe(true);
      for (const part of STRUCTURE[c.trigger] ?? []) expect(out).toContain(part);
      // No LaTeX leaks through, and nothing is left as an unknown command.
      expect(text(out)).not.toContain("\\");
      // With every slot empty it is still valid, and has no placeholder text.
      expect(check(empty(c.latex))).not.toContain("placeholder");
    });
  }

  it("has a symbol for every Greek letter, function and replacement", () => {
    const names = [...spec.greek.letters, ...spec.greek.capitals, ...spec.functions.names];
    const replacements = Object.entries(spec.replacements).filter(([k]) => !k.startsWith("$")).map(([, v]) => v.slice(1));
    for (const name of [...names, ...replacements]) {
      const out = check(`\\${name} x`);
      expect(text(out), name).not.toContain("\\");
    }
  });
});

describe("the shapes horse writes", () => {
  it("puts an integrand up to its dx inside the integral", () => {
    const out = check("\\int_0^1x^2\\,dx=\\frac13");
    expect(out).toMatch(/<m:nary>.*<m:e>.*<m:sSup>.*dx?.*<\/m:e><\/m:nary><m:r>/);
    expect(text(out.slice(out.indexOf("</m:nary>")))).toBe("=13");
  });

  it("nests integrals, each taking its own d", () => {
    const out = check("\\int\\int f\\,dx\\,dy+1");
    expect(out.match(/<m:nary>/g)).toHaveLength(2);
    expect(text(out.slice(out.lastIndexOf("</m:nary>")))).toBe("+1");
  });

  it("ends a sum at the next plus, and reads short arguments like \\frac12", () => {
    const out = check("\\sum_{n=1}^{\\infty}\\frac12+x");
    expect(text(out.slice(out.lastIndexOf("</m:nary>")))).toBe("+x");
    expect(out).toContain("<m:num><m:r>");
  });

  it("keeps unit groups upright, with their fraction", () => {
    const out = check("g=9.8\\left.\\mathrm{\\frac{m}{s^2}}\\right.");
    expect(out).not.toContain("<m:d>");
    expect(out).toMatch(/<m:num><m:r><m:rPr><m:sty m:val="p"\/><\/m:rPr>.*?>m</);
  });

  it("writes degrees and primes as characters", () => {
    expect(text(check("45^{\\circ}"))).toBe("45°");
    expect(text(check("^{\\circ}"))).toBe("°");
    expect(text(check("f^{\\prime}(x)"))).toBe("f′(x)");
  });

  it("applies a function to what follows it", () => {
    expect(check("\\sin x+1")).toMatch(/<m:func><m:fName>.*sin.*<\/m:fName><m:e>.*>x<.*<\/m:e><\/m:func><m:r>/);
    expect(check("\\sin^2\\left(x\\right)")).toContain("<m:fName><m:sSup>");
    expect(check("\\max_{x}f(x)")).toContain("<m:limLow>");
    expect(check("\\sin")).not.toContain("<m:func>");
  });

  it("handles subscripts with superscripts, roots, cases and aligned lines", () => {
    expect(check("x_1^2")).toContain("<m:sSubSup>");
    expect(check("\\sqrt{\\frac{1}{\\sqrt[3]{x}}}").match(/<m:rad>/g)).toHaveLength(2);
    expect(check("\\begin{cases}x & x>0\\\\ -x & x\\le0\\end{cases}")).toContain('<m:begChr m:val="{"/><m:endChr m:val=""/>');
    expect(check("\\begin{aligned}a&=b\\\\c&=d\\end{aligned}")).toContain("<m:eqArr>");
    expect(check("a=b\\\\c=d")).toContain("<m:eqArr>");
    expect(check("\\left.\\frac{dy}{dx}\\right|_{0}")).toContain('<m:begChr m:val=""/><m:endChr m:val="|"/>');
  });

  it("drops empty slots", () => {
    const out = check("\\int_{\\placeholder{}}^{\\placeholder{}}x\\,d\\placeholder{}");
    expect(out).toContain('<m:subHide m:val="1"/><m:supHide m:val="1"/>');
    expect(text(check("x^{\\placeholder{}}"))).toBe("x");
    expect(toOmml("\\placeholder{}")).toBe("");
    expect(toOmml("")).toBe("");
  });

  it("shows an unknown command as text and never breaks the file", () => {
    expect(text(check("a\\wibble b"))).toContain("\\wibble");
    for (const bad of ["{", "}}}", "\\frac{", "\\left(", "\\right)", "x^", "\\begin{pmatrix}", "a<b & \"c\"", "\u0001x", "\\", "{".repeat(5000), "\\sqrt".repeat(3000)]) {
      check(bad);
    }
  });
});

describe("what the math field really produces", () => {
  // Copied from the app: the field's LaTeX after typing each of these.
  const FROM_THE_APP = [
    "\\int_0^1x^2x\\,d\\placeholder{}", "\\int_{\\placeholder{}}^{\\placeholder{}}\\sin x\\,dx", "\\sum_{n=1}^{\\infty}\\frac{1}{n^2}",
    "g=9.8\\left.\\mathrm{\\frac{m}{s^2}}\\right.", "45^{\\circ}", "\\vec{v}", "\\begin{pmatrix}a & b\\\\ c & d\\end{pmatrix}",
    "\\binom{n}{k}", "\\log_2x", "\\left\\lVert x\\right\\rVert", "\\lfloor\\frac{x}{2}\\rfloor", "\\left|x-1\\right|",
    "\\frac{\\left(x+1\\right)}{\\left(x-1\\right)}", "x_{1^2}", "e^{-\\frac{x}{2}}", "\\lim_{x\\to0}\\sin\\frac{x}{x}", "M\\odot",
    "f^{\\prime}\\left(x\\right)", "a\\cdot b\\le c\\to d", "\\left\\lbrace x\\right\\rbrace", "\\left\\lbrack0,1\\right\\rbrack",
    "\\frac{\\partial f}{\\partial x}", "\\sqrt[3]{x}", "\\left.\\mathrm{if}\\right.x", "\\dot{x+\\ddot{y}}", "\\sin^{2x+\\cos^{2x=1}}",
    "\\frac12", "50\\%", "a\\#b\\&c", "x\\ne y", "12.5,3",
  ];

  it.each(FROM_THE_APP)("%s", (latex) => {
    const out = check(latex);
    expect(out).not.toBe("");
    expect(text(out)).not.toMatch(/\\|placeholder/);
  });
});
