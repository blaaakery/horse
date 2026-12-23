// A formula as a tree (equation > integral > lower...), for the structure pane,
// the status bar's breadcrumb and ⌘↑. Pure: no DOM, so it can be unit-tested.
//
// Why not parse the LaTeX? The pane has to say where the caret is, and the
// caret is a MathLive offset. So the tree is built from MathLive's own list of
// items (see slots.ts): getElementInfo(k) gives each item's LaTeX and depth.
// Every branch (a bound, a numerator) starts with an empty marker item one
// level deeper, and the item that owns the branches comes right after them.
//
// An integral's integrand and `dx`, a sum's body and so on are not branches in
// MathLive; they are just the items that follow. They're grouped here.
//
// Nothing here may throw on odd input: an item we don't know is one plain leaf.
import { commandByTrigger, headOf, structureName } from "./structureNames";
import { PLACEHOLDER, type Item } from "./slots";

export interface TreeNode {
  kind: "root" | "struct" | "slot" | "leaf";
  /** "integral", "lower"… "" for plain symbols. */
  label: string;
  /** What to typeset on this row. "" if nothing. */
  latex: string;
  empty: boolean;
  /** Offsets [start, end]: what clicking the row selects. */
  range: [number, number];
  children: TreeNode[];
}

/** What the tree is read from: a MathLive field, or a fake one in tests. */
export interface ItemSource {
  readonly lastOffset: number;
  getElementInfo(offset: number): Item | undefined;
}

// ---------- Offsets to atoms ----------

interface Atom {
  off: number;
  latex: string;
  branches: Branch[];
}

interface Branch {
  marker: number;
  atoms: Atom[];
  last: number;
}

/** Caret offset just before the atom (and everything in it). */
const before = (a: Atom): number => (a.branches.length ? a.branches[0]!.marker - 1 : a.off - 1);

function readBranch(items: readonly Required<Item>[], marker: number, depth: number): [Branch, number] {
  const atoms: Atom[] = [];
  let last = marker;
  let i = marker + 1;
  while (i < items.length) {
    const item = items[i]!;
    if (item.depth < depth || (item.depth === depth && item.latex === "")) break;
    const branches: Branch[] = [];
    while (i < items.length && items[i]!.depth > depth && items[i]!.latex === "") {
      const [branch, next] = readBranch(items, i, items[i]!.depth);
      branches.push(branch);
      i = next;
    }
    const own = items[i];
    if (!own || own.depth !== depth || own.latex === "") {
      if (branches.length === 0) i++; // something we don't understand: step over it
      continue;
    }
    atoms.push({ off: i, latex: own.latex, branches });
    last = i++;
  }
  return [{ marker, atoms, last }, i];
}

function readItems(source: ItemSource): Branch {
  const items: Required<Item>[] = [];
  for (let k = 0; k <= source.lastOffset; k++) {
    const it = source.getElementInfo(k);
    items.push({ latex: it?.latex ?? "", depth: it?.depth ?? 0 });
  }
  return readBranch(items, 0, items[0]?.depth ?? 0)[0];
}

// ---------- Atoms to tree ----------

const RELATION = /^(=|<|>|≤|≥|≠|\\(ne|neq|le|leq|ge|geq|approx|to|rightarrow|Rightarrow|equiv|propto|sim|Leftrightarrow|implies|iff|mapsto|in|ll|gg|lt|gt))$/;
const OPERATOR = /^(\+|-|−|\\(pm|mp|cdot|times|div))$/;
const SPACING = /^\\([,;:!]|quad|qquad| )$/;
const SUBSUP = /^[_^]/;
const DIGIT = /^[0-9.]$/;
const DIFFERENTIAL = /^(d|\\mathrm\{d\}|\\differentialD)$/;
/** Accents: with something simple under them, they're just part of the symbols. */
const ACCENTS = new Set(["vec", "hat", "bar", "dot", "ddot", "tilde", "overline", "overrightarrow"]);
const ROUND = new Set(["left(", "left[", "left{", "leftlbrace"]);
const PAIRS: Record<string, [string, string]> = { "\\lfloor": ["\\rfloor", "floor"], "\\lceil": ["\\rceil", "ceil"] };

/** Put items' LaTeX back together. `\alpha` followed by `x` needs a space. */
function join(parts: readonly string[]): string {
  let out = "";
  for (const p of parts) out += /\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(p) ? ` ${p}` : p;
  return out;
}

const shown = (latex: string): string => latex.split(PLACEHOLDER).join("\\square ");

