// The number work behind the evaluator: factorials, binomials, integrals and
// derivatives. Pure functions of numbers, shared by graphs and the scratch pane.

/** Γ(x), Lanczos' approximation (about 15 digits). */
export function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  const c = [
    0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406,
    12.507343278686905, -0.13857109526572012, 9.984369578019572e-06, 1.5056327351493116e-07,
  ];
  const z = x - 1;
  let sum = c[0]!;
  for (let i = 1; i < 9; i++) sum += c[i]! / (z + i);
  const t = z + 7.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * sum;
}

export function factorial(n: number): number {
  if (!Number.isInteger(n)) return gamma(n + 1);
  if (n < 0) return NaN;
  if (n > 170) return Infinity;
  let out = 1;
  for (let k = 2; k <= n; k++) out *= k;
  return out;
}

export function binomial(n: number, k: number): number {
  if (Number.isInteger(n) && Number.isInteger(k) && n >= 0) {
    if (k < 0 || k > n) return 0;
    let out = 1;
    for (let i = 1; i <= Math.min(k, n - k); i++) out = (out * (n - i + 1)) / i;
    return Math.round(out);
  }
  return factorial(n) / (factorial(k) * factorial(n - k));
}

/** n!! = n (n − 2) (n − 4) …, down to 1 or 2. */
export function doubleFactorial(n: number): number {
  if (!Number.isInteger(n) || n < -1) return NaN;
  if (n > 300) return Infinity;
  let out = 1;
  for (let k = n; k > 1; k -= 2) out *= k;
  return out;
}

export function gcd(a: number, b: number): number {
  if (!Number.isInteger(a) || !Number.isInteger(b)) return NaN;
  let [x, y] = [Math.abs(a), Math.abs(b)];
  while (y) [x, y] = [y, x % y];
  return x;
}

// Gauss–Kronrod 7/15: the nodes on [0, 1] side, their Kronrod weights, and the Gauss weights.
const NODES = [0.9914553711208126, 0.9491079123427585, 0.8648644233597691, 0.7415311855993945, 0.5860872354676911, 0.4058451513773972, 0.20778495500789848, 0];
const KRONROD = [0.022935322010529224, 0.06309209262997856, 0.10479001032225019, 0.14065325971552592, 0.1690047266392679, 0.19035057806478542, 0.20443294007529889, 0.20948214108472782];
const GAUSS = [0.1294849661688697, 0.27970539148927664, 0.3818300505051189, 0.4179591836734694];

interface Piece {
  f: (x: number) => number;
  a: number;
  b: number;
  value: number;
  error: number;
  size: number;
}

function piece(f: (x: number) => number, a: number, b: number): Piece {
  const mid = (a + b) / 2;
  const half = (b - a) / 2;
  const centre = f(mid);
  let k = centre * KRONROD[7]!;
  let g = centre * GAUSS[3]!;
  let size = Math.abs(k);
  for (let i = 0; i < 7; i++) {
    const lo = f(mid - half * NODES[i]!);
    const hi = f(mid + half * NODES[i]!);
    k += KRONROD[i]! * (lo + hi);
    size += KRONROD[i]! * (Math.abs(lo) + Math.abs(hi));
    if (i % 2 === 1) g += GAUSS[(i - 1) / 2]! * (lo + hi);
  }
  return { f, a, b, value: k * half, error: Math.abs((k - g) * half), size: size * Math.abs(half) };
}

/** Part of an integral: a function, and where to cut it to begin with. */
interface Stretch {
  f: (x: number) => number;
  cuts: readonly number[];
}

/** Adaptive: keep halving the worst piece until the whole is good to about 1e-10. NaN if it never settles. */
function adaptive(stretches: readonly Stretch[], wide: boolean): number {
  // An integral inside an integral gets fewer tries, or a bad one would hang the app.
  const inside = depth > 0;
  depth++;
  try {
    const parts = inside ? stretches.map(({ f, cuts }) => ({ f, cuts: [cuts[0]!, cuts[cuts.length - 1]!] })) : stretches;
    return refine(parts, inside ? 40 : 600, wide);
  } finally {
    depth--;
  }
}

/** How many integrals we're inside. */
let depth = 0;

function refine(stretches: readonly Stretch[], tries: number, wide: boolean): number {
  const pieces: Piece[] = [];
  for (const { f, cuts } of stretches) {
    for (let i = 1; i < cuts.length; i++) if (cuts[i]! > cuts[i - 1]!) pieces.push(piece(f, cuts[i - 1]!, cuts[i]!));
  }
  for (let n = 0; n < tries; n++) {
    let value = 0;
    let error = 0;
    let size = 0;
    let worst = 0;
    pieces.forEach((p, i) => {
      value += p.value;
      error += p.error;
      size += p.size;
      if (p.error > pieces[worst]!.error) worst = i;
    });
    if (!Number.isFinite(value)) return NaN;
    // Nothing but zeros over a huge stretch: more likely a narrow peak we never hit than a real 0.
    if (size === 0) return wide ? NaN : 0;
    // The second term: an integral that cancels to zero is done when it's zero next to its own size.
    if (error <= Math.max(1e-11 * Math.abs(value), 1e-13 * size, 1e-300)) return Math.abs(value) < 1e-14 * size ? 0 : value;
    const p = pieces[worst]!;
    const mid = (p.a + p.b) / 2;
    if (mid <= p.a || mid >= p.b) break;
    pieces.splice(worst, 1, piece(p.f, p.a, mid), piece(p.f, mid, p.b));
  }
  return NaN;
}

