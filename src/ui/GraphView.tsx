// Draws a graph as a picture: the scene (src/graph/scene.ts) as SVG
// (src/graph/svg.ts) in the theme's colors. On its own it is static (the
// scratch pane uses it so); GraphLive.tsx adds trace, pan and zoom on top.
import { useId, useMemo, type ReactNode, type SVGProps, type Ref } from "react";
import type { GraphAttrs, Series } from "../graph/graphModel";
import { buildScene, type Scene } from "../graph/scene";
import { sceneMarkup } from "../graph/svg";
import "./GraphView.css";

export { graphToSvg } from "../graph/svg";

const themeColor = (token: string) => `var(--horse-${token.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()})`;

export interface GraphViewProps {
  graph: GraphAttrs;
  latex: { id: string; latex: string; color: Series }[];
}

/** The scene for a graph, recomputed only when something in it changes. */
export function useScene(graph: GraphAttrs, latex: GraphViewProps["latex"]): Scene {
  const key = JSON.stringify([graph, latex.map((e) => [e.id, e.latex, e.color])]);
  // The key holds everything the scene reads.
  return useMemo(() => buildScene(graph, latex), [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function GraphPicture(props: { graph: GraphAttrs; scene: Scene; svgRef?: Ref<SVGSVGElement>; svgProps?: SVGProps<SVGSVGElement>; children?: ReactNode }) {
  const { graph, scene, svgRef, svgProps, children } = props;
  const id = `graph-clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const markup = useMemo(() => sceneMarkup(scene, graph.view, themeColor, id), [scene, graph.view, id]);
  return (
    <svg
      {...svgProps}
      ref={svgRef}
      className="graph__svg"
      width={scene.width}
      height={scene.height}
      viewBox={`0 0 ${scene.width} ${scene.height}`}
      role="img"
      aria-label={scene.polar ? "Polar graph" : "Graph"}
    >
      <g dangerouslySetInnerHTML={{ __html: markup }} />
      {children}
    </svg>
  );
}

export function GraphErrors({ scene }: { scene: Scene }) {
  if (scene.errors.length === 0) return null;
  return (
    <div className="graph__errors">
      {scene.errors.map((e) => (
        <div key={e.id}>{e.message}</div>
      ))}
    </div>
  );
}

export function GraphView({ graph, latex }: GraphViewProps) {
  const scene = useScene(graph, latex);
  return (
    <div className="graph">
      <GraphPicture graph={graph} scene={scene} />
      <GraphErrors scene={scene} />
    </div>
  );
}
