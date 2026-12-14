// The Properties deck while a graph is selected (design/mockups/Graphs.dc.html):
// Expressions, Variables, Axes and Grid, Position and Size. Editing a linked
// expression edits the formula in the note too, so the link works both ways.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";
import { MathfieldElement } from "mathlive";
import { toPlottable } from "../graph/evaluate";
import { SERIES, currentLatex, defaultVariable, findMath, newId, type GraphAttrs, type GraphExpression, type GraphVariable } from "../graph/graphModel";
import "./GraphPanels.css";

const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="panel" aria-label={title}>
      <button type="button" className="panel__head" aria-expanded={open} onMouseDown={keepEditorFocus} onClick={() => setOpen(!open)}>
        <span className="panel__twisty" aria-hidden="true">
          {open ? "▼" : "▶"}
        </span>
        {title}
      </button>
      {open && <div className="panel__body">{children}</div>}
    </section>
  );
}

/** A small MathLive field for one expression. */
function ExpressionField({ latex, label, onChange }: { latex: string; label: string; onChange: (latex: string) => void }) {
  const box = useRef<HTMLSpanElement>(null);
  const field = useRef<MathfieldElement | null>(null);
  // The latest onChange, for the field's listener (set after each render, not during it).
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  });
  useEffect(() => {
    const mf = new MathfieldElement();
    mf.smartMode = false;
    mf.mathVirtualKeyboardPolicy = "manual";
    mf.popoverPolicy = "off";
    mf.value = latex;
    mf.setAttribute("aria-label", label);
    mf.addEventListener("input", () => changed.current(mf.value));
    box.current?.append(mf);
    field.current = mf;
    return () => mf.remove();
    // Made once; later values are pushed in below.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Follow edits made elsewhere (in the note), but never while you're typing here.
  useEffect(() => {
    const mf = field.current;
    if (mf && !mf.hasFocus() && mf.value !== latex) mf.setValue(latex, { silenceNotifications: true });
  }, [latex]);
  return <span ref={box} className="gp-expr__field" />;
}

function NumberBox(props: { label: string; value: number; step?: number; onChange: (v: number) => void }) {
  return (
    <input
      type="number"
      className="gp-num"
      aria-label={props.label}
      step={props.step ?? "any"}
      value={Number(props.value.toPrecision(6))}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(v)) props.onChange(v);
      }}
    />
  );
}

