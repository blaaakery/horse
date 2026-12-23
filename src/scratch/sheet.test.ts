import { describe, expect, it } from "vitest";
import { Sheet, type Result } from "./sheet";

const show = (r: Result): string => (r.kind === "value" ? r.text : r.kind === "error" ? `! ${r.message.replace(/`/g, "")}` : r.kind);
const run = (...lines: string[]) => {
  const s = new Sheet();
  return lines.map((l) => show(s.run(l)));
};
const last = (...lines: string[]) => run(...lines)[lines.length - 1]!;
const u = (body: string) => `\\left.\\mathrm{${body}}\\right.`;
const perKg = `6.674\\times10^{-11}${u("N\\cdot\\frac{m^2}{kg^2}")}`;

describe("arithmetic and precedence", () => {
  it.each([
    ["-x^2", "−9"],
    ["(-x)^2", "9"],
    ["2^{3^2}", "512"],
    ["2^3^2", "512"],
    ["6/2x", "9"], // left to right: (6/2)x
    ["\\frac{6}{2x}", "1"],
    ["2(x+4)", "14"],
    ["2x^2", "18"],
    ["\\left|-x\\right|", "3"],
    ["|x-5|", "2"],
    ["\\left|\\left|x\\right|-5\\right|", "2"],
    ["\\sin2\\pi x", "0"],
    ["\\cos\\pi x", "−1"],
    ["\\sin\\left(\\pi\\right)^2+1", "1"],
    ["\\sin\\frac{\\pi}{2}\\cdot x", "3"],
    ["\\sin^{-1}1", "1.5708"],
    ["\\cos^{-1}\\left(0\\right)", "1.5708"],
    ["\\sin^230^{\\circ}", "0.25"],
    ["0.1+0.2", "0.3"],
    ["0.1+0.2-0.3", "0"],
    ["x^23", "27"], // TeX: only the 2 is the exponent
    ["\\frac12+\\sqrt4", "2.5"],
    ["\\sqrt[3]{-8}", "−2"],
    ["5!", "120"],
    ["\\binom52", "10"],
    ["\\binom{10}{3}", "120"],
    ["\\lfloor\\frac{x}{2}\\rfloor", "1"],
    ["\\lceil\\frac{x}{2}\\rceil", "2"],
    ["\\max(1,x,2)", "3"],
    ["\\log_{2}8+\\ln e^{2}", "5"],
    ["\\sum_{i=1}^{10}i^2", "385"],
    ["\\prod_{k=1}^{5}k", "120"],
    ["\\sum_{i=1}^{3}i+x", "9"],
    ["\\sum_{i=1}^{2}\\sum_{j=1}^{i}j", "4"],
  ])("%s = %s", (latex, answer) => {
    expect(last("x=3", latex)).toBe(answer);
  });

  it("writes big and small answers as powers of ten", () => {
    expect(last("10!")).toBe("3.6288 × 10⁶");
    expect(last("3\\times10^5\\times10^5")).toBe("3 × 10¹⁰");
    expect(last("\\frac{1}{30000}")).toBe("3.3333 × 10⁻⁵");
    expect(last("123456.7")).toBe("123457");
    expect(last("-1.5")).toBe("−1.5");
    expect(last("999999.9999999999")).toBe("1 × 10⁶");
  });
});

describe("calculus", () => {
  it.each([
    ["\\int_0^1x^2\\,dx", "0.33333"],
    ["\\int_0^{\\pi}\\sin x\\,dx", "2"],
    ["\\int_0^{2\\pi}\\sin x\\,dx", "0"],
    ["\\int_1^0x\\,dx", "−0.5"],
    ["\\int_0^1\\frac{1}{\\sqrt{x}}\\,dx", "2"],
    ["\\int_{-\\infty}^{\\infty}e^{-x^2}\\,dx", "1.7725"],
    ["\\int_1^{\\infty}\\frac{1}{x^2}\\,dx", "1"],
    ["\\int_0^{\\infty}x^3e^{-x}\\,dx", "6"],
    ["\\int_0^1\\int_0^1xy\\,dx\\,dy", "0.25"],
    ["\\int_0^2dx", "2"],
    ["\\int_0^1x^2+1\\,dx", "1.3333"],
  ])("%s = %s", (latex, answer) => {
    expect(last(latex)).toBe(answer);
  });

  it("is good to about 1e-9", () => {
    const s = new Sheet();
    s.run("a=\\int_0^{10}e^{-x}\\sin 5x\\,dx");
    const exact = (5 - Math.exp(-10) * (Math.sin(50) + 5 * Math.cos(50))) / 26;
    expect(s.vars.get("a")!.v).toBeCloseTo(exact, 10);
  });

  it("says when an integral diverges", () => {
    expect(last("\\int_1^{\\infty}\\frac{1}{x}\\,dx")).toMatch(/doesn't settle/);
    expect(last("\\int_0^1\\frac{1}{x}\\,dx")).toMatch(/doesn't settle/);
    expect(last("\\int x\\,dx")).toMatch(/both bounds/);
  });

  it("takes a derivative at the value set", () => {
    expect(last("x=3", "\\frac{d}{dx}x^2")).toBe("6");
    expect(last("x=3", "\\frac{d\\left(x^3\\right)}{dx}")).toBe("27");
    expect(last("\\frac{d}{dx}x^2")).toMatch(/x isn't set yet/);
    expect(last("f(x)=x^2", "f'(4)")).toBe("8");
    expect(last("f(x)=x^2", "f^{\\prime}\\left(4\\right)")).toBe("8");
  });
});

describe("names", () => {
  it("sets values, shows results, and keeps ans", () => {
    expect(run("G=6.674\\times10^{-11}", "M=5.972\\times10^{24}", "\\frac{GM}{(6.371\\times10^6)^2}", "ans\\cdot2")).toEqual([
      "set",
      "set",
      "9.8195",
      "19.639",
    ]);
    expect(run("G=6.674e-11", "M=6e24", "\\sqrt{\\frac{GM}{6.771\\times10^6}}")[2]).toBe("7690.3");
  });

  it("reads e notation right after a number, and e alone as Euler's", () => {
    expect(last("6.674e-11")).toBe("6.674 × 10⁻¹¹");
    expect(last("2e3")).toBe("2000");
    expect(last("e^{1}")).toBe("2.7183");
    expect(last("2e")).toBe("5.4366");
  });

  it("handles subscripts and Greek", () => {
    expect(run("v_0=3", "x_{max}=4", "\\theta=2", "v_0x_{max}\\theta")[3]).toBe("24");
  });

  it("defines functions", () => {
    expect(run("f(x)=x^2+1", "f(3)", "2f\\left(1+1\\right)", "g(a,b)=a-b", "g(5,2)")).toEqual(["def", "10", "10", "def", "3"]);
    expect(last("a=2", "f(x)=ax", "a=5", "f(2)")).toBe("10");
    expect(last("f(x)=x", "f(x)=f(x)+1")).toMatch(/can't use itself/);
  });

  it("says what's missing", () => {
    expect(last("\\frac{1}{r}")).toBe("! r isn't set yet. Add a line like r = 5.");
    expect(last("2\\theta")).toMatch(/θ isn't set/);
    expect(last("\\sqrt{\\placeholder{}}")).toMatch(/empty box/);
    expect(last("\\frac{1}{0}")).toMatch(/divides by zero/);
    expect(last("\\sqrt{-1}")).toMatch(/no real value/);
    expect(last("1\\pm2")).toMatch(/two answers/);
    expect(last("2x=4")).toMatch(/doesn't solve/);
  });

  it("takes the right side of an equation from the page", () => {
    const s = new Sheet();
    s.run("G=1");
    s.run("M=8");
    s.run("r=4");
    expect(show(s.run("v=\\sqrt{\\frac{2GM}{r}}", true))).toBe("2");
    expect(show(s.run("\\frac12v^2=\\frac{GM}{r}", true))).toBe("2");
    expect(show(s.run("x+1=", true))).toMatch(/x isn't set/);
  });

  it("handles a trailing = and 5!=", () => {
    expect(last("3+4=")).toBe("7");
    expect(last("5\\ne")).toBe("120");
  });
});

describe("keeping the app quick", () => {
  it("gives up on enormous work instead of hanging", () => {
    expect(last("\\sum_{i=1}^{99999}\\sum_{j=1}^{99999}j")).toMatch(/smaller bounds/);
    expect(last("\\int_0^1\\int_0^1\\frac{1}{x-y}\\,dx\\,dy")).toMatch(/settle|zero/);
  });
  it("shows the value of a typed fraction", () => {
    expect(last("x=\\frac23")).toBe("0.66667");
    expect(last("\\left.\\mathrm{min}\\right.")).toBe("60 s");
    expect(last(`2${u("\\min")}`)).toBe("120 s");
  });
});

describe("symbols from the note", () => {
  const symbols = [
    { name: "G", latex: "G", meaning: "", value: 6.674e-11, unit: "N m^2/kg^2" },
    { name: "M", latex: "M", meaning: "", value: 5.972e24, unit: "kg" },
    { name: "c", latex: "c", meaning: "", value: 3e8, unit: "" },
    { name: "q", latex: "q", meaning: "", value: null, unit: "" },
  ];
  it("are available, and a line can override one", () => {
    const s = new Sheet(symbols);
    expect(show(s.run(`\\frac{GM}{(6.371\\times10^6${u("m")})^2}`))).toBe("9.8195 m/s²");
    expect(show(s.run("G=2"))).toBe("set");
    expect(show(s.run("G+c"))).toBe("3 × 10⁸");
    expect(show(s.run("q"))).toMatch(/q isn't set/);
  });
});

describe("units", () => {
  it.each([
    [`9.8${u("\\frac{m}{s^2}")}`, "9.8 m/s²"],
    [`2${u("kg")}\\cdot9.8${u("\\frac{m}{s^2}")}`, "19.6 N"],
    [`2${u("N")}\\cdot3${u("m")}`, "6 J"],
    [`\\frac{100${u("J")}}{5${u("s")}}`, "20 W"],
    [`1${u("km")}+1${u("m")}`, "1001 m"],
    [`\\sqrt{16${u("m^2")}}`, "4 m"],
    [`90${u("deg")}`, "1.5708"],
    [`\\sin30${u("deg")}`, "0.5"],
    [`1${u("AU")}`, "1.496 × 10¹¹ m"],
    [`2${u("eV")}`, "3.2044 × 10⁻¹⁹ J"],
    [`5${u("ms")}`, "0.005 s"],
    [`1${u("Nm")}`, "1 J"],
    [`3${u("\\Omega")}\\cdot2${u("A")}`, "6 V"],
    [`\\frac{1}{2${u("s")}}`, "0.5 Hz"],
  ])("%s = %s", (latex, answer) => {
    expect(last(latex)).toBe(answer);
  });

  it("won't add m to s", () => {
    expect(last(`1${u("m")}+1${u("s")}`)).toBe("! You can't add m and s.");
    expect(last(`1${u("m")}+1`)).toMatch(/plain number/);
    expect(last(`\\sin1${u("m")}`)).toMatch(/needs a plain number, not m/);
    expect(last(`1${u("apples")}`)).toMatch(/isn't a unit/);
  });

  it("converts with in", () => {
    expect(last(`7672${u("\\frac{m}{s}")}in${u("\\frac{km}{s}")}`)).toBe("7.672 km/s");
    expect(last("v=3600" + u("m"), `v\\in${u("km")}`)).toBe("3.6 km");
    expect(last(`1${u("m")}in${u("s")}`)).toMatch(/can't show/);
  });

  it("shows no unit rather than a wrong one when a value had none", () => {
    expect(run(`G=${perKg}`, `M=5.972\\times10^{24}${u("kg")}`, "r=6.771\\times10^6", "\\sqrt{\\frac{GM}{r}}")[3]).toBe("7672.3");
    expect(last(`G=${perKg}`, `M=5.972\\times10^{24}${u("kg")}`, `r=6.771\\times10^6${u("m")}`, "\\sqrt{\\frac{GM}{r}}")).toBe(
      "7672.3 m/s",
    );
  });

  it("treats a unit-less value as a plain number when the line has a unit", () => {
    expect(last("n=3", `n\\cdot2${u("m")}`)).toBe("6 m");
    // …and as being in the other side's unit when added.
    expect(last("h=5", `y=2${u("m")}`, "h+y")).toBe("7 m");
  });

  it("agrees with known physics", () => {
    // The period of Earth's orbit from Kepler's third law, in days.
    const r = last(
      `G=${perKg}`,
      `M=1.989\\times10^{30}${u("kg")}`,
      `a=1${u("AU")}`,
      `2\\pi\\sqrt{\\frac{a^3}{GM}}in${u("day")}`,
    );
    expect(r).toBe("365.21 day");
    // Escape speed from Earth.
    expect(last("G=6.674e-11", "M=5.972e24", "r=6.371e6", "\\sqrt{\\frac{2GM}{r}}")).toBe("11186");
  });
});

describe("a sum in a line", () => {
  it("ends at + and at =", () => {
    expect(last("b=10", "\\sum_{i=1}^{3}i+b")).toBe("16");
    expect(last("\\sum_{i=1}^{3}i=")).toBe("6");
    expect(last("M_{\\odot}=2", "\\hbar=3", "M_\\odot\\hbar")).toBe("6");
  });
});

describe("never a wrong number that looks right", () => {
  it.each([
    [`100${u("degC")}`, "! horse works in kelvin. For °C, add 273.15 and write K."],
    [`100${u("\\circ C")}`, "! horse works in kelvin. For °C, add 273.15 and write K."],
    [`1${u("gx")}`, "! “gx” isn't a unit horse knows."],
    [`1${u("mum")}`, "1 × 10⁻⁶ m"],
    [`1${u("\\mu m")}`, "1 × 10⁻⁶ m"],
    [`760${u("mmHg")}`, "101325 Pa"],
    [`2${u("kWh")}`, "7.2 × 10⁶ J"],
    ["10^{15}+1-10^{15}", "1"],
    ["0.1+0.2-0.3", "0"],
    ["\\tan\\frac{\\pi}{2}", "! tan has no value there: it divides by zero."],
    ["\\csc\\pi", "! csc has no value there: it divides by zero."],
    ["7!!", "105"],
    ["200!", "! 200! is too big to work with."],
    ["10^{-400}", "! That's too small to work with (under 10⁻³²³)."],
    [`\\lfloor2.5${u("h")}\\rfloor`, "! Rounding needs a plain number, not s."],
    ["\\int_0^1\\frac{dx}{1+x^2}", "0.7854"],
    ["\\int_0^{10^6}e^{-x}dx", "1"],
  ])("%s", (line, want) => expect(last(line)).toBe(want));

  it("d/dx far from zero", () => expect(last("x=10000", "\\frac{d}{dx}\\sin x")).toBe("−0.95216"));
  it("a long sum of 1/n! still works", () => expect(last("\\sum_{n=0}^{200}\\frac{1}{n!}")).toBe("2.7183"));
});
