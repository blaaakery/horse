// LaTeX → OMML, Word's own equation markup, so exported formulas stay real
// equations you can click into and edit (not pictures). Reads the tree from
// tex.ts. It also works out what LaTeX leaves unsaid: what an integral or sum
// covers, and what a function like sin applies to.
import { parseTex, toRows, type MathStyle, type TexNode } from "./tex";
import { has } from "./texSymbols";
import { xml } from "./xml";

type Style = MathStyle & { nor?: boolean };
/** Text is kept unrendered until the end so neighbouring runs can be joined. */
type Piece = { rpr: string; text: string } | string;

const INTEGRALS = new Set(["∫", "∬", "∭", "∮"]);
const RELATIONS = new Set([..."=≠<>≤≥≪≫≈≃≅≡∼∝→←↔⇒⇐⇔⟹⟺↦⟶∈∉⊂⊆⊃⊇⊥∥"]);
const BINARY = new Set(["+", "−", "±", "∓"]);
const PUNCT = new Set([",", ";"]);
const PAIRS: Readonly<Record<string, string>> = { "⌊": "⌋", "⌈": "⌉", "{": "}", "[": "]", "⟨": "⟩", "‖": "‖", "|": "|" };

const FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';

function runProps(style: Style): string {
  if (style.nor) return "<m:rPr><m:nor/></m:rPr>";
  const scr = style.scr ? `<m:scr m:val="${style.scr}"/>` : "";
  const sty = style.sty ? `<m:sty m:val="${style.sty}"/>` : "";
  return scr || sty ? `<m:rPr>${scr}${sty}</m:rPr>` : "";
}

const run = (text: string, style: Style = {}): Piece => ({ rpr: runProps(style), text });

function join(pieces: Piece[]): string {
  let out = "";
  let open: { rpr: string; text: string } | null = null;
  const flush = () => {
    if (open?.text) out += `<m:r>${open.rpr}${FONT}<m:t xml:space="preserve">${xml(open.text)}</m:t></m:r>`;
    open = null;
  };
  for (const p of pieces) {
    if (typeof p === "string") {
      flush();
      out += p;
    } else if (open && open.rpr === p.rpr) open.text += p.text;
    else {
      flush();
      open = { ...p };
    }
  }
  flush();
  return out;
}

const tag = (name: string, inner: string) => `<m:${name}>${inner}</m:${name}>`;
const val = (name: string, value: string) => `<m:${name} m:val="${xml(value)}"/>`;

function isCh(n: TexNode | undefined, set: ReadonlySet<string>): boolean {
  return n?.t === "ch" && set.has(n.c);
}

/** The node a script hangs on, or the node itself. */
const core = (n: TexNode): TexNode => (n.t === "scr" && n.base ? n.base : n);

function isVariable(n: TexNode | undefined): boolean {
  if (!n) return false;
  if (n.t === "ch") return /\p{L}/u.test(n.c);
  if (n.t === "scr") return n.base !== null && isVariable(n.base);
  return n.t === "acc" || n.t === "grp" || n.t === "sty";
}

/** Is nodes[k] the "d" of "dx"? A "d" with nothing after it is one too (its slot was left empty). */
function isDifferential(nodes: TexNode[], k: number): boolean {
  const n = nodes[k];
  const d = (x: TexNode): boolean => (x.t === "ch" && x.c === "d") || (x.t === "sty" && x.body.length === 1 && d(x.body[0]));
  return d(n) && (k + 1 === nodes.length || isVariable(nodes[k + 1]));
}

/** Where the thing an integral or sum covers stops (the index after it). */
function operatorEnd(nodes: TexNode[], from: number, integral: boolean): number {
  let inner = 0;
  for (let k = from; k < nodes.length; k++) {
    const n = nodes[k];
    if (n.t === "nl" || n.t === "align" || isCh(n, RELATIONS)) return k;
    const c = core(n);
    if (integral) {
      if (c.t === "big" && INTEGRALS.has(c.c)) inner++;
      else if (isDifferential(nodes, k)) {
        if (inner === 0) return Math.min(k + 2, nodes.length);
        inner--;
        k++;
      }
    } else if (k > from && (isCh(n, BINARY) || isCh(n, PUNCT))) return k;
  }
  return nodes.length;
}

