// The graph as it behaves on the page: hover to read points off the curves;
// when it's selected, drag to pan, pinch or ⌘-scroll to zoom, and resize by
// the handles; sliders (with play) underneath. Anything that moves is only a
// preview until it stops (graph/change.ts).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type PointerEvent } from "react";
import type { Editor } from "@tiptap/core";
import { fitted, moved, movedView, type Move } from "../graph/act";
import { commitPreview, getPreview, setPreview, subscribePreview, updateGraph, withVariables } from "../graph/change";
import { SIZE_LIMITS, type GraphAttrs, type GraphVariable } from "../graph/graphModel";
import { formatNumber, panView, toPixels, zoomView, type Viewport } from "../graph/plot";
import type { Point } from "../graph/sample";
import { PX_PER_INCH, type Scene } from "../graph/scene";
import { namedPoints, traceAt, type Named } from "../graph/trace";
import { GraphErrors, GraphPicture, useScene, type GraphViewProps } from "./GraphView";
import { holdStill } from "./holdStill";
import "./GraphLive.css";

/** Seconds for a slider to sweep from one end to the other. */
const SWEEP = 4;
const HANDLES = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
] as const;

const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

/** A point of the pointer in the picture's own pixels. */
function inPicture(svg: SVGSVGElement, scene: Scene, e: { clientX: number; clientY: number }): Point {
  const r = svg.getBoundingClientRect();
  const k = r.width ? scene.width / r.width : 1;
  return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
}

type Drag =
  | { kind: "pan"; x: number; y: number; view: Viewport; moved: boolean }
  | { kind: "size"; x: number; y: number; sx: number; sy: number; width: number; height: number; scale: number };

