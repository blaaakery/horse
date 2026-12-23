// The Properties deck while a graph is selected (design/mockups/Graphs.dc.html):
// Expressions, Variables, Axes and Grid, Position and Size. Editing a linked
// expression edits the formula in the note too, so the link works both ways.
import { useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { fitted } from "../graph/act";
import { commitPreview, getPreview, setPreview, subscribePreview, typingStep, updateGraph, withVariables } from "../graph/change";
import { SIZE_LIMITS, currentLatex, findMath, newId, nextColor, type GraphAttrs, type GraphExpression, type GraphVariable } from "../graph/graphModel";
import { isPolar, parameterNames, parseAll } from "../graph/expression";
import { isPiRange } from "../graph/plot";
import { buildScene, variablesOf } from "../graph/scene";
import { ExpressionField } from "./GraphField";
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

/** A number field that lets you type "-" or "1." without rewriting it under you. */
function NumberBox(props: { label: string; value: number; step?: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      className="gp-num"
      aria-label={props.label}
      step={props.step ?? "any"}
      value={draft ?? Number(props.value.toPrecision(6))}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(v)) props.onChange(v);
      }}
    />
  );
}

export function GraphPanels({ editor, pos, graph: stored }: { editor: Editor; pos: number; graph: GraphAttrs }) {
  // While a slider or the graph itself is moving, show where it is now.
  const preview = useSyncExternalStore(
    (l) => subscribePreview(editor, l),
    () => getPreview(editor),
  );
  const graph = preview && preview.pos === pos ? { ...stored, ...preview.patch } : stored;

  /** The expression just added: its field takes the keyboard. */
  const [added, setAdded] = useState<string | null>(null);

  const update = (patch: Partial<GraphAttrs>) => updateGraph(editor, pos, patch);
  const type = (patch: Partial<GraphAttrs>) => updateGraph(editor, pos, patch, true);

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
      if (editor.state.selection instanceof NodeSelection) tr.setSelection(NodeSelection.create(tr.doc, pos));
    }
    typingStep(editor, tr);
    editor.view.dispatch(tr);
  };

  // The sliders: every free letter in any expression, with stored values where there are some.
  const parsed = parseAll(exprs.map((e) => e.latex));
  const variables = variablesOf(parameterNames(parsed), graph.variables);
  const polar = isPolar(parsed);
  const setVariable = (next: GraphVariable) => type({ variables: withVariables(graph.variables, [next]) });
  const slide = (next: GraphVariable) => setPreview(editor, pos, { variables: withVariables(graph.variables, [next]) });

  const view = graph.view;
  const setView = (patch: Partial<GraphAttrs["view"]>) => update({ view: { ...view, ...patch } });
  const typeView = (patch: Partial<GraphAttrs["view"]>) => type({ view: { ...view, ...patch } });
  return (
    <div className="props graph-panels">
      <Panel title="Expressions">
        {exprs.map((e) => (
          <div key={e.id} className="gp-expr">
            <span className="gp-expr__swatch" style={{ background: `var(--horse-${e.color})` }} aria-hidden="true" />
            <ExpressionField latex={e.latex} label={`Expression ${exprs.indexOf(e) + 1}`} focus={e.id === added} onChange={(l) => setLatex(e, l)} />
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
          onClick={() => {
            const id = newId();
            setAdded(id);
            update({ expressions: [...graph.expressions, { id, latex: "", color: nextColor(graph.expressions), source: null }] });
          }}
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
                onChange={(e) => slide({ ...v, value: Number(Number(e.target.value).toPrecision(4)) })}
                onPointerUp={() => commitPreview(editor)}
                onKeyUp={() => commitPreview(editor)}
                onBlur={() => commitPreview(editor)}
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
          <span>{polar ? "Polar (fits itself)" : "Cartesian"}</span>
        </div>
        {!polar && (
          <>
            <div className="panel__row">
              <span className="panel__label">x</span>
              <NumberBox label="x from" value={view.xmin} onChange={(xmin) => xmin < view.xmax && typeView({ xmin })} />
              to
              <NumberBox label="x to" value={view.xmax} onChange={(xmax) => xmax > view.xmin && typeView({ xmax })} />
            </div>
            <div className="panel__row">
              <span className="panel__label">y</span>
              <NumberBox label="y from" value={view.ymin} onChange={(ymin) => ymin < view.ymax && typeView({ ymin })} />
              to
              <NumberBox label="y to" value={view.ymax} onChange={(ymax) => ymax > view.ymin && typeView({ ymax })} />
            </div>
          </>
        )}
        <button
          type="button"
          className="gp-add"
          onMouseDown={keepEditorFocus}
          onClick={() => update({ view: fitted(graph, buildScene(graph, exprs)) })}
        >
          {polar ? "Fit again" : "Fit height to curves"}
        </button>
        <label className="panel__check" onMouseDown={keepEditorFocus}>
          <input type="checkbox" checked={view.grid} onChange={(e) => setView({ grid: e.target.checked })} />
          Show grid
        </label>
        {!polar && (
          <>
            <label className="panel__check" onMouseDown={keepEditorFocus}>
              <input type="checkbox" checked={view.equal ?? false} onChange={(e) => setView({ equal: e.target.checked })} />
              Equal scale on x and y
            </label>
            <label className="panel__check" onMouseDown={keepEditorFocus}>
              <input type="checkbox" checked={view.pi ?? isPiRange(view.xmin, view.xmax)} onChange={(e) => setView({ pi: e.target.checked })} />
              Number x in π
            </label>
          </>
        )}
        <label className="panel__row">
          <span className="panel__label">x name</span>
          <input className="gp-name user-text" aria-label="x axis name" value={view.xlabel ?? ""} onChange={(e) => typeView({ xlabel: e.target.value })} />
        </label>
        <label className="panel__row">
          <span className="panel__label">y name</span>
          <input className="gp-name user-text" aria-label="y axis name" value={view.ylabel ?? ""} onChange={(e) => typeView({ ylabel: e.target.value })} />
        </label>
      </Panel>

      <Panel title="Position and Size">
        <div className="panel__row">
          <span className="panel__label">Width</span>
          <NumberBox label="Width (inches)" value={graph.width} step={0.25} onChange={(w) => w >= SIZE_LIMITS.width[0] && w <= SIZE_LIMITS.width[1] && type({ width: w })} />″
        </div>
        <div className="panel__row">
          <span className="panel__label">Height</span>
          <NumberBox label="Height (inches)" value={graph.height} step={0.25} onChange={(h) => h >= SIZE_LIMITS.height[0] && h <= SIZE_LIMITS.height[1] && type({ height: h })} />″
        </div>
      </Panel>
    </div>
  );
}
