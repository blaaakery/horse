// Units for the scratch pane and graphs: what "m/s^2" or a unit group typed
// with `unit` (\left.\mathrm{…}\right., D-015) means, and how an answer's
// units are written back. Pure: no DOM, no MathLive.
//
// Everything is converted to SI as soon as it's read, so a quantity is a
// number plus the powers of the seven SI base units.

/** Powers of [m, kg, s, A, K, mol, cd]. */
export type Dims = readonly number[];

export const NO_DIMS: Dims = [0, 0, 0, 0, 0, 0, 0];

export interface Unit {
  /** Multiply by this to get SI. */
  factor: number;
  dims: Dims;
}

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

export class UnitError extends Error {}

export const isDimensionless = (d: Dims): boolean => d.every((x) => Math.abs(x) < 1e-9);
export const sameDims = (a: Dims, b: Dims): boolean => a.every((x, i) => Math.abs(x - b[i]!) < 1e-9);
export const addDims = (a: Dims, b: Dims, sign = 1): Dims => a.map((x, i) => x + sign * b[i]!);
export const scaleDims = (a: Dims, k: number): Dims => a.map((x) => x * k);

const d = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dims => [m, kg, s, A, K, mol, cd];

interface Def extends Unit {
  /** Takes SI prefixes (km, mg, GPa). */
  prefix: boolean;
}

const unit = (factor: number, dims: Dims, prefix = false): Def => ({ factor, dims, prefix });

const AU = 1.495978707e11;
const UNITS: Record<string, Def> = {
  m: unit(1, d(1), true),
  g: unit(1e-3, d(0, 1), true),
  s: unit(1, d(0, 0, 1), true),
  A: unit(1, d(0, 0, 0, 1), true),
  K: unit(1, d(0, 0, 0, 0, 1), true),
  mol: unit(1, d(0, 0, 0, 0, 0, 1), true),
  cd: unit(1, d(0, 0, 0, 0, 0, 0, 1)),
  Hz: unit(1, d(0, 0, -1), true),
  N: unit(1, d(1, 1, -2), true),
  Pa: unit(1, d(-1, 1, -2), true),
  J: unit(1, d(2, 1, -2), true),
  W: unit(1, d(2, 1, -3), true),
  C: unit(1, d(0, 0, 1, 1), true),
  V: unit(1, d(2, 1, -3, -1), true),
  "Ω": unit(1, d(2, 1, -3, -2), true),
  ohm: unit(1, d(2, 1, -3, -2), true),
  F: unit(1, d(-2, -1, 4, 2), true),
  T: unit(1, d(0, 1, -2, -1), true),
  H: unit(1, d(2, 1, -2, -2), true),
  Wb: unit(1, d(2, 1, -2, -1), true),
  eV: unit(1.602176634e-19, d(2, 1, -2), true),
  L: unit(1e-3, d(3), true),
  l: unit(1e-3, d(3), true),
  atm: unit(101325, d(-1, 1, -2)),
  bar: unit(1e5, d(-1, 1, -2), true),
  min: unit(60, d(0, 0, 1)),
  h: unit(3600, d(0, 0, 1)),
  hr: unit(3600, d(0, 0, 1)),
  day: unit(86400, d(0, 0, 1)),
  d: unit(86400, d(0, 0, 1)),
  yr: unit(3.15576e7, d(0, 0, 1), true), // Julian year
  AU: unit(AU, d(1)),
  au: unit(AU, d(1)),
  pc: unit(3.085677581491367e16, d(1), true),
  ly: unit(9.4607304725808e15, d(1), true),
  "Å": unit(1e-10, d(1)),
  u: unit(1.6605390666e-27, d(0, 1)),
  deg: unit(Math.PI / 180, NO_DIMS),
  rad: unit(1, NO_DIMS, true),
  arcmin: unit(Math.PI / 10800, NO_DIMS),
  arcsec: unit(Math.PI / 648000, NO_DIMS),
  sec: unit(1, d(0, 0, 1)),
  mins: unit(60, d(0, 0, 1)),
  hrs: unit(3600, d(0, 0, 1)),
  days: unit(86400, d(0, 0, 1)),
  yrs: unit(3.15576e7, d(0, 0, 1)),
  Bq: unit(1, d(0, 0, -1), true),
  Gy: unit(1, d(2, 0, -2), true),
  Sv: unit(1, d(2, 0, -2), true),
  lm: unit(1, d(0, 0, 0, 0, 0, 0, 1)),
  lx: unit(1, d(-2, 0, 0, 0, 0, 0, 1)),
  cal: unit(4.184, d(2, 1, -2), true),
  Wh: unit(3600, d(2, 1, -2), true),
  mmHg: unit(133.322387415, d(-1, 1, -2)),
  Torr: unit(101325 / 760, d(-1, 1, -2)),
  torr: unit(101325 / 760, d(-1, 1, -2)),
  psi: unit(6894.757293168, d(-1, 1, -2)),
  erg: unit(1e-7, d(2, 1, -2)),
  dyn: unit(1e-5, d(1, 1, -2)),
  amu: unit(1.6605390666e-27, d(0, 1)),
  ft: unit(0.3048, d(1)),
  mi: unit(1609.344, d(1)),
  mph: unit(0.44704, d(1, 0, -1)),
  lb: unit(0.45359237, d(0, 1)),
  gal: unit(3.785411784e-3, d(3)),
  hp: unit(745.69987158227, d(2, 1, -3)),
};

