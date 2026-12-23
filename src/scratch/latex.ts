// Small edits to a formula's LaTeX, for putting a scratch graph on the page:
// the page's graphs run along x and know nothing of scratch functions.
import { closingUnit } from "../graph/tokens";

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** The end of the {group} that starts at `from`, or of the single character there. */
function groupEnd(s: string, from: number): number {
  if (s[from] !== "{") return from + (s[from] === "\\" ? /^\\([A-Za-z]+|.)/.exec(s.slice(from))![0].length : 1);
  let depth = 0;
  for (let i = from; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i + 1;
  }
  return s.length;
}

/** Call `each` with every variable in the formula; what it returns is written instead. */
function replaceNames(s: string, each: (name: string, from: number, to: number) => { text: string; to: number } | null): string {
  let out = "";
  let i = 0;
  const copy = (to: number) => {
    out += s.slice(i, to);
    i = to;
  };
  while (i < s.length) {
    let name: string | null = null;
    let end = i + 1;
    if (s.startsWith("\\left.", i)) {
      const close = closingUnit(s, i);
      copy(close < 0 ? s.length : close + 7);
      continue;
    }
    if (s[i] === "\\") {
      const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
      end = i + (m?.[0].length ?? 1);
      const word = m?.[1] ?? "";
      if (["mathrm", "text", "operatorname", "begin", "end", "placeholder"].includes(word)) {
        copy(groupEnd(s, end));
        continue;
      }
      name = word;
    } else if (/[A-Za-z]/.test(s[i]!)) name = s[i]!;
    if (name === null) {
      copy(end);
      continue;
    }
    if (s[end] === "_") {
      const to = groupEnd(s, end + 1);
      name += "_" + s.slice(end + 1, to).replace(/[{}\\\s]/g, "");
      end = to;
    }
    const hit = each(name, i, end);
    if (!hit) {
      copy(end);
      continue;
    }
    // "\pi r" must not become "\pix".
    if (/\\[A-Za-z]+$/.test(out) && /^[A-Za-z]/.test(hit.text)) out += " ";
    out += hit.text;
    i = hit.to;
  }
  return out;
}

export function renameNames(latex: string, map: Readonly<Record<string, string>>): string {
  return replaceNames(latex, (name, _from, to) => (has(map, name) ? { text: map[name]!, to } : null));
}

/** The bracketed argument list right after position `from`, if there is one. */
function argumentsAt(s: string, from: number): { args: string[]; to: number } | null {
  const open = /^(?:\\left)?\s*\(/.exec(s.slice(from));
  if (!open) return null;
  let depth = 1;
  let start = from + open[0].length;
  const args: string[] = [];
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "{") depth++;
    else if (c === ")" || c === "}") depth--;
    else if (c === "," && depth === 1) {
      args.push(s.slice(start, i));
      start = i + 1;
    }
    if (depth === 0) {
      args.push(s.slice(start, i).replace(/\\right\s*$/, ""));
      return { args, to: i + 1 };
    }
  }
  return null;
}

/** Write each call of a scratch function out in full. Null if one can't be. */
export function inlineCalls(
  latex: string,
  functions: ReadonlyMap<string, { params: string[]; latex: string }>,
  depth = 0,
): string | null {
  if (depth > 8) return null;
  let failed = false;
  let changed = false;
  const out = replaceNames(latex, (name, _from, to) => {
    const f = functions.get(name);
    if (!f) return null;
    const call = argumentsAt(latex, to);
    if (!call || call.args.length !== f.params.length) {
      failed = true;
      return null;
    }
    changed = true;
    const map = Object.fromEntries(f.params.map((p, i) => [p, `\\left(${call.args[i]!}\\right)`]));
    return { text: `\\left(${renameNames(f.latex, map)}\\right)`, to: call.to };
  });
  if (failed) return null;
  return changed ? inlineCalls(out, functions, depth + 1) : out;
}

/** Split at commas that aren't inside any bracket or group. `nested` says a comma was. */
export function splitCommas(latex: string): { parts: string[]; nested: boolean } {
  const parts: string[] = [];
  let depth = 0;
  let braces = 0;
  let nested = false;
  let start = 0;
  const re = /\\(?:lbrack|lbrace|lparen|lfloor|lceil|\{)|\\(?:rbrack|rbrace|rparen|rfloor|rceil|\})|\\[,;:! ]|\\.|[([{)\]}]|,/g;
  for (let m = re.exec(latex); m; m = re.exec(latex)) {
    const t = m[0];
    if (t === ",") {
      if (depth === 0) {
        parts.push(latex.slice(start, m.index));
        start = m.index + 1;
      } else if (braces > 0) nested = true;
    } else if (/^(\\(lbrack|lbrace|lparen|lfloor|lceil|\{)|[([{])$/.test(t)) {
      depth++;
      if (t === "{") braces++;
    } else if (/^(\\(rbrack|rbrace|rparen|rfloor|rceil|\})|[)\]}])$/.test(t)) {
      depth--;
      if (t === "}") braces--;
    }
  }
  parts.push(latex.slice(start));
  return { parts: parts.map((p) => p.trim()), nested };
}
