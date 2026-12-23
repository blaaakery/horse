// The things you can do to a graph's window, shared by the keyboard, the
// little buttons on the graph and the Graph panel: fit, zoom and pan.
import { fitHeight } from "./fit";
import type { GraphAttrs, GraphView } from "./graphModel";
import { panView, zoomView, type Viewport } from "./plot";
import type { Scene } from "./scene";

/** The stored view for a new window. A polar graph stops fitting itself once you move it. */
export function movedView(view: GraphView, scene: Scene, to: Viewport): GraphView {
  return { ...view, ...to, ...(scene.polar ? { manual: true } : {}) };
}

/** Sensible y bounds for the x range on screen; a polar graph goes back to fitting itself. */
export function fitted(graph: GraphAttrs, scene: Scene): GraphView {
  if (scene.polar) {
    const { manual: _, ...view } = graph.view;
    void _;
    return view;
  }
  // With equal scale on, the window is then widened to match, so everything still shows.
  return { ...graph.view, ...fitHeight(scene.series.map((s) => s.item), scene.env, scene.view) };
}

export type Move = "left" | "right" | "up" | "down" | "in" | "out" | "fit";

/** One key press or button click. */
export function moved(graph: GraphAttrs, scene: Scene, move: Move): GraphView {
  if (move === "fit") return fitted(graph, scene);
  const { view, width, height } = scene;
  if (move === "in" || move === "out") {
    return movedView(graph.view, scene, zoomView(view, move === "in" ? 0.8 : 1.25, [width / 2, height / 2], width, height));
  }
  // Arrows move the window, so the picture slides the other way.
  const dx = move === "left" ? 0.1 * width : move === "right" ? -0.1 * width : 0;
  const dy = move === "up" ? 0.1 * height : move === "down" ? -0.1 * height : 0;
  return movedView(graph.view, scene, panView(view, dx, dy, width, height));
}