/**
 * Units that are often written stuck together (Nm, kgK, kWh). Only these make a
 * product without a space: letting any two did turn "degC" into degrees times
 * coulombs, and "gal" into gram-attolitres.
 */
const STICKS = new Set([
  "N", "kN", "m", "cm", "mm", "km", "s", "h", "yr", "kg", "g", "K", "mol", "J", "kJ", "Pa", "V", "A", "mA", "W", "kW", "MW", "GW", "C", "T", "Hz", "eV", "Mpc", "pc",
]);

const PREFIXES: Record<string, number> = {
  Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 1e1,
  d: 1e-1, c: 1e-2, m: 1e-3, "µ": 1e-6, "μ": 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, a: 1e-18,
};

/** One name, with or without a prefix: "kg", "ms", "GPa". */
export function lookupUnit(name: string): Unit | null {
  // μ typed as its name: mum is a micrometre, mus a microsecond.
  if (/^mu./.test(name)) return lookupUnit(`µ${name.slice(2)}`);
  if (has(UNITS, name)) return UNITS[name]!;
  for (const [p, k] of Object.entries(PREFIXES)) {
    const rest = name.slice(p.length);
    if (name.startsWith(p) && has(UNITS, rest) && UNITS[rest]!.prefix) {
      return { factor: k * UNITS[rest]!.factor, dims: UNITS[rest]!.dims };
    }
  }
  return null;
}

/** A run of letters is one unit ("ms") or else several stuck together ("Nm"): the fewest that fit. */
function segment(run: string): Unit[] | null {
  if (/^(deg|°)[CF]$/.test(run)) throw new UnitError("horse works in kelvin. For °C, add 273.15 and write K.");
  const whole = lookupUnit(run);
  if (whole) return [whole];
  const best: (Unit[] | null)[] = [[]];
  for (let end = 1; end <= run.length; end++) {
    best[end] = null;
    for (let start = 0; start < end; start++) {
      const head = best[start];
      if (!head) continue;
      const name = run.slice(start, end);
      const u = STICKS.has(name) ? lookupUnit(name) : null;
      if (u && (!best[end] || head.length + 1 < best[end]!.length)) best[end] = [...head, u];
    }
  }
  return best[run.length] ?? null;
}

