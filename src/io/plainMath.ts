// A formula as one line of ordinary characters ("y = x²"), for the places an
// export can only hold text: the stand-in line for a graph whose picture
// couldn't be made.
import { parseTex, type TexNode } from "./tex";

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const RELATIONS = new Set([..."=≠<>≤≥≈≡→"]);

function script(mark: "^" | "_", body: TexNode[]): string {
  const s = plain(body);
  if (mark === "^" && /^\d+$/.test(s)) return [...s].map((d) => RAISED[Number(d)]).join("");
  if (mark === "^" && s === "∘") return "°";
  return s.length > 1 ? `${mark}(${s})` : `${mark}${s}`;
}

/** Brackets around anything longer than a number or one letter. */
function group(body: TexNode[]): string {
  const s = plain(body);
  return /^(\d*|\p{L}[⁰¹²³⁴⁵⁶⁷⁸⁹]*)$/u.test(s) ? s : `(${s})`;
}

function one(n: TexNode): string {
  switch (n.t) {
    case "ch":
      return RELATIONS.has(n.c) ? ` ${n.c} ` : n.c;
    case "space":
      return " ";
    case "scr":
      return (n.base ? one(n.base) : "") + (n.sub ? script("_", n.sub) : "") + (n.sup ? script("^", n.sup) : "");
    case "frac":
      return `${group(n.num)}/${group(n.den)}`;
    case "sqrt":
      return `√${group(n.body)}`;
    case "fence":
      return n.open + plain(n.body) + n.close;
    case "big":
      return n.c;
    case "fn":
      return `${n.name} `;
    case "acc":
      return plain(n.body) + n.c;
    case "text":
      return n.s;
    case "env":
      return `[${n.rows.map((r) => r.map(plain).join(", ")).join("; ")}]`;
    case "grp":
    case "bar":
    case "brace":
    case "box":
    case "sty":
      return plain(n.body);
    case "lim":
      return plain(n.body);
    case "align":
    case "nl":
      return " ";
  }
}

const plain = (nodes: TexNode[]): string => nodes.map(one).join("");

export function plainMath(latex: string): string {
  return plain(parseTex(latex)).replace(/\s+/g, " ").trim();
}
