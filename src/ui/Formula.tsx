// A formula typeset the way the page shows it (Start Center cards, Navigator).
import { convertLatexToMarkup } from "mathlive";
import { useMemo } from "react";
import "mathlive/static.css";

export function Formula({ latex }: { latex: string }) {
  // The markup comes from MathLive's own renderer, the same one the page uses for this LaTeX.
  const html = useMemo(() => convertLatexToMarkup(latex), [latex]);
  return <span className="formula" dangerouslySetInnerHTML={{ __html: html }} />;
}