/** MathLive's LaTeX inside a unit group, as plain text: \frac{m}{s^2} -> (m)/(s^2). */
export function latexToUnitText(latex: string): string {
  let i = 0;
  const read = (): string => {
    let out = "";
    while (i < latex.length) {
      const c = latex[i]!;
      if (c === "}") return out;
      if (c === "{") {
        i++;
        out += read();
        i++;
      } else if (c === "^") {
        i++;
        const exp = latex[i] === "{" ? (i++, read()) : (latex[i] ?? "");
        i++;
        out += exp.includes("\\circ") || exp === "deg" ? "deg" : `^(${exp})`;
      } else if (c === "\\") {
        const m = /^\\([A-Za-z]+|.)/.exec(latex.slice(i))!;
        i += m[0].length;
        const name = m[1]!;
        // The space that only ends a command: "\\mu m" is µm.
        while (/[a-zA-Z]/.test(name) && latex[i] === " ") i++;
        if (name === "frac" || name === "dfrac" || name === "tfrac") {
          const top = arg();
          const bottom = arg();
          out += ` (${top})/(${bottom}) `;
        } else if (name === "cdot" || name === "times") out += "*";
        else if (name === "Omega") out += "Ω";
        else if (name === "mu") out += "µ";
        else if (name === "circ" || name === "degree") out += "deg";
        else if (name === "placeholder") throw new UnitError("Fill in the empty box.");
        else if ([",", ";", ":", " ", "quad"].includes(name)) out += " ";
        else if (!["mathrm", "text", "mathit", "operatorname", "left", "right", "!"].includes(name)) {
          // "min" and "pm" turn into commands as they're typed; in a unit they're still those letters.
          out += name;
        }
        // \mathrm, \text, \left, \right: the contents follow and are read as usual.
      } else {
        out += c === "~" ? " " : c === "−" ? "-" : c;
        i++;
      }
    }
    return out;
  };
  const arg = (): string => {
    if (latex[i] !== "{") return latex[i++] ?? "";
    i++;
    const inner = read();
    i++;
    return inner;
  };
  return read();
}