/** Where a function's argument stops: one bracket or fraction, or a run of letters and numbers. */
function argumentEnd(nodes: TexNode[], from: number): number {
  let k = from;
  while (nodes[k]?.t === "space") k++;
  const first = nodes[k];
  if (!first) return from;
  const c = core(first);
  if (c.t === "fence" || c.t === "frac" || c.t === "grp" || c.t === "sqrt" || c.t === "env") return k + 1;
  if (c.t === "ch" && c.cls === "open") return closing(nodes, k) + 1 || k + 1;
  if (isCh(first, new Set(["("]))) return closing(nodes, k, "(", ")") + 1 || k + 1;
  if (isCh(first, new Set(["−"]))) k++;
  while (k < nodes.length) {
    const n = nodes[k];
    const b = core(n);
    const simple =
      b.t === "acc" || b.t === "sty" || (b.t === "ch" && !b.cls && !RELATIONS.has(b.c) && !BINARY.has(b.c) && !PUNCT.has(b.c) && !"()⋅×÷/".includes(b.c));
    if (!simple || isDifferential(nodes, k)) break;
    k++;
  }
  return k;
}

/** The index of the delimiter closing the one at `from`, or -1. */
function closing(nodes: TexNode[], from: number, open?: string, close?: string): number {
  const first = core(nodes[from]);
  if (first.t !== "ch") return -1;
  const o = open ?? first.c;
  const c = close ?? PAIRS[o];
  let depth = 0;
  for (let k = from; k < nodes.length; k++) {
    const n = core(nodes[k]);
    if (n.t !== "ch") continue;
    if (n.c === c && (close !== undefined || n.cls === "close")) {
      if (--depth === 0) return k;
    } else if (n.c === o && (open !== undefined || n.cls === "open")) depth++;
  }
  return -1;
}

function fence(open: string, close: string, body: TexNode[], style: Style): string {
  const parts: TexNode[][] = [[]];
  let separator = "";
  for (const n of body) {
    if (n.t === "ch" && n.cls === "middle") {
      separator = n.c;
      parts.push([]);
    } else parts[parts.length - 1].push(n);
  }
  const pr = val("begChr", open) + (separator ? val("sepChr", separator) : "") + val("endChr", close);
  return tag("d", tag("dPr", pr) + parts.map((p) => tag("e", math(p, style))).join(""));
}

function matrix(rows: TexNode[][][], style: Style, align: "center" | "left"): string {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const columns = tag("mcs", tag("mc", tag("mcPr", val("count", String(cols)) + val("mcJc", align))));
  const body = rows
    .map((r) => tag("mr", Array.from({ length: cols }, (_, i) => tag("e", math(r[i] ?? [], style))).join("")))
    .join("");
  return tag("m", tag("mPr", columns) + body);
}

/** Lines of an aligned formula; "&" inside an equation array is Word's alignment point. */
function equationArray(rows: TexNode[][][], style: Style): string {
  const lines = rows.map((cells) => {
    const pieces: Piece[] = [];
    cells.forEach((cell, i) => {
      if (i > 0) pieces.push(run("&", style));
      pieces.push(math(cell, style));
    });
    return tag("e", join(pieces));
  });
  return tag("eqArr", lines.join(""));
}

function environment(name: string, rows: TexNode[][][], style: Style): string {
  const brackets: Record<string, [string, string]> = {
    pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"],
  };
  const wrap = (open: string, close: string, inner: string) =>
    tag("d", tag("dPr", val("begChr", open) + val("endChr", close)) + tag("e", inner));
  if (has(brackets, name)) return wrap(...brackets[name], matrix(rows, style, "center"));
  if (name === "cases" || name === "dcases") return wrap("{", "", matrix(rows, style, "left"));
  if (name === "rcases") return wrap("", "}", matrix(rows, style, "left"));
  if (/^(align|aligned|alignat|alignedat|split|gather|gathered|equation|multline|eqnarray)$/.test(name)) return equationArray(rows, style);
  return matrix(rows, style, "center"); // matrix, smallmatrix, array, anything else with rows
}