const leaf = (latex: string, range: [number, number]): TreeNode => ({
  kind: "leaf",
  label: "",
  latex: shown(latex),
  empty: false,
  range,
  children: [],
});

const struct = (label: string, range: [number, number], children: TreeNode[], latex = ""): TreeNode => ({
  kind: "struct",
  label,
  latex: shown(latex),
  empty: false,
  range,
  children,
});

/** A named slot holding `atoms`; `start` is the offset before the first of them. */
function slot(label: string, atoms: readonly Atom[], start: number, end: number): TreeNode {
  const real = atoms.filter((a) => !SPACING.test(a.latex));
  const node: TreeNode = { kind: "slot", label, latex: "", empty: false, range: [start, end], children: [] };
  if (real.length === 0 || (real.length === 1 && real[0]!.latex === PLACEHOLDER)) {
    node.empty = true;
    if (real.length === 1) node.range = [before(real[0]!), real[0]!.off];
    return node;
  }
  const children = group(atoms);
  // Plain content is one row ("lower r₁", "body x+1"); only structures nest.
  if (children.every((c) => c.kind === "leaf")) node.latex = shown(join(real.map((a) => a.latex)));
  else node.children = children;
  return node;
}

const branchSlot = (label: string, b: Branch | undefined, at: number): TreeNode =>
  b ? slot(label, b.atoms, b.marker, b.last) : { kind: "slot", label, latex: "", empty: true, range: [at, at], children: [] };

/** A slot made of the items that follow an operator. */
const rest = (label: string, atoms: readonly Atom[], after: number): TreeNode =>
  slot(label, atoms, after, atoms.length ? atoms[atoms.length - 1]!.off : after);

/** True if there's nothing inside but plain symbols. */
const isPlain = (atoms: readonly Atom[]): boolean =>
  atoms.length > 0 && atoms.some((a) => a.latex !== PLACEHOLDER) && group(atoms).every((c) => c.kind === "leaf");

/** Index of the first item from `from` matching `stop`, or the end. */
function until(atoms: readonly Atom[], from: number, stop: RegExp): number {
  let i = from;
  while (i < atoms.length && !stop.test(atoms[i]!.latex)) i++;
  return i;
}

/** Where a sum's, product's or limit's body ends: at the next + or − (∑ aᵢ + b is (∑ aᵢ) + b), or relation. A sign right after the operator belongs to it. */
function bodyEnd(atoms: readonly Atom[], from: number): number {
  let i = /^(\+|-|−)$/.test(atoms[from]?.latex ?? "") ? from + 1 : from;
  while (i < atoms.length && !RELATION.test(atoms[i]!.latex) && !/^(\+|-|−|\\(pm|mp))$/.test(atoms[i]!.latex)) i++;
  return i;
}

/** Where an integral's `d` is: the one that belongs to it, not to an integral inside it. */
function differential(atoms: readonly Atom[], from: number): number {
  // First the usual `\,d x`, then any `d` with something after it.
  for (const spaced of [true, false]) {
    let nested = 0;
    for (let i = from; i < atoms.length - 1; i++) {
      const a = atoms[i]!;
      if (/^\\i*o?int(?![a-zA-Z])/.test(a.latex)) nested++;
      if (!DIFFERENTIAL.test(a.latex) || (spaced && !SPACING.test(atoms[i - 1]?.latex ?? ""))) continue;
      const next = atoms[i + 1]!.latex;
      if (OPERATOR.test(next) || RELATION.test(next)) continue;
      if (nested === 0) return i;
      nested--;
    }
  }
  return -1;
}

/** Does the operator's LaTeX say it has this bound? Branches come sub first, then sup. */
function bounds(a: Atom, head: string): { sub?: Branch; sup?: Branch } {
  const tail = a.latex.slice(head.length + 1).replace(/^(\\limits|\\nolimits)/, "");
  if (a.branches.length >= 2) return { sub: a.branches[0], sup: a.branches[1] };
  return tail.startsWith("^") ? { sup: a.branches[0] } : { sub: a.branches[0] };
}

