// A formula typeset the way the page shows it (barn cards, Navigator, Math deck).
import { convertLatexToMarkup } from "mathlive";
import { useLayoutEffect, useMemo, useRef } from "react";
import { addArrowCss, centerArrows } from "../math/vectorArrow";
import "mathlive/static.css";

export function Formula({ latex }: { latex: string }) {
  // The markup comes from MathLive's own renderer, the same one the page uses for this LaTeX.
  const html = useMemo(() => convertLatexToMarkup(latex), [latex]);
  const box = useRef<HTMLSpanElement>(null);
  // Vector arrows are placed after layout, like in the live fields (vectorArrow.ts).
  useLayoutEffect(() => {
    if (!box.current) return;
    addArrowCss(document);
    centerArrows(box.current);
  }, [html]);
  return <span ref={box} className="formula" dangerouslySetInnerHTML={{ __html: html }} />;
}
