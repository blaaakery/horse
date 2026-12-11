import type { ReactNode } from "react";
import "./Page.css";

/**
 * One US Letter page (816 × 1056 px at 100%) with 1-inch margins and
 * LibreOffice Writer's corner marks around the text area. The text editor goes
 * inside it in Milestone 1.
 */
export function Page({ children }: { children?: ReactNode }) {
  return (
    <article className="page" aria-label="Page 1">
      <span className="page__mark page__mark--tl" aria-hidden="true" />
      <span className="page__mark page__mark--tr" aria-hidden="true" />
      <span className="page__mark page__mark--bl" aria-hidden="true" />
      <span className="page__mark page__mark--br" aria-hidden="true" />
      {children}
    </article>
  );
}
