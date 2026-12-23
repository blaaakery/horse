// The Navigator deck (mockup Navigator.dc.html): the note's headings and
// equations, graphs, diagrams and comments as a tree. Click an item to jump to it. Tables,
// images, the search box and the promote/demote buttons come in later steps.
import { useState, type MouseEvent } from "react";
import { adjacentEquation } from "../editor/outline";
import type { LiveOutline } from "../editor/useOutline";
import { equationMatches } from "../math/equationSearch";
import { ToolButton } from "./controls";
import { Formula } from "./Formula";
import { Icon } from "./icons";
import "./Navigator.css";

export type JumpTarget =
  | { kind: "heading"; pos: number }
  | { kind: "equation"; pos: number }
  | { kind: "graph"; pos: number }
  | { kind: "diagram"; pos: number }
  | { kind: "comment"; from: number; to: number };

type Category = "headings" | "equations" | "graphs" | "diagrams" | "comments";

// Clicking a row must not take the cursor out of the page.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

export function Navigator(props: { live: LiveOutline; onJump: (target: JumpTarget) => void }) {
  const { caret, selectedEquation } = props.live;
  const [query, setQuery] = useState("");
  // What the find box leaves: headings that contain the words, equations that match them.
  const words = query.trim().toLowerCase();
  const outline = {
    headings: props.live.outline.headings.filter((h) => h.text.toLowerCase().includes(words)),
    equations: props.live.outline.equations.filter((q) => equationMatches(q.latex, query)),
    graphs: props.live.outline.graphs.filter((g) => !query || equationMatches(g.latex, query)),
    diagrams: props.live.outline.diagrams.filter((d) => d.text.toLowerCase().includes(words)),
    comments: props.live.outline.comments.filter(
      (c) => c.text.toLowerCase().includes(words) || c.quote.toLowerCase().includes(words),
    ),
  };
  const from = selectedEquation >= 0 ? selectedEquation : caret;
  const previous = adjacentEquation(outline.equations, from, -1);
  const next = adjacentEquation(outline.equations, from, 1);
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
    <>
      <div className="nav__tools">
        <ToolButton
          label="Previous Equation"
          disabled={!previous}
          onClick={() => previous && props.onJump({ kind: "equation", pos: previous.pos })}
        >
          <Icon name="up" />
        </ToolButton>
        <ToolButton
          label="Next Equation"
          disabled={!next}
          onClick={() => next && props.onJump({ kind: "equation", pos: next.pos })}
        >
          <Icon name="down" />
        </ToolButton>
        <label className="nav__find">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Find in navigator"
            placeholder="Find, e.g. GM or integral"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div role="tree" aria-label="Document contents" className="nav">
        {header("headings", "Headings", outline.headings.length)}
        {!closed.has("headings") &&
          (outline.headings.length === 0 ? (
            <p className="nav__none">{query ? "No headings match." : "No headings yet. Choose a Heading style to add one."}</p>
          ) : (
            outline.headings.map((h, i) => (
              <button
                key={h.pos}
                type="button"
                role="treeitem"
                aria-selected={i === current}
                className="nav__row nav__item user-text"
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
            <p className="nav__none">{query ? "No equations match." : "No equations yet. Type $ to start one."}</p>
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
        {header("graphs", "Graphs", outline.graphs.length)}
        {!closed.has("graphs") &&
          (outline.graphs.length === 0 ? (
            <p className="nav__none">{query ? "No graphs match." : "No graphs yet. Insert ▸ Graph plots a formula."}</p>
          ) : (
            outline.graphs.map((g) => (
              <button
                key={g.pos}
                type="button"
                role="treeitem"
                className="nav__row nav__item"
                onMouseDown={keepEditorFocus}
                onClick={() => props.onJump({ kind: "graph", pos: g.pos })}
              >
                {g.latex ? <Formula latex={g.latex} /> : "Graph"}
              </button>
            ))
          ))}
        {header("diagrams", "Diagrams", outline.diagrams.length)}
        {!closed.has("diagrams") &&
          (outline.diagrams.length === 0 ? (
            <p className="nav__none">{query ? "No diagrams match." : "No diagrams yet. Insert ▸ Diagram draws one."}</p>
          ) : (
            outline.diagrams.map((d) => (
              <button
                key={d.pos}
                type="button"
                role="treeitem"
                className="nav__row nav__item user-text"
                onMouseDown={keepEditorFocus}
                onClick={() => props.onJump({ kind: "diagram", pos: d.pos })}
              >
                {d.text || "Diagram"}
              </button>
            ))
          ))}
        {header("comments", "Comments", outline.comments.length)}
        {!closed.has("comments") &&
          (outline.comments.length === 0 ? (
            <p className="nav__none">{query ? "No comments match." : "No comments yet. Insert ▸ Comment adds one."}</p>
          ) : (
            outline.comments.map((c) => (
              <button
                key={c.from}
                type="button"
                role="treeitem"
                className="nav__row nav__item nav__comment user-text"
                title={`On “${c.quote}”`}
                onMouseDown={keepEditorFocus}
                onClick={() => props.onJump({ kind: "comment", from: c.from, to: c.to })}
              >
                {c.text}
              </button>
            ))
          ))}
      </div>
    </>
  );
}
