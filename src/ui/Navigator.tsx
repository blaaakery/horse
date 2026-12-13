// The Navigator deck (mockup Navigator.dc.html): the note's headings and
// equations as a tree. Click an item to jump to it. Graphs, diagrams, tables,
// images, the search box and the promote/demote buttons come in later steps.
import { useState, type MouseEvent } from "react";
import type { LiveOutline } from "../editor/useOutline";
import { Formula } from "./Formula";
import "./Navigator.css";

export type JumpTarget = { kind: "heading"; pos: number } | { kind: "equation"; pos: number };

type Category = "headings" | "equations";

// Clicking a row must not take the cursor out of the page.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

export function Navigator(props: { live: LiveOutline; onJump: (target: JumpTarget) => void }) {
  const { outline, caret, selectedEquation } = props.live;
  const [closed, setClosed] = useState<Set<Category>>(new Set());
  const toggle = (c: Category) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (!next.delete(c)) next.add(c);
      return next;
    });

  // The heading you're under: the last one at or before the caret.
  let current = -1;
  outline.headings.forEach((h, i) => {
    if (h.pos <= caret) current = i;
  });

  const header = (c: Category, label: string, count: number) => (
    <button
      type="button"
      role="treeitem"
      aria-expanded={!closed.has(c)}
      className="nav__row nav__category"
      onMouseDown={keepEditorFocus}
      onClick={() => toggle(c)}
    >
      <span className="nav__twisty" aria-hidden="true">
        {closed.has(c) ? "▶" : "▼"}
      </span>
      <b>{label}</b>
      <span className="nav__count">{count}</span>
    </button>
  );

  return (
    <div role="tree" aria-label="Document contents" className="nav">
      {header("headings", "Headings", outline.headings.length)}
      {!closed.has("headings") &&
        (outline.headings.length === 0 ? (
          <p className="nav__none">No headings yet. Choose a Heading style to add one.</p>
        ) : (
          outline.headings.map((h, i) => (
            <button
              key={h.pos}
              type="button"
              role="treeitem"
              aria-selected={i === current}
              className="nav__row nav__item"
              style={{ paddingLeft: 20 + (h.level - 1) * 14 }}
              onMouseDown={keepEditorFocus}
              onClick={() => props.onJump({ kind: "heading", pos: h.pos })}
            >
              {h.text}
            </button>
          ))
        ))}
      {header("equations", "Equations", outline.equations.length)}
      {!closed.has("equations") &&
        (outline.equations.length === 0 ? (
          <p className="nav__none">No equations yet. Type $ to start one.</p>
        ) : (
          outline.equations.map((q) => (
            <button
              key={q.pos}
              type="button"
              role="treeitem"
              aria-selected={q.pos === selectedEquation}
              className="nav__row nav__item"
              onMouseDown={keepEditorFocus}
              onClick={() => props.onJump({ kind: "equation", pos: q.pos })}
            >
              <Formula latex={q.latex} />
            </button>
          ))
        ))}
    </div>
  );
}
