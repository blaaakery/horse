// Turns a curve into line segments that look right: more points where it
// bends, a break (not a fake vertical line) where it jumps, and the line
// carried right up to where the formula stops having a value. Pure.

export type Point = [number, number];

export interface Frame {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

/** How fine the sampling is: deviation allowed (px), longest unchecked step (px), halvings, evaluations. */
const FLAT = 0.25;
const STEP = 3;
const DEPTH = 12;
const BUDGET = 40000;

/**
 * Sample a curve `at(t)` for t from `from` to `to`. `width` × `height` is the
 * picture in pixels showing `frame`; `steps` is the number of even samples
 * before refining. Returns lines in the formula's own numbers.
 */
export function sample(
  at: (t: number) => Point | null,
  from: number,
  to: number,
  frame: Frame,
  width: number,
  height: number,
  steps: number,
): Point[][] {
  const sx = width / (frame.xmax - frame.xmin);
  const sy = height / (frame.ymax - frame.ymin);
  const lines: Point[][] = [];
  let line: Point[] = [];
  let budget = BUDGET;

  const value = (t: number): Point | null => {
    const p = at(t);
    return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null;
  };
  const flush = () => {
    if (line.length > 1) lines.push(line);
    line = [];
  };
  const push = (p: Point) => {
    const last = line[line.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) line.push(p);
  };
  /** Both ends past the same edge: nothing to see, so no need to look closer. */
  const unseen = (a: Point, b: Point) =>
    (a[0] < frame.xmin && b[0] < frame.xmin) ||
    (a[0] > frame.xmax && b[0] > frame.xmax) ||
    (a[1] < frame.ymin && b[1] < frame.ymin) ||
    (a[1] > frame.ymax && b[1] > frame.ymax);
  const length = (a: Point, b: Point) => Math.hypot((b[0] - a[0]) * sx, (b[1] - a[1]) * sy);

  const segment = (ta: number, a: Point | null, tb: number, b: Point | null, depth: number) => {
    const deeper = depth < DEPTH && budget > 0;
    if (!a && !b) {
      // Maybe the formula has a value only somewhere between (look a little).
      if (depth < 3 && budget > 0) {
        const tm = (ta + tb) / 2;
        budget--;
        const m = value(tm);
        if (m) {
          segment(ta, a, tm, m, depth + 1);
          segment(tm, m, tb, b, depth + 1);
          return;
        }
      }
      flush();
      return;
    }
    if (a && b && unseen(a, b)) {
      push(a);
      push(b);
      return;
    }
    const tm = (ta + tb) / 2;
    if (a && b) {
      const long = length(a, b);
      if (deeper) {
        budget--;
        const m = value(tm);
        const bent = !m || Math.hypot((m[0] - (a[0] + b[0]) / 2) * sx, (m[1] - (a[1] + b[1]) / 2) * sy) > FLAT;
        if (bent || long > STEP) {
          segment(ta, a, tm, m, depth + 1);
          segment(tm, m, tb, b, depth + 1);
          return;
        }
      }
      push(a);
      // Still far apart after all that halving: it's a jump, not a line.
      if (depth >= DEPTH && long > STEP) flush();
      push(b);
      return;
    }
    // One end has a value: home in on where it stops.
    if (deeper) {
      budget--;
      const m = value(tm);
      segment(ta, a, tm, m, depth + 1);
      segment(tm, m, tb, b, depth + 1);
      return;
    }
    if (a) {
      push(a);
      flush();
    } else if (b) {
      flush();
      push(b);
    }
  };

  let ta = from;
  let a = value(from);
  for (let i = 1; i <= steps; i++) {
    const tb = from + ((to - from) * i) / steps;
    const b = value(tb);
    segment(ta, a, tb, b, 0);
    ta = tb;
    a = b;
  }
  flush();
  return lines;
}