/** `<m:e>`: the thing an accent, bar or bracket is drawn on. */
function element(body: TexNode[], style: Style): string {
  return tag("e", math(body, style));
}

/** A script's base; a script on nothing gets an invisible base so Word shows no empty box. */
function baseOf(node: TexNode | null, style: Style): string {
  return node ? math([node], style) : join([run("\u200b", style)]);
}

function scripted(n: Extract<TexNode, { t: "scr" }>, style: Style): Piece[] {
  const sub = n.sub && math(n.sub, style);
  const sup = n.sup && math(n.sup, style);
  const only = (c: string) => n.sup?.length && n.sup.every((x) => x.t === "ch" && x.c === c);
  const lead: Piece[] = [];
  let base = n.base;
  // 45^{\circ} is a degree sign and f^{\prime} a prime: both are ordinary characters in Word.
  if (!sub && (only("∘") || only("′"))) {
    if (base) lead.push(math([base], style));
    return [...lead, run(only("∘") ? "°" : "′".repeat(n.sup?.length ?? 1), style)];
  }
  if (!sub && !sup) return base ? [math([base], style)] : [];
  // A unit's exponent belongs to the last letter only, which is what LaTeX means too.
  if (base?.t === "grp" && base.body.length === 0) base = null;
  const e = tag("e", baseOf(base, style));
  if (sub && sup) return [tag("sSubSup", e + tag("sub", sub) + tag("sup", sup))];
  if (sub) return [tag("sSub", e + tag("sub", sub))];
  return [tag("sSup", e + tag("sup", sup ?? ""))];
}

function single(n: TexNode, style: Style): Piece[] {
  switch (n.t) {
    case "ch": {
      // Capital Greek is upright in mathematics; Word would slant it.
      const upright = !style.sty && !style.scr && /[Α-Ω]/.test(n.c);
      return [run(n.c, upright ? { ...style, sty: "p" } : style)];
    }
    case "space":
      return [run(n.c, style)];
    case "grp":
      return [math(n.body, style)];
    case "scr":
      return scripted(n, style);
    case "frac":
      return [
        tag("f", (n.bar ? "" : tag("fPr", val("type", "noBar"))) + tag("num", math(n.num, style)) + tag("den", math(n.den, style))),
      ];
    case "sqrt": {
      const deg = math(n.index, style);
      const pr = deg ? "" : tag("radPr", val("degHide", "1"));
      return [tag("rad", pr + tag("deg", deg) + tag("e", math(n.body, style)))];
    }
    case "fence":
      // \left. … \right. is horse's upright unit / text group (D-015): no brackets at all.
      if (!n.open && !n.close) return [math(n.body, { ...style, sty: style.sty ?? "p" })];
      return [fence(n.open, n.close, n.body, style)];
    case "fn":
      return [run(n.name, { ...style, sty: "p" })];
    case "big":
      return [run(n.c, style)]; // handled by math(); only reached for one with nothing around it
    case "acc":
      return [tag("acc", tag("accPr", val("chr", n.c)) + element(n.body, style))];
    case "bar":
      return [tag("bar", tag("barPr", val("pos", n.pos)) + element(n.body, style))];
    case "brace":
      return [
        tag(
          "groupChr",
          tag("groupChrPr", val("chr", n.pos === "top" ? "⏞" : "⏟") + val("pos", n.pos) + val("vertJc", n.pos === "top" ? "bot" : "top")) +
            element(n.body, style),
        ),
      ];
    case "lim":
      return [tag(n.pos === "low" ? "limLow" : "limUpp", tag("e", math(n.body, style)) + tag("lim", math(n.lim, style)))];
    case "sty":
      return [math(n.body, { ...style, ...n.style })];
    case "text":
      return [run(n.s, { nor: true })];
    case "env":
      return [environment(n.name, n.rows, style)];
    case "box":
      return [tag("borderBox", tag("e", math(n.body, style)))];
    case "align":
    case "nl":
      return [];
  }
}

