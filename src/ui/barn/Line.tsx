// One line of a note as text, with its formulas typeset (search results).
import type { CardLine } from "../../io/library";
import { Formula } from "../Formula";

export function Line({ line }: { line: CardLine }) {
  return <>{line.map((piece, i) => (typeof piece === "string" ? piece : <Formula key={i} latex={piece.latex} />))}</>;
}
