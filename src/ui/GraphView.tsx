// Draws a graph: grid, axes with numbers, and one curve per expression
// (Milestone 6). Cartesian graphs use the stored view; polar graphs fit
// themselves around the curve with equal scales, centred on the focus (the
// origin), which is where the star sits in an orbit.
import { useMemo } from "react";
import { GraphParseError, toPlottable, type Plottable } from "../graph/evaluate";
import type { GraphAttrs, Series } from "../graph/graphModel";
import { fitPolar, sampleCurve, svgPath, tickLabel, ticks, toPixels, type Viewport } from "../graph/plot";
import "./GraphView.css";

const PX_PER_INCH = 96;

interface Curve {
  id: string;
  color: Series;
  path: string;
  error: string | null;
}

export function GraphView({ graph, latex }: { graph: GraphAttrs; latex: { id: string; latex: string; color: Series }[] }) {
  const width = Math.round(graph.width * PX_PER_INCH);
  const height = Math.round(graph.height * PX_PER_INCH);
  const env = useMemo(() => Object.fromEntries(graph.variables.map((v) => [v.name, v.value])), [graph.variables]);

  const { curves, view, polar } = useMemo(() => {
    const plots = latex.map((e) => {
      try {
        return { e, p: toPlottable(e.latex) as Plottable | null, error: null as string | null };
      } catch (err) {
        return { e, p: null, error: err instanceof GraphParseError ? err.message : "This formula can't be graphed." };
      }
    });
    const isPolar = plots.some((x) => x.p?.kind === "polar") && !plots.some((x) => x.p?.kind === "cartesian");
    let v: Viewport = graph.view;
    if (isPolar) {
      const all = plots.flatMap((x) => (x.p ? sampleCurve(x.p, env, graph.view, 360) : []));
      v = fitPolar(all, width / height);
    }
    const out: Curve[] = plots.map(({ e, p, error }) => ({
      id: e.id,
      color: e.color,
      path: p ? svgPath(sampleCurve(p, env, v), v, width, height) : "",
      error,
    }));
    return { curves: out, view: v, polar: isPolar };
  }, [latex, env, graph.view, width, height]);

  const xs = ticks(view.xmin, view.xmax, Math.max(4, Math.round(width / 70)));
  const ys = ticks(view.ymin, view.ymax, Math.max(3, Math.round(height / 50)));
  const [ox, oy] = toPixels([0, 0], view, width, height);
  const errors = curves.filter((c) => c.error);

  return (
    <div className="graph">
      <svg
        className="graph__svg"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={polar ? "Polar graph" : "Graph"}
      >
        <rect className="graph__bg" width={width} height={height} />
        {graph.view.grid && (
          <g className="graph__grid">
            {xs.map((x) => {
              const [px] = toPixels([x, 0], view, width, height);
              return <line key={`x${x}`} x1={px} x2={px} y1={0} y2={height} />;
            })}
            {ys.map((y) => {
              const [, py] = toPixels([0, y], view, width, height);
              return <line key={`y${y}`} x1={0} x2={width} y1={py} y2={py} />;
            })}
          </g>
        )}
        <g className="graph__axes">
          {oy >= 0 && oy <= height && <line x1={0} x2={width} y1={oy} y2={oy} />}
          {ox >= 0 && ox <= width && <line x1={ox} x2={ox} y1={0} y2={height} />}
        </g>
        <g className="graph__labels">
          {xs
            .filter((x) => x !== 0)
            .map((x) => {
              const [px] = toPixels([x, 0], view, width, height);
              const py = Math.min(Math.max(oy + 13, 12), height - 3);
              return (
                <text key={`lx${x}`} x={px} y={py} textAnchor="middle">
                  {tickLabel(x)}
                </text>
              );
            })}
          {ys
            .filter((y) => y !== 0)
            .map((y) => {
              const [, py] = toPixels([0, y], view, width, height);
              const px = Math.min(Math.max(ox - 4, 24), width - 3);
              return (
                <text key={`ly${y}`} x={px} y={py + 4} textAnchor="end">
                  {tickLabel(y)}
                </text>
              );
            })}
        </g>
        {polar && <circle className="graph__focus" cx={ox} cy={oy} r={3} />}
        {curves.map((c) => (
          <path key={c.id} className="graph__curve" d={c.path} style={{ stroke: `var(--horse-${c.color})` }} />
        ))}
      </svg>
      {errors.length > 0 && (
        <div className="graph__errors">
          {errors.map((c) => (
            <div key={c.id}>{c.error}</div>
          ))}
        </div>
      )}
    </div>
  );
}