function nary(op: string, sub: TexNode[] | null, sup: TexNode[] | null, body: TexNode[], style: Style): string {
  const low = sub ? math(sub, style) : "";
  const high = sup ? math(sup, style) : "";
  const pr =
    val("chr", op) +
    val("limLoc", INTEGRALS.has(op) ? "subSup" : "undOvr") +
    (low ? "" : val("subHide", "1")) +
    (high ? "" : val("supHide", "1"));
  return tag("nary", tag("naryPr", pr) + tag("sub", low) + tag("sup", high) + tag("e", math(body, style)));
}

/** A list of nodes as OMML. */
function math(nodes: TexNode[], style: Style): string {
  const out: Piece[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const c = core(n);
    if (c.t === "big") {
      const end = operatorEnd(nodes, i + 1, INTEGRALS.has(c.c));
      const limits = n.t === "scr" ? n : { sub: null, sup: null };
      out.push(nary(c.c, limits.sub, limits.sup, nodes.slice(i + 1, end), style));
      i = end - 1;
      continue;
    }
    if (c.t === "fn") {
      const up: Style = { ...style, sty: "p" };
      let name = join([run(c.name, up)]);
      if (n.t === "scr") {
        const sub = n.sub && math(n.sub, style);
        const sup = n.sup && math(n.sup, style);
        if (c.under && sub) name = tag("limLow", tag("e", name) + tag("lim", sub));
        if (sup && sub && !c.under) name = tag("sSubSup", tag("e", name) + tag("sub", sub) + tag("sup", sup));
        else if (sup) name = tag("sSup", tag("e", name) + tag("sup", sup));
        else if (sub && !c.under) name = tag("sSub", tag("e", name) + tag("sub", sub));
      }
      const end = argumentEnd(nodes, i + 1);
      if (end === i + 1) out.push(name);
      else {
        const arg = nodes.slice(i + 1, end).filter((x) => x.t !== "space");
        out.push(tag("func", tag("fName", name) + tag("e", math(arg, style))));
        i = end - 1;
      }
      continue;
    }
    // ⌊x⌋, ‖v‖, {…} typed as a pair: a real Word bracket that grows with its contents.
    if (n.t === "ch" && n.cls === "open") {
      const end = closing(nodes, i);
      if (end > i) {
        const close = nodes[end];
        const inner = fence(n.c, PAIRS[n.c], nodes.slice(i + 1, end), style);
        // \rfloor^2: the script belongs to the whole bracket.
        if (close.t === "scr") {
          const whole: TexNode = { t: "scr", base: { t: "fence", open: n.c, close: PAIRS[n.c], body: nodes.slice(i + 1, end) }, sub: close.sub, sup: close.sup };
          out.push(...scripted(whole, style));
        } else out.push(inner);
        i = end;
        continue;
      }
    }
    out.push(...single(n, style));
  }
  return join(out);
}

/** The inside of `<m:oMath>` for a formula. Falls back to the LaTeX as plain text, never to broken XML. */
export function ommlBody(latex: string): string {
  try {
    const nodes = parseTex(latex);
    // A formula with line breaks (or alignment points) at the top level is a set of lines.
    if (nodes.some((n) => n.t === "nl" || n.t === "align")) {
      return equationArray(toRows(nodes), {});
    }
    return math(nodes, {});
  } catch {
    return join([run(latex, { nor: true })]);
  }
}

/** A whole equation: `<m:oMath>`, or "" for an empty formula. */
export function toOmml(latex: string): string {
  const body = ommlBody(latex);
  return body ? `<m:oMath>${body}</m:oMath>` : "";
}