export function GraphLive(props: {
  editor: Editor;
  getPos: () => number | undefined;
  graph: GraphAttrs;
  latex: GraphViewProps["latex"];
  selected: boolean;
}) {
  const { editor, getPos, latex, selected } = props;
  const preview = useSyncExternalStore(
    (l) => subscribePreview(editor, l),
    () => getPreview(editor),
  );
  const graph = preview && preview.pos === getPos() ? { ...props.graph, ...preview.patch } : props.graph;
  const scene = useScene(graph, latex);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [sizing, setSizing] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  // The latest values, for listeners added outside React and for the play loop.
  const now = useRef({ graph, scene });
  useEffect(() => {
    now.current = { graph, scene };
  });

  // Named points are only looked for once the pointer is over the graph, once per picture.
  const cache = useRef<{ scene: Scene; named: Named[] } | null>(null);
  const trace = useMemo(() => {
    if (!pointer) return null;
    if (cache.current?.scene !== scene) cache.current = { scene, named: namedPoints(scene) };
    return traceAt(scene, pointer, cache.current.named);
  }, [pointer, scene]);

  const show = (patch: Partial<GraphAttrs>) => {
    const pos = getPos();
    if (pos !== undefined) setPreview(editor, pos, patch);
  };
  const act = (move: Move) => {
    const pos = getPos();
    if (pos !== undefined) updateGraph(editor, pos, { view: moved(graph, scene, move) });
  };
  const select = () => {
    const pos = getPos();
    if (pos !== undefined && !selected) editor.commands.setNodeSelection(pos);
  };

  // Pinch and ⌘-scroll zoom around the pointer. A plain scroll still scrolls the note.
  useEffect(() => {
    const el = svg.current;
    if (!el || !selected) return;
    let timer: number | undefined;
    let view: Viewport | null = null;
    let pinch = 1;
    const zoom = (factor: number, e: { clientX: number; clientY: number }) => {
      const { graph: g, scene: s } = now.current;
      view = zoomView(view ?? s.view, factor, inPicture(el, s, e), s.width, s.height);
      const pos = getPos();
      if (pos !== undefined) setPreview(editor, pos, { view: movedView(g.view, s, view) });
      // One gesture, one undo step: write it down once the fingers stop.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        view = null;
        commitPreview(editor);
      }, 250);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.01), e);
    };
    // WebKit (the app itself) reports a pinch as "gesture" events instead.
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    const gesture = (e: Event) => {
      e.preventDefault();
      const g = e as Gesture;
      if (e.type === "gesturechange" && g.scale > 0) zoom(pinch / g.scale, g);
      pinch = g.scale || 1;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", gesture);
    el.addEventListener("gesturechange", gesture);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", gesture);
      el.removeEventListener("gesturechange", gesture);
      window.clearTimeout(timer);
      if (view) queueMicrotask(() => commitPreview(editor));
    };
  }, [selected, editor, getPos]);

  // Play: sweep one slider back and forth until a click, or until the graph is left.
  useEffect(() => {
    if (!playing) return;
    const first = now.current.scene.variables.find((v) => v.name === playing);
    if (!first || !(first.max > first.min)) return;
    const from = Math.min(1, Math.max(0, (first.value - first.min) / (first.max - first.min)));
    let start: number | null = null;
    let frame = requestAnimationFrame(function step(t) {
      start ??= t;
      const s = (from + (t - start) / 1000 / SWEEP) % 2;
      const value = first.min + (s <= 1 ? s : 2 - s) * (first.max - first.min);
      const pos = getPos();
      if (pos !== undefined) {
        setPreview(editor, pos, { variables: withVariables(now.current.graph.variables, [{ ...first, value: Number(value.toPrecision(4)) }]) });
      }
      frame = requestAnimationFrame(step);
    });
    const stop = (e: Event) => {
      if (e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") return;
      if (e.target instanceof Element && e.target.closest(`[data-play="${playing}"]`) && svg.current?.closest(".graph-live")?.contains(e.target)) return;
      setPlaying(null);
    };
    document.addEventListener("pointerdown", stop, true);
    document.addEventListener("keydown", stop, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", stop, true);
      document.removeEventListener("keydown", stop, true);
      queueMicrotask(() => commitPreview(editor));
    };
  }, [playing, editor, getPos]);
  // Leaving the graph stops it.
  const [wasSelected, setWasSelected] = useState(selected);
  if (wasSelected !== selected) {
    setWasSelected(selected);
    if (!selected) setPlaying(null);
  }

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!selected || e.button !== 0) return;
    // Keeps the graph from being dragged off as a block.
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    editor.view.focus();
    drag.current = { kind: "pan", x: e.clientX, y: e.clientY, view: scene.view, moved: false };
    setPointer(null);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (d?.kind !== "pan") {
      setPointer(inPicture(e.currentTarget, scene, e));
      return;
    }
    const k = scene.width / (e.currentTarget.getBoundingClientRect().width || scene.width);
    const dx = (e.clientX - d.x) * k;
    const dy = (e.clientY - d.y) * k;
    d.moved ||= Math.hypot(dx, dy) > 3;
    if (d.moved) show({ view: movedView(graph.view, scene, panView(d.view, dx, dy, scene.width, scene.height)) });
  };
  const up = () => {
    drag.current = null;
    setSizing(false);
    commitPreview(editor);
  };

  const startSize = (e: PointerEvent<HTMLElement>, sx: number, sy: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    // The page may be zoomed, and a narrow window may show the graph smaller than its size:
    // start from what's on screen, so the handle stays under the pointer.
    const stage = e.currentTarget.closest<HTMLElement>(".graph-live__stage");
    const laidOut = stage?.offsetWidth || scene.width;
    const scale = (stage?.getBoundingClientRect().width || laidOut) / laidOut;
    const shrink = Math.min(1, laidOut / scene.width);
    drag.current = { kind: "size", x: e.clientX, y: e.clientY, sx, sy, width: graph.width * shrink, height: graph.height, scale };
    setSizing(true);
  };
  const size = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (d?.kind !== "size") return;
    const inches = (px: number) => px / (d.scale || 1) / PX_PER_INCH;
    const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(v * 20) / 20));
    // The graph stays centred, so a side moves half as far as the width grows.
    show({
      width: clamp(d.width + 2 * d.sx * inches(e.clientX - d.x), SIZE_LIMITS.width),
      height: clamp(d.height + d.sy * inches(e.clientY - d.y), SIZE_LIMITS.height),
    });
  };

  const setVariable = (v: GraphVariable) => show({ variables: withVariables(graph.variables, [v]) });
  const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const dot = trace && toPixels(trace.at, scene.view, scene.width, scene.height);
  const flip = dot ? dot[0] > scene.width - (trace.label.length * 6.5 + 12) : false;

  return (
    <div className="graph-live">
      <div className="graph-live__stage">
        <GraphPicture
          graph={graph}
          scene={scene}
          svgRef={svg}
          svgProps={{
            onPointerDown: down,
            onPointerMove: move,
            onPointerUp: up,
            onPointerCancel: up,
            onPointerLeave: () => setPointer(null),
            onDragStart: (e) => selected && e.preventDefault(),
          }}
        >
          {trace && dot && (
            <g className="graph__trace" pointerEvents="none">
              <circle cx={dot[0]} cy={dot[1]} r={4.5} fill={`var(--horse-${trace.color})`} stroke="var(--horse-chart-bg)" strokeWidth={2} />
              <text x={dot[0] + (flip ? -8 : 8)} y={dot[1] < 20 ? dot[1] + 16 : dot[1] - 8} textAnchor={flip ? "end" : "start"}>
                {trace.label}
              </text>
            </g>
          )}
        </GraphPicture>
        {selected && (
          <div className="graph__handles" data-graph-ui aria-hidden="true">
            {HANDLES.map(([sx, sy]) => (
              <span
                key={`${sx},${sy}`}
                className="graph__handle"
                data-handle={`${sx},${sy}`}
                style={{ left: `${(sx + 1) * 50}%`, top: `${(sy + 1) * 50}%`, cursor: sx === 0 ? "ns-resize" : sy === 0 ? "ew-resize" : sx === sy ? "nwse-resize" : "nesw-resize" }}
                onPointerDown={(e) => startSize(e, sx, sy)}
                onPointerMove={size}
                onPointerUp={up}
                onPointerCancel={up}
              />
            ))}
          </div>
        )}
        {sizing && (
          <span className="graph__size" role="status">
            {graph.width.toFixed(2)} × {graph.height.toFixed(2)} in
          </span>
        )}
        <span className="graph__tools" data-graph-ui>
          <button type="button" title="Fit the height to the curves" onMouseDown={keepEditorFocus} onClick={() => updateTo(fitted(graph, scene))}>
            Fit
          </button>
          <button type="button" aria-label="Zoom in" title="Zoom in (+)" onMouseDown={keepEditorFocus} onClick={() => act("in")}>
            +
          </button>
          <button type="button" aria-label="Zoom out" title="Zoom out (−)" onMouseDown={keepEditorFocus} onClick={() => act("out")}>
            −
          </button>
        </span>
      </div>
      <GraphErrors scene={scene} />
      {scene.variables.length > 0 && (
        <div className="graph__sliders" data-graph-ui onPointerDown={holdStill}>
          {scene.variables.map((v) => (
            <span key={v.name} className="graph__slider">
              <button
                type="button"
                data-play={v.name}
                aria-label={playing === v.name ? `Stop ${v.name}` : `Play ${v.name}`}
                title={still ? "Off while Reduce Motion is on" : playing === v.name ? "Stop" : "Play"}
                disabled={still}
                onMouseDown={keepEditorFocus}
                onClick={() => {
                  select();
                  setPlaying(playing === v.name ? null : v.name);
                }}
              >
                {playing === v.name ? "■" : "▶"}
              </button>
              <span className="graph__name user-text">{v.name === "theta" ? "θ" : v.name}</span>
              <input
                type="range"
                aria-label={`${v.name} on the graph`}
                min={v.min}
                max={v.max}
                step="any"
                value={v.value}
                onChange={(e) => setVariable({ ...v, value: Number(Number(e.target.value).toPrecision(4)) })}
                onPointerUp={() => {
                  commitPreview(editor);
                  editor.view.focus();
                }}
                onKeyUp={() => commitPreview(editor)}
                onBlur={() => commitPreview(editor)}
              />
              <span className="graph__value">{formatNumber(v.value, 3)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  function updateTo(view: GraphAttrs["view"]) {
    const pos = getPos();
    if (pos !== undefined) updateGraph(editor, pos, { view });
  }
}