/** A unit group as you'd write it on one line: "km/s", "m/s²". */
export function prettyUnit(source: string): string {
  return (source.includes("\\") || source.includes("{") ? latexToUnitText(source) : source)
    .replace(/\(([A-Za-zµΩÅ]+)\)/g, "$1")
    .replace(/\^\(2\)/g, "²")
    .replace(/\^\(3\)/g, "³")
    .replace(/\^\(([^()]*)\)/g, "^$1")
    .replace(/\*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Read a unit written as text ("N m^2/kg^2", "J/(kg K)") or as LaTeX. After
 * a "/", everything written next to it is underneath too, until a "*".
 */
export function parseUnit(source: string): Unit {
  const s = source.includes("\\") || source.includes("{") ? latexToUnitText(source) : source;
  const shown = prettyUnit(s);
  const bad = () => new UnitError(`“${shown}” isn't a unit horse knows.`);
  let i = 0;
  const space = () => {
    while (/\s/.test(s[i] ?? "")) i++;
  };
  const exponent = (): number => {
    const m = /^\s*\(?\s*(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?\s*\)?/.exec(s.slice(i));
    if (!m) throw bad();
    i += m[0].length;
    return Number(m[1]) / Number(m[2] ?? 1);
  };
  const power = (u: Unit): Unit => {
    space();
    let n = 1;
    if (s[i] === "^") {
      i++;
      n = exponent();
    } else if (s[i] === "²" || s[i] === "³") n = s[i++] === "²" ? 2 : 3;
    return n === 1 ? u : { factor: u.factor ** n, dims: scaleDims(u.dims, n) };
  };
  const times = (a: Unit, b: Unit, sign: number): Unit => ({
    factor: a.factor * b.factor ** sign,
    dims: addDims(a.dims, b.dims, sign),
  });
  const product = (): Unit => {
    let acc: Unit = { factor: 1, dims: NO_DIMS };
    let sign = 1;
    let any = false;
    for (;;) {
      space();
      const c = s[i];
      if (c === undefined || c === ")") break;
      if (c === "*" || c === "·") {
        i++;
        sign = 1;
      } else if (c === "/") {
        i++;
        sign = -1;
      } else if (c === "(") {
        i++;
        const inner = product();
        if (s[i++] !== ")") throw bad();
        acc = times(acc, power(inner), sign);
        any = true;
      } else if (c === "1") {
        i++;
        any = true;
      } else {
        const m = /^[A-Za-zµμΩÅ]+/.exec(s.slice(i));
        const parts = m && segment(m[0]);
        if (!m || !parts) throw bad();
        i += m[0].length;
        // A power after "Nm" belongs to the last unit only.
        parts.forEach((u, k) => (acc = times(acc, k === parts.length - 1 ? power(u) : u, sign)));
        any = true;
      }
    }
    if (!any) throw bad();
    return acc;
  };
  const out = product();
  if (i < s.length) throw bad();
  return out;
}

// ---------- Writing units back ----------

type Parts = [string, number][];
const BASE = ["m", "kg", "s", "A", "K", "mol", "cd"];
const DERIVED = ["N", "J", "W", "Pa", "C", "V", "Ω", "T", "F", "H", "Wb"];

/** Compound units people expect to see written a certain way. */
const FAMILIAR: Parts[] = [
  [["m", 1], ["s", -1]],
  [["m", 1], ["s", -2]],
  [["kg", 1], ["m", -3]],
  [["m", 2], ["s", -1]],
  [["m", 3], ["s", -2]],
  [["kg", 1], ["m", 1], ["s", -1]],
  [["J", 1], ["s", 1]],
  [["J", 1], ["K", -1]],
  [["J", 1], ["kg", -1]],
  [["N", 1], ["m", 2], ["kg", -2]],
  [["W", 1], ["m", -2]],
  [["N", 1], ["m", -1]],
  [["Hz", 1]],
];

const dimsOf = (parts: Parts): Dims =>
  parts.reduce((acc, [name, n]) => addDims(acc, scaleDims(UNITS[name === "kg" ? "g" : name]!.dims, n)), NO_DIMS);

const baseParts = (dims: Dims): Parts => BASE.flatMap((b, i) => (Math.abs(dims[i]!) < 1e-9 ? [] : [[b, dims[i]!] as [string, number]]));

const cost = (p: Parts): number => p.reduce((n, [, e]) => n + 1 + Math.abs(e) - 1 + (e < 0 ? 0.25 : 0), 0);

/** The simplest familiar way to write these dimensions, as [unit, power] pairs. */
export function unitParts(dims: Dims): Parts {
  if (isDimensionless(dims)) return [];
  const familiar = FAMILIAR.find((p) => sameDims(dimsOf(p), dims));
  if (familiar) return familiar;
  let best = baseParts(dims);
  let bestCost = cost(best);
  for (const name of DERIVED) {
    for (const n of [1, -1, 2]) {
      const rest = baseParts(addDims(dims, UNITS[name]!.dims, -n));
      const parts: Parts = [[name, n], ...rest];
      // A named unit has to save real work, or plain m, kg, s are clearer.
      if (cost(parts) + 1 < bestCost) {
        best = parts;
        bestCost = cost(parts) + 1;
      }
    }
  }
  return best;
}

const SUPER: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
const num = (n: number) => String(Number(n.toFixed(3)));
const superscript = (n: number) => (Number.isInteger(n) ? [...String(n)].map((c) => SUPER[c]!).join("") : `^${num(n)}`);

/** Split into top and bottom; with nothing on top, the negative powers stay. */
function fraction(parts: Parts): { top: Parts; bottom: Parts } {
  const top = parts.filter(([, n]) => n > 0);
  if (top.length === 0) return { top: parts, bottom: [] };
  return { top, bottom: parts.filter(([, n]) => n < 0).map(([u, n]) => [u, -n]) };
}

/** "m/s²", "N m²/kg²". "" for a plain number. */
export function unitText(dims: Dims): string {
  const { top, bottom } = fraction(unitParts(dims));
  const join = (p: Parts) => p.map(([u, n]) => u + (n === 1 ? "" : superscript(n))).join(" ");
  if (bottom.length === 0) return join(top);
  const under = join(bottom);
  return `${join(top)}/${bottom.length > 1 ? `(${under})` : under}`;
}

/** The same as a unit group, ready to go in a formula (D-015). "" for a plain number. */
export function unitLatex(dims: Dims): string {
  const { top, bottom } = fraction(unitParts(dims));
  if (top.length === 0) return "";
  const join = (p: Parts) =>
    p.map(([u, n]) => (u === "Ω" ? "\\Omega" : u) + (n === 1 ? "" : `^{${num(n)}}`)).join("\\cdot ");
  const body = bottom.length === 0 ? join(top) : `\\frac{${join(top)}}{${join(bottom)}}`;
  return `\\left.\\mathrm{${body}}\\right.`;
}
