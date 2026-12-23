// The small graph under a `plot` line. It looks like the page's graphs (same
// colours), sized for the pane.
import { useMemo } from "react";
import { svgPath, ticks, toPixels, type Point } from "../graph/plot";
import { formatNumber } from "../scratch/format";
import type { Plot } from "../scratch/plot";
import "./GraphView.css";

const WIDTH = 360;
const HEIGHT = 150;

const label = (v: number) => formatNumber(Number(v.toPrecision(6))).text.replace(/ /g, "");

/** Break the line where there's no value, or where it jumps off the chart. */
function lines(plot: Plot): Point[][] {
  const out: Point[][] = [[]];
  const tall = plot.ymax - plot.ymin;
  for (const p of plot.points) {
    const line = out[out.length - 1]!;
    const last = line[line.length - 1];
    if (!Number.isFinite(p[1])) out.push([]);
    else if (last && Math.abs(p[1] - last[1]) > 4 * tall) out.push([p]);
    else line.push(p);
  }
  return out.filter((l) => l.length > 1);
}

export function ScratchGraph({ plot }: { plot: Plot }) {
  const view = { xmin: plot.from, xmax: plot.to, ymin: plot.ymin, ymax: plot.ymax };
  const path = useMemo(() => svgPath(lines(plot), { ...view }, WIDTH, HEIGHT), [plot]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ox, oy] = toPixels([0, 0], view, WIDTH, HEIGHT);
  const xs = ticks(view.xmin, view.xmax, 4);
  const ys = ticks(view.ymin, view.ymax, 4);
  return (
    <div className="graph scratch__graph">
      <svg className="graph__svg user-text" width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Graph">
        <rect className="graph__bg" width={WIDTH} height={HEIGHT} />
        <g className="graph__grid">
          {xs.map((x) => {
            const [px] = toPixels([x, 0], view, WIDTH, HEIGHT);
            return <line key={x} x1={px} x2={px} y1={0} y2={HEIGHT} />;
          })}
          {ys.map((y) => {
            const [, py] = toPixels([0, y], view, WIDTH, HEIGHT);
            return <line key={y} x1={0} x2={WIDTH} y1={py} y2={py} />;
          })}
        </g>
        <g className="graph__axes">
          {oy >= 0 && oy <= HEIGHT && <line x1={0} x2={WIDTH} y1={oy} y2={oy} />}
          {ox >= 0 && ox <= WIDTH && <line x1={ox} x2={ox} y1={0} y2={HEIGHT} />}
        </g>
        <path className="graph__curve" d={path} style={{ stroke: "var(--horse-l1)" }} />
        <g className="graph__labels">
          {xs.map((x) => {
            const [px] = toPixels([x, 0], view, WIDTH, HEIGHT);
            return px > 24 && px < WIDTH - 24 && Math.abs(px - ox) > 8 ? (
              <text key={x} x={px} y={oy > HEIGHT - 16 && oy <= HEIGHT ? oy - 4 : HEIGHT - 3} textAnchor="middle">
                {label(x)}
              </text>
            ) : null;
          })}
          {ys.map((y) => {
            const [, py] = toPixels([0, y], view, WIDTH, HEIGHT);
            return py > 10 && py < HEIGHT - 16 ? (
              <text key={y} x={3} y={py - 3}>
                {label(y)}
              </text>
            ) : null;
          })}
        </g>
      </svg>
    </div>
  );
}