/**
 * Where to look first between a and b: closer and closer in towards both ends
 * (ten times each step), and evenly in between. Starting from one piece would
 * miss anything narrow, like e^(−x) from 0 to a million, and call it 0.
 */
function scales(a: number, b: number): number[] {
  const size = b - a;
  const near = Array.from({ length: 12 }, (_, k) => size * 10 ** (k - 12));
  const even = Array.from({ length: 9 }, (_, k) => size * (0.1 + 0.1 * k));
  return [a, ...near.slice(0, -1).map((x) => a + x), ...even.map((x) => a + x), ...near.slice(0, -1).reverse().map((x) => b - x), b];
}

/** ∫ f from a to b; either end may be infinite. NaN if it diverges or can't be pinned down. */
export function integrate(f: (x: number) => number, a: number, b: number): number {
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a);
  if (a === -Infinity && b === Infinity) return adaptive([...tail(f, 0, -1), ...tail(f, 0, 1)], true);
  if (b === Infinity) return adaptive(tail(f, a, 1), true);
  if (a === -Infinity) return adaptive(tail(f, b, -1), true);
  const cuts = a < 0 && b > 0 ? [...scales(a, 0), ...scales(0, b).slice(1)] : scales(a, b);
  return adaptive([{ f, cuts }], b - a > 1000);
}

/**
 * From `from` to infinity (way 1) or minus infinity (way −1), in two finite
 * parts: the first stretch as it is, and the rest turned inside out, x = 1/u,
 * so that u = 0 is infinity.
 */
function tail(f: (x: number) => number, from: number, way: 1 | -1): Stretch[] {
  const size = Math.max(1, Math.abs(from));
  // A zero stays zero however big the stretch factor.
  const scaled = (x: number, k: number) => {
    const y = f(x);
    return y === 0 ? 0 : y * k;
  };
  return [
    { f: (t) => scaled(from + way * size * t, size), cuts: scales(0, 1) },
    { f: (u) => scaled(from + (way * size) / u, size / (u * u)), cuts: scales(0, 1) },
  ];
}

interface Slope {
  value: number;
  error: number;
}

/** Ridders' method from one starting step: shrink it and extrapolate, keeping the best guess. */
function slopeFrom(f: (x: number) => number, x: number, start: number): Slope {
  const rows: number[][] = [];
  let h = start;
  let value = NaN;
  let error = Infinity;
  for (let i = 0; i < 12; i++, h /= 1.4) {
    const row = [(f(x + h) - f(x - h)) / (2 * h)];
    let fac = 1.96;
    for (let j = 1; j <= i; j++, fac *= 1.96) {
      row[j] = (row[j - 1]! * fac - rows[i - 1]![j - 1]!) / (fac - 1);
      const e = Math.max(Math.abs(row[j]! - row[j - 1]!), Math.abs(row[j]! - rows[i - 1]![j - 1]!));
      if (e <= error) {
        error = e;
        value = row[j]!;
      }
    }
    rows.push(row);
  }
  return { value, error };
}

/**
 * f′(x). One step size can't be trusted (at x = 10000, a step of 500 jumps over
 * many waves of sin x), so it tries smaller and smaller ones until two in a row
 * agree. NaN when they never do, or at a corner like |x| at 0.
 */
export function derivative(f: (x: number) => number, x: number): number {
  const here = f(x);
  if (!Number.isFinite(here)) return NaN;
  const size = Math.abs(x);
  const steps = [
    ...Array.from({ length: 12 }, (_, k) => 10 ** (-2 - k)),
    ...(size > 0 ? Array.from({ length: 8 }, (_, k) => size * 0.05 * 10 ** -k) : []),
  ]
    .filter((h) => h > size * 1e-9)
    .sort((a, b) => b - a);
  let last: Slope | null = null;
  for (const h of steps) {
    const s = slopeFrom(f, x, h);
    const [right, left] = [Math.abs(f(x + h)), Math.abs(f(x - h))];
    if (!Number.isFinite(s.value + right + left)) {
      last = null;
      continue;
    }
    // What rounding in f alone can do to a slope at this step.
    const noise = (2e-15 * Math.max(Math.abs(here), right, left)) / (h / 40);
    const agree = last && Math.abs(s.value - last.value) <= 1e-6 * Math.max(Math.abs(s.value), Math.abs(last.value)) + noise;
    if (last && agree && !corner(f, x, here, h, noise)) {
      const best = s.error < last.error ? s : last;
      return Math.abs(best.value) <= noise ? 0 : best.value;
    }
    last = s;
  }
  return NaN;
}

/** Do the slopes on the two sides stay apart as the step shrinks? */
function corner(f: (x: number) => number, x: number, here: number, h: number, noise: number): boolean {
  const gap = (step: number) => Math.abs((f(x + step) - here) / step - (here - f(x - step)) / step);
  const [wide, near] = [gap(h), gap(h / 10)];
  return near > 100 * noise && near > 0.5 * wide;
}