/** An operator with bounds or a body that follows it: ∫, ∑, lim, log. Returns the node and how far it read. */
function operator(atoms: readonly Atom[], i: number, head: string): [TreeNode, number] | null {
  const a = atoms[i]!;
  const info = structureName(head);
  if (!info) return null;
  const start = before(a);
  if (head === "int" || head === "iint" || head === "oint") {
    const children: TreeNode[] = [];
    if (head === "int") {
      const { sub, sup } = bounds(a, head);
      children.push(branchSlot(info.slots[0]!, sub, start), branchSlot(info.slots[1]!, sup, start));
    }
    const d = differential(atoms, i + 1);
    let stop = d >= 0 ? d : until(atoms, i + 1, RELATION);
    children.push(rest("body", atoms.slice(i + 1, stop), a.off));
    if (d >= 0) {
      let end = d + 2;
      while (end < atoms.length && atoms[end]!.latex.startsWith("_")) end++; // dr_1
      const slotD = rest("d", atoms.slice(d + 1, end), atoms[d]!.off);
      children.push(slotD);
      stop = end;
    }
    const end = stop > i + 1 ? atoms[stop - 1]!.off : a.off;
    return [struct(info.name, [start, end], children), stop];
  }
  if (head === "sum" || head === "prod") {
    const { sub, sup } = bounds(a, head);
    const stop = bodyEnd(atoms, i + 1);
    const children = [
      branchSlot(info.slots[0]!, sub, start),
      branchSlot(info.slots[1]!, sup, start),
      rest("body", atoms.slice(i + 1, stop), a.off),
    ];
    return [struct(info.name, [start, atoms[stop - 1]!.off], children), stop];
  }
  if (head === "lim") {
    const under = a.branches[0];
    if (!under) return null;
    const arrow = under.atoms.findIndex((x) => x.latex === "\\to" || x.latex === "\\rightarrow");
    const stop = bodyEnd(atoms, i + 1);
    const children = [
      ...(arrow < 0
        ? [branchSlot(info.slots[0]!, under, start)]
        : [
            slot(info.slots[0]!, under.atoms.slice(0, arrow), under.marker, under.atoms[arrow]!.off - 1),
            slot(info.slots[1]!, under.atoms.slice(arrow + 1), under.atoms[arrow]!.off, under.last),
          ]),
      rest(info.slots[2]!, atoms.slice(i + 1, stop), a.off),
    ];
    return [struct(info.name, [start, atoms[stop - 1]!.off], children), stop];
  }
  if (head === "log") {
    if (a.branches.length === 0) return null; // plain "log x"
    let stop = i + 1;
    if (ROUND.has(headOf(atoms[stop]?.latex ?? ""))) stop++;
    else while (stop < atoms.length && !RELATION.test(atoms[stop]!.latex) && !OPERATOR.test(atoms[stop]!.latex)) stop++;
    const children = [branchSlot(info.slots[0]!, a.branches[0], start), rest(info.slots[1]!, atoms.slice(i + 1, stop), a.off)];
    return [struct(info.name, [start, atoms[stop - 1]!.off], children), stop];
  }
  return null;
}

/** Cell names (a11, a12…) from the rows and columns written in the LaTeX. */
function cellNames(latex: string, count: number): string[] {
  const body = latex.replace(/^\\begin\{[^}]*\}|\\end\{[^}]*\}$/g, "");
  const columns = Math.max(1, ...body.split("\\\\").map((row) => row.split(/(?<!\\)&/).length));
  return Array.from({ length: count }, (_, i) => `a${Math.floor(i / columns) + 1}${(i % columns) + 1}`);
}

/** `dy/dt`: both halves start with d (or ∂) and there's something to say about the bottom. */
function derivative(a: Atom): TreeNode | null {
  const [top, bottom] = a.branches;
  if (!top || !bottom) return null;
  const d = top.atoms[0]?.latex ?? "";
  if ((!DIFFERENTIAL.test(d) && d !== "\\partial") || bottom.atoms[0]?.latex !== d || bottom.atoms.length < 2) return null;
  const info = commandByTrigger(d === "\\partial" ? "pderiv" : "deriv");
  if (!info) return null;
  const half = (label: string, b: Branch) => slot(label, b.atoms.slice(1), b.atoms[0]!.off, b.last);
  return struct(info.name, [before(a), a.off], [half(info.slots[0]!, top), half(info.slots[1]!, bottom)]);
}

