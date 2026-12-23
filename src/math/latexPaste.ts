// Finding formulas written as $…$, $$…$$, \(…\) or \[…\] in pasted text.
// Money must stay money ("$5 and $10"), so single dollars follow a strict
// rule (the same one Pandoc uses, plus a little more). Pure, so it's tested.

export type Piece = { kind: "text"; text: string } | { kind: "inline" | "display"; latex: string };

/** Where the closing `$` of a `$…$` formula starting at `open` is, or -1. */
function closingDollar(text: string, open: number): number {
  // The opening $ isn't escaped or glued to a word, and isn't followed by a space.
  if (/[\p{L}\p{N}$]/u.test(text.charAt(open - 1))) return -1;
  const first = text.charAt(open + 1);
  if (first === "" || /[\s$]/.test(first)) return -1;
  for (let i = open + 1; i < text.length; i++) {
    const c = text[i];
    if (c === "\n") return -1;
    if (c === "\\") {
      i++;
    } else if (c === "$") {
      // The first $ must close it: not after a space, not before a digit.
      if (/\s/.test(text.charAt(i - 1)) || /[\p{N}$]/u.test(text.charAt(i + 1))) return -1;
      return looksLikeProse(text.slice(open + 1, i)) ? -1 : i;
    }
  }
  return -1;
}

/** "5 per box, or" starts with a price and has a plain word in it: not a formula. */
function looksLikeProse(inner: string): boolean {
  return /^\d/.test(inner) && /(^|\s)\p{L}{2,}(\s|[,.;:]|$)/u.test(inner.replace(/\\[a-zA-Z]+(\{[^}]*\})?/g, ""));
}

const PAIRS = [
  { open: "$$", close: "$$", kind: "display" },
  { open: "\\[", close: "\\]", kind: "display" },
  { open: "\\(", close: "\\)", kind: "inline" },
] as const;

/** Split text into plain runs and formulas, in order. Unfinished delimiters stay text. */
export function splitMath(text: string): Piece[] {
  const out: Piece[] = [];
  let plain = "";
  const push = (kind: "inline" | "display", latex: string) => {
    if (plain) out.push({ kind: "text", text: plain });
    plain = "";
    out.push({ kind, latex: latex.trim() });
  };
  let i = 0;
  scan: while (i < text.length) {
    for (const p of PAIRS) {
      if (!text.startsWith(p.open, i)) continue;
      const end = text.indexOf(p.close, i + 2);
      if (end < 0 || text.slice(i + 2, end).trim() === "") break;
      push(p.kind, text.slice(i + 2, end));
      i = end + 2;
      continue scan;
    }
    // \$ (and any other escaped character) is just text.
    if (text[i] === "\\" || text.startsWith("$$", i)) {
      plain += text.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (text[i] === "$") {
      const end = closingDollar(text, i);
      if (end > 0) {
        push("inline", text.slice(i + 1, end));
        i = end + 1;
        continue;
      }
    }
    plain += text[i];
    i++;
  }
  if (plain) out.push({ kind: "text", text: plain });
  return out;
}

/** For a `$$` or `\[` on a line of its own: what closes it, or null if this line doesn't open a block. */
export function openBlock(line: string): string | null {
  const t = line.trim();
  if (t.startsWith("$$") && !t.slice(2).includes("$$")) return "$$";
  if (t.startsWith("\\[") && !t.includes("\\]")) return "\\]";
  return null;
}
