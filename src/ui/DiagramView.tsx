// Draws a diagram: the page's static picture (also what prints), and the base
// layer under the editor's handles.
//
// Shapes and lines are SVG. Labels are HTML placed over it, not inside it:
// WebKit (the app's web view) draws MathLive's formulas in the wrong place
// inside an SVG <foreignObject>. Both scale together if the page is narrower
// than the drawing.
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { arrowHead, center, labelSpot, lineEnds, outline, type LabelSpot, type Point } from "../diagram/geometry";
import { labelText, parseLabel } from "../diagram/labels";
import { isShape, type Diagram, type Item } from "../diagram/model";
import { paint, type Paint } from "../diagram/paint";
import { diagramSize, linePath } from "../diagram/svg";
import { cssVarName } from "../theme/tokens";
import { Formula } from "./Formula";
import "./Diagram.css";

const LABEL_PX = 14;

export const paintOf = (item: Item): Paint => paint(item, (token) => `var(${cssVarName(token)})`);

/** CSS that puts something at a label spot in a `width` × `height` drawing. */
export function spotStyle(spot: LabelSpot, width: number, height: number): CSSProperties {
  return {
    left: `${(spot.x / width) * 100}%`,
    top: `${(spot.y / height) * 100}%`,
    transform: `translate(${(spot.ax - 1) * 50}%, ${(spot.ay - 1) * 50}%)`,
  };
}

/** Points as an SVG `points` attribute. */
export const pointList = (points: readonly Point[]): string => points.map((q) => `${q.x},${q.y}`).join(" ");

function Drawing({ diagram, item }: { diagram: Diagram; item: Item }) {
  const p = paintOf(item);
  const style: CSSProperties = { stroke: p.stroke, strokeWidth: p.width, strokeDasharray: item.dashed ? "6 4" : undefined };
  const fill: CSSProperties = { ...style, fill: p.fill, fillOpacity: p.fillOpacity };
  if (isShape(item)) {
    const c = center(item);
    if (item.type === "ellipse" || item.type === "dot") {
      return <ellipse cx={c.x} cy={c.y} rx={item.w / 2} ry={item.h / 2} style={fill} />;
    }
    if (item.type === "text" && !item.fill) return null;
    if (item.type === "polygon" || item.angle) return <polygon points={pointList(outline(item)!)} style={{ ...fill, strokeLinejoin: "round" }} />;
    return <rect x={item.x} y={item.y} width={item.w} height={item.h} style={fill} />;
  }
  const e = lineEnds(diagram, item);
  const head = item.type !== "line";
  return (
    <>
      <path d={linePath(e, item.type === "curve")} style={{ ...style, fill: "none", strokeLinecap: "round" }} />
      {head && (
        <polygon
          points={pointList(arrowHead(e))}
          style={{ fill: p.stroke }}
        />
      )}
    </>
  );
}

export function LabelContent({ label }: { label: string }) {
  return (
    <>
      {parseLabel(label).map((part, i) =>
        part.math ? <Formula key={i} latex={part.value} /> : <Fragment key={i}>{part.value}</Fragment>,
      )}
    </>
  );
}

export function DiagramView(props: {
  diagram: Diagram;
  /** The page's text width, px. */
  width?: number;
  /** The item whose label is being edited (its label is left out). */
  editing?: string | null;
  /** Extra SVG drawn on top (the editor's handles and guides). */
  children?: ReactNode;
}) {
  const { diagram, editing, children } = props;
  const size = diagramSize(diagram, props.width ?? diagram.width);
  const names = diagram.items
    .map((i) => labelText(i.label))
    .filter(Boolean)
    .join(", ");
  return (
    <div className="dgm" style={{ maxWidth: size.width, aspectRatio: `${size.width} / ${size.height}` }}>
      <svg
        className="dgm__svg"
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={names ? `Diagram: ${names}` : "Diagram"}
      >
        {diagram.items.map((item) => (
          <g key={item.id} data-item={item.type}>
            <Drawing diagram={diagram} item={item} />
          </g>
        ))}
        {children}
      </svg>
      {/* Sized against the drawing's width, so labels shrink with it. */}
      <div className="dgm__labels" style={{ fontSize: `${(LABEL_PX * 100) / size.width}cqw` }}>
        {diagram.items.map((item) =>
          item.label && item.id !== editing ? (
            <div
              key={item.id}
              className="dgm__label user-text"
              data-label={item.id}
              style={{ ...spotStyle(labelSpot(diagram, item), size.width, size.height), color: paintOf(item).text }}
            >
              <LabelContent label={item.label} />
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}