/** A structure that keeps everything in its own branches. Null if it's just a symbol. */
function branched(a: Atom): TreeNode | null {
  if (a.branches.length === 0) return null;
  const head = headOf(a.latex);
  const range: [number, number] = [before(a), a.off];
  const inside = a.branches[0]!;
  if (ACCENTS.has(head) || ROUND.has(head)) {
    if (isPlain(inside.atoms)) return null; // f(x), F⃗: part of the symbols around it
    const info = structureName(head);
    return struct(info?.name ?? (ROUND.has(head) ? "brackets" : head), range, [
      branchSlot(info?.slots[0] ?? "inside", inside, range[0]),
    ]);
  }
  if (head === "left.") {
    // The unit / text group is invisible brackets; a bar after it is "evaluate at".
    const unit = a.latex.endsWith("\\right.");
    const info = structureName(head);
    if (!unit) return struct("brackets", range, [branchSlot("inside", inside, range[0])]);
    const body = slot(info?.slots[0] ?? "text", inside.atoms, inside.marker, inside.last);
    return body.empty
      ? struct(info?.name ?? "unit", range, [body])
      : struct(info?.name ?? "unit", range, [], join(inside.atoms.map((x) => x.latex)));
  }
  if (head.startsWith("begin{")) {
    const names = cellNames(a.latex, a.branches.length);
    const name = head.includes("cases") ? "cases" : "matrix";
    return struct(name, range, a.branches.map((b, i) => branchSlot(names[i]!, b, range[0])));
  }
  if (head === "frac" || head === "dfrac" || head === "tfrac") {
    const d = derivative(a);
    if (d) return d;
  }
  const info = structureName(head === "dfrac" || head === "tfrac" ? "frac" : head);
  // nth root has its own head ("sqrt["), with the index first.
  if (!info || info.slots.length !== a.branches.length) return null;
  return struct(info.name, range, a.branches.map((b, i) => branchSlot(info.slots[i]!, b, range[0])));
}

/** `x^2`, `r_1`, `e^{x}`: what a subscript or power does to what's before it. */
function scripted(a: Atom, start: number): { subOnly: boolean; slots: TreeNode[] } {
  const hasSub = a.latex.startsWith("_") || /^\^(\{.*\}|.|\\[a-zA-Z]+)_/.test(a.latex);
  const hasSup = a.latex.startsWith("^") || a.branches.length > 1 || /^_(\{.*\}|.|\\[a-zA-Z]+)\^/.test(a.latex);
  const [first, second] = a.branches;
  const slots: TreeNode[] = [];
  if (hasSub) slots.push(branchSlot("sub", first, start));
  if (hasSup) slots.push(branchSlot("power", hasSub ? second : first, start));
  return { subOnly: hasSub && !hasSup, slots };
}

