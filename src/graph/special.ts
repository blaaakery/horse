// The points worth knowing about on a curve, found numerically: where it
// crosses zero, its peaks and dips, and where two curves meet. Pure.
export type F = (x: number) => number;

const SCAN = 800;

function scan(f: F, a: number, b: number, n = SCAN): { x: number[]; y: number[] } {
  const x = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  return { x, y: x.map(f) };
}

function bisect(f: F, lo: number, hi: number): number {
  let flo = f(lo);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (fm < 0 === flo < 0) {
      lo = mid;
      flo = fm;
    } else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The lowest (sign 1) or highest (sign −1) point between lo and hi. */
function golden(f: F, lo: number, hi: number, sign: 1 | -1): number {
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 60; i++) {
    const a = hi - g * (hi - lo);
    const b = lo + g * (hi - lo);
    if (sign * f(a) < sign * f(b)) hi = b;
    else lo = a;
  }
  return (lo + hi) / 2;
}

/** Snap float noise: 1.4142135623 stays, 2.0000000001 becomes 2. */
export function clean(x: number, span: number): number {
  if (Math.abs(x) < span * 1e-7) return 0;
  const r = Number(x.toPrecision(7));
  return Math.abs(r - x) < span * 1e-7 ? r : x;
}

export interface Extremum {
  x: number;
  y: number;
  kind: "min" | "max";
}

/** Peaks and dips of f between a and b (a pole isn't one). */
export function extrema(f: F, a: number, b: number, n = SCAN): Extremum[] {
  const { x, y } = scan(f, a, b, n);
  const out: Extremum[] = [];
  for (let i = 1; i < n; i++) {
    const [p, c, q] = [y[i - 1]!, y[i]!, y[i + 1]!];
    if (!Number.isFinite(p) || !Number.isFinite(c) || !Number.isFinite(q)) continue;
    const kind = c < p && c <= q ? "min" : c > p && c >= q ? "max" : null;
    if (!kind) continue;
    const at = golden(f, x[i - 1]!, x[i + 1]!, kind === "min" ? 1 : -1);
    const v = f(at);
    // Near a real peak the curve is no steeper than what the samples saw.
    if (!Number.isFinite(v) || Math.abs(v - c) > 2 * (Math.abs(c - p) + Math.abs(c - q)) + 1e-9) continue;
    out.push({ x: clean(at, b - a), y: v, kind });
  }
  return out;
}

/** Where f is zero between a and b, including where it only touches zero. */
export function zeros(f: F, a: number, b: number, n = SCAN): number[] {
  const { x, y } = scan(f, a, b, n);
  const size = Math.max(1e-300, median(y.filter(Number.isFinite).map(Math.abs)));
  // Flat at zero over a stretch is not a list of zeros.
  if (y.filter((v) => v === 0).length > 5) return [];
  const found: number[] = [];
  for (let i = 0; i <= n; i++) {
    const v = y[i]!;
    if (v === 0) found.push(x[i]!);
    else if (i > 0 && v * y[i - 1]! < 0) {
      const at = bisect(f, x[i - 1]!, x[i]!);
      // A jump through infinity changes sign too, but the value there is big.
      if (Math.abs(f(at)) <= Math.min(Math.abs(v), Math.abs(y[i - 1]!)) * 0.5) found.push(at);
    }
  }
  for (const e of extrema(f, a, b, n)) if (Math.abs(e.y) <= size * 1e-8) found.push(e.x);
  const near = (b - a) / n / 2;
  return found
    .map((v) => clean(v, b - a))
    .sort((p, q) => p - q)
    .filter((v, i, all) => i === 0 || v - all[i - 1]! > near);
}

function median(v: number[]): number {
  const s = [...v].sort((p, q) => p - q);
  return s[Math.floor(s.length / 2)] ?? 0;
}

export interface Special {
  x: number;
  y: number;
  kind: "zero" | "min" | "max" | "y-intercept" | "intersection" | "point";
}

/** Every special point of some y = f(x) curves (and vertical lines) between a and b. */
export function specialPoints(curves: readonly F[], a: number, b: number, verticals: readonly number[] = []): Special[] {
  const out: Special[] = [];
  curves.forEach((f, i) => {
    for (let j = i + 1; j < curves.length; j++) {
      const g = curves[j]!;
      for (const x of zeros((v) => f(v) - g(v), a, b)) out.push({ x, y: f(x), kind: "intersection" });
    }
    for (const x of verticals) {
      const y = f(x);
      if (x >= a && x <= b && Number.isFinite(y)) out.push({ x, y, kind: "intersection" });
    }
    const roots = zeros(f, a, b);
    for (const x of roots) out.push({ x, y: 0, kind: "zero" });
    for (const e of extrema(f, a, b)) if (!roots.some((r) => Math.abs(r - e.x) < (b - a) / SCAN)) out.push(e);
    if (a <= 0 && b >= 0 && Number.isFinite(f(0))) out.push({ x: 0, y: f(0), kind: "y-intercept" });
  });
  return out.filter((p) => Number.isFinite(p.y));
}