export function GraphPanels({ editor, pos, graph }: { editor: Editor; pos: number; graph: GraphAttrs }) {
  /** Change the graph's attributes (one undo step each). */
  const update = (patch: Partial<GraphAttrs>) => {
    const node = editor.state.doc.nodeAt(pos);
    if (!node || node.type.name !== "graphBlock") return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch }));
  };

  const exprs = currentLatex(editor.state.doc, graph.expressions);

  /** Edit an expression; if it's linked, the formula in the note changes with it. */
  const setLatex = (e: GraphExpression, latex: string) => {
    const tr = editor.state.tr;
    const src = e.source ? findMath(editor.state.doc, e.source) : null;
    if (src) {
      const n = tr.doc.nodeAt(src.pos);
      if (n) tr.setNodeMarkup(src.pos, undefined, { ...n.attrs, latex });
    }
    const node = tr.doc.nodeAt(pos);
    if (node) {
      const expressions = graph.expressions.map((x) => (x.id === e.id ? { ...x, latex } : x));
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, expressions });
    }
    editor.view.dispatch(tr);
  };

  // The sliders: every free letter in any expression, with stored values where there are some.
  const names = new Set<string>();
  let kind: "cartesian" | "polar" | null = null;
  for (const e of exprs) {
    try {
      const p = toPlottable(e.latex);
      p.parameters.forEach((n) => names.add(n));
      kind = kind && kind !== p.kind ? "cartesian" : p.kind;
    } catch {
      // shown under the graph itself
    }
  }
  const variables: GraphVariable[] = [...names].sort().map((n) => graph.variables.find((v) => v.name === n) ?? defaultVariable(n));
  const setVariable = (next: GraphVariable) =>
    update({ variables: [...graph.variables.filter((v) => v.name !== next.name), next] });

  const view = graph.view;
  return (
    <div className="props graph-panels">
      <Panel title="Expressions">
        {exprs.map((e) => (
          <div key={e.id} className="gp-expr">
            <span className="gp-expr__swatch" style={{ background: `var(--horse-${e.color})` }} aria-hidden="true" />
            <ExpressionField latex={e.latex} label={`Expression ${exprs.indexOf(e) + 1}`} onChange={(l) => setLatex(e, l)} />
            <button
              type="button"
              className="gp-x"
              aria-label="Remove expression"
              title="Remove from the graph (the formula in the note stays)"
              onMouseDown={keepEditorFocus}
              onClick={() => update({ expressions: graph.expressions.filter((x) => x.id !== e.id) })}
            >
              ×
            </button>
            {e.linked && <span className="gp-expr__linked">linked to the note</span>}
          </div>
        ))}
        <button
          type="button"
          className="gp-add"
          onMouseDown={keepEditorFocus}
          onClick={() =>
            update({
              expressions: [
                ...graph.expressions,
                { id: newId(), latex: "", color: SERIES[graph.expressions.length % SERIES.length]!, source: null },
              ],
            })
          }
        >
          Add Expression…
        </button>
      </Panel>

      {variables.length > 0 && (
        <Panel title="Variables">
          {variables.map((v) => (
            <div key={v.name} className="gp-var">
              <span className="gp-var__name user-text">{v.name === "theta" ? "θ" : v.name}</span>
              <input
                type="range"
                aria-label={`${v.name} slider`}
                min={v.min}
                max={v.max}
                step="any"
                value={v.value}
                onChange={(e) => setVariable({ ...v, value: Number(e.target.value) })}
              />
              <NumberBox label={`${v.name} value`} value={v.value} onChange={(value) => setVariable({ ...v, value })} />
              <span className="gp-var__range">
                <NumberBox label={`${v.name} minimum`} value={v.min} onChange={(min) => setVariable({ ...v, min: Math.min(min, v.max) })} />
                to
                <NumberBox label={`${v.name} maximum`} value={v.max} onChange={(max) => setVariable({ ...v, max: Math.max(max, v.min) })} />
              </span>
            </div>
          ))}
        </Panel>
      )}

      <Panel title="Axes and Grid">
        <div className="panel__row">
          <span className="panel__label">Type</span>
          <span>{kind === "polar" ? "Polar (fits itself)" : "Cartesian"}</span>
        </div>
        {kind !== "polar" && (
          <>
            <div className="panel__row">
              <span className="panel__label">x</span>
              <NumberBox label="x from" value={view.xmin} onChange={(xmin) => xmin < view.xmax && update({ view: { ...view, xmin } })} />
              to
              <NumberBox label="x to" value={view.xmax} onChange={(xmax) => xmax > view.xmin && update({ view: { ...view, xmax } })} />
            </div>
            <div className="panel__row">
              <span className="panel__label">y</span>
              <NumberBox label="y from" value={view.ymin} onChange={(ymin) => ymin < view.ymax && update({ view: { ...view, ymin } })} />
              to
              <NumberBox label="y to" value={view.ymax} onChange={(ymax) => ymax > view.ymin && update({ view: { ...view, ymax } })} />
            </div>
          </>
        )}
        <label className="panel__check" onMouseDown={keepEditorFocus}>
          <input type="checkbox" checked={view.grid} onChange={(e) => update({ view: { ...view, grid: e.target.checked } })} />
          Show grid
        </label>
      </Panel>

      <Panel title="Position and Size">
        <div className="panel__row">
          <span className="panel__label">Width</span>
          <NumberBox label="Width (inches)" value={graph.width} step={0.25} onChange={(w) => w >= 1 && w <= 8 && update({ width: w })} />″
        </div>
        <div className="panel__row">
          <span className="panel__label">Height</span>
          <NumberBox label="Height (inches)" value={graph.height} step={0.25} onChange={(h) => h >= 1 && h <= 9 && update({ height: h })} />″
        </div>
      </Panel>
    </div>
  );
}