/** The rows for a run of items: structures, operators, and plain symbols grouped. */
function group(atoms: readonly Atom[]): TreeNode[] {
  const out: TreeNode[] = [];
  let run: { latex: string; start: number; end: number }[] = [];
  const flush = () => {
    if (run.length) out.push(leaf(join(run.map((r) => r.latex)), [run[0]!.start, run[run.length - 1]!.end]));
    run = [];
  };
  const add = (node: TreeNode) => {
    flush();
    out.push(node);
  };
  let i = 0;
  while (i < atoms.length) {
    const a = atoms[i]!;
    const head = headOf(a.latex);
    if (SPACING.test(a.latex)) {
      i++;
      continue;
    }
    if (SUBSUP.test(a.latex)) {
      attach(a);
      i++;
      continue;
    }
    if (RELATION.test(a.latex) || OPERATOR.test(a.latex)) {
      add(leaf(a.latex, [before(a), a.off]));
      i++;
      continue;
    }
    const op = operator(atoms, i, head);
    if (op) {
      add(op[0]);
      i = op[1];
      continue;
    }
    const pair = PAIRS[a.latex];
    const close = pair ? atoms.findIndex((x, k) => k > i && x.latex === pair[0]) : -1;
    if (pair && close > 0) {
      const info = structureName(pair[1]) ?? structureName(pair[1] === "floor" ? "lfloor" : "lceil");
      add(struct(info?.name ?? pair[1], [before(a), atoms[close]!.off], [rest("argument", atoms.slice(i + 1, close), a.off)]));
      i = close + 1;
      continue;
    }
    const node = branched(a);
    if (node) add(node);
    else run.push({ latex: a.latex, start: before(a), end: a.off });
    i++;
  }
  flush();
  return out;

  function attach(a: Atom): void {
    // Degrees and primes are part of the symbol, not a power.
    const mark = /^\^\{?\\(circ|prime|doubleprime)/.test(a.latex);
    const last = run[run.length - 1];
    if (mark && last) {
      last.latex += a.latex;
      last.end = a.off;
      return;
    }
    const { subOnly, slots } = scripted(a, before(a));
    if (last) {
      // A number takes all its digits (10^-11); a symbol only itself (ab^2).
      let n = 1;
      while (DIGIT.test(last.latex) && DIGIT.test(run[run.length - 1 - n]?.latex ?? "")) n++;
      const base = run.splice(run.length - n, n);
      const latex = join(base.map((b) => b.latex));
      const start = base[0]!.start;
      // A plain subscript is part of the name: r₁, v₀, x_max.
      if (subOnly && slots.every((s) => !s.empty && s.children.length === 0)) {
        run.push({ latex: latex + a.latex, start, end: a.off });
        return;
      }
      const sub = slots.find((s) => s.label === "sub");
      const folded = sub && !sub.empty && sub.children.length === 0 && slots.length > 1;
      const script = folded ? a.latex.replace(/\^.*$/, "") : "";
      add(struct("", [start, a.off], folded ? slots.filter((s) => s !== sub) : slots, latex + script));
      return;
    }
    const previous = out[out.length - 1];
    if (previous?.kind === "struct") {
      previous.children.push(...slots);
      previous.range = [previous.range[0], a.off];
    } else if (previous?.kind === "leaf") {
      out.pop();
      add(struct("", [previous.range[0], a.off], slots, previous.latex));
    } else add(struct("", [before(a), a.off], slots));
  }
}

/** The tree of the whole formula. `title` is the top row ("equation (2)"). */
export function buildTree(source: ItemSource, title: string): TreeNode {
  const root = readItems(source);
  return {
    kind: "root",
    label: title,
    latex: "",
    empty: false,
    range: [0, source.lastOffset],
    children: group(root.atoms),
  };
}

// ---------- Where the caret is ----------

function holds(node: TreeNode, p: number): boolean {
  const [a, b] = node.range;
  if (node.kind === "slot") return a <= p && p <= b;
  if (node.kind === "leaf") return a < p && p <= b;
  // Right after a structure isn't in it, unless that's also the end of its last slot.
  return a < p && (p < b || node.children.some((c) => holds(c, p)));
}

/**
 * The rows from the top down to the one the caret (or selection) is on.
 * `from === to` is a plain caret.
 */
export function chainAt(root: TreeNode, from: number, to: number): TreeNode[] {
  if (from !== to) {
    const exact = (node: TreeNode): TreeNode[] | null => {
      for (const c of node.children) {
        const found = exact(c);
        if (found) return [node, ...found];
      }
      return node.range[0] === from && node.range[1] === to ? [node] : null;
    };
    const found = exact(root);
    if (found) return found;
  }
  const chain = [root];
  let node: TreeNode | undefined = root;
  while ((node = node.children.find((c) => holds(c, to)))) chain.push(node);
  return chain;
}

/** ["integral", "lower"]: the names along the chain, without the top row or plain symbols. */
export function namesOf(chain: readonly TreeNode[]): string[] {
  return chain.slice(1).flatMap((n) => (n.kind !== "leaf" && n.label ? [n.label] : []));
}

/** ⌘↑: the next structure out from [from, to], or the whole formula. */
export function outerStructure(root: TreeNode, from: number, to: number): [number, number] {
  const found: [number, number][] = [];
  const visit = (node: TreeNode) => {
    const [a, b] = node.range;
    const bigger = from === to ? holds(node, to) : a <= from && to <= b && b - a > to - from;
    if (node.kind === "struct" && bigger) found.push(node.range);
    node.children.forEach(visit);
  };
  visit(root);
  found.sort((x, y) => x[1] - x[0] - (y[1] - y[0]));
  return found[0] ?? root.range;
}

// ---------- Rows ----------

export interface Row {
  /** Box-drawing lines before the name: "│  └─ ". */
  prefix: string;
  /** The name, padded so siblings' contents line up. */
  label: string;
  node: TreeNode;
}

export function rowsOf(root: TreeNode): Row[] {
  const rows: Row[] = [{ prefix: "", label: root.label, node: root }];
  const walk = (node: TreeNode, indent: string) => {
    const width = Math.max(0, ...node.children.filter((c) => c.kind === "slot").map((c) => c.label.length));
    node.children.forEach((child, i) => {
      const last = i === node.children.length - 1;
      const label = child.kind === "slot" ? child.label.padEnd(width) : child.label;
      rows.push({ prefix: indent + (last ? "└─ " : "├─ "), label, node: child });
      walk(child, indent + (last ? "   " : "│  "));
    });
  };
  walk(root, "");
  return rows;
}
