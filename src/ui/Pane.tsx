import type { ReactNode } from "react";
import "./Pane.css";

/**
 * One pane of the window (DESIGN.md, "Window anatomy"): a thin monospace header
 * strip with the pane's name and a few facts about it, and the pane's body
 * under it. The page, structure and scratch panes all use this, so they line
 * up and look like one set.
 *
 * `info` sits after the name; `end` is pushed to the right edge of the header.
 */
export function Pane(props: {
  name: string;
  info?: ReactNode;
  end?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
}) {
  return (
    <section className={["pane", props.className].filter(Boolean).join(" ")} aria-label={`${props.name} pane`}>
      <header className="pane__head">
        <span className="pane__name">{props.name}</span>
        {props.info}
        <span className="pane__spacer" />
        {props.end}
      </header>
      <div className={["pane__body", props.bodyClassName].filter(Boolean).join(" ")}>{props.children}</div>
    </section>
  );
}
