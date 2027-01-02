// The diagram on the page: the picture, and drawing in it (double-click or
// Enter). All decisions are in src/diagram/edit.ts; this file turns mouse and
// keys into points and key names, and saves each finished gesture to the note
// as one undo step.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import {
  ARROWS,
  HANDLES,
  closes,
  finishPolygon,
  handleCursor,
  handlePoint,
  hitTest,
  initialState,
  keyPress,
  pointerDown,
  pointerMove,
  pointerUp,
  runCommand,
  shapeHandle,
  type Command,
  type EditState,
  type Result,
  type Tool,
} from "../diagram/edit";
import { itemBox, labelSpot, lineEnds, outline, pointAt, type Box, type Point } from "../diagram/geometry";
import { MAX_HEIGHT, MIN_HEIGHT, PX_PER_INCH, isLine, isShape, newId, type Diagram, type Item, type Shape } from "../diagram/model";
import { addForce, forceArrows, mapItems, neededHeight, pointForce, removeItems } from "../diagram/ops";
import { applySnap, buttonSpot, snapOffer, tilted, type Square } from "../diagram/rest";
import { diagramSize } from "../diagram/svg";
import { DiagramLabel } from "./DiagramLabel";
import { DiagramView, pointList, spotStyle } from "./DiagramView";
import { isMac, mod } from "../platform";

/** ⌘C in one diagram, ⌘V in another: kept here, not on the system clipboard. */
const clipboard: Item[] = [];

/** The custom event that asks a diagram on the page to start drawing. */
export const EDIT_EVENT = "horse-diagram-edit";
/** Asks a diagram to put a label that's still being typed into the note (before saving). */
export const KEEP_EVENT = "horse-diagram-keep";

interface LabelEdit {
  id: string;
  seed?: string;
}

export function DiagramEditor(props: {
  diagram: Diagram;
  /** The whole block is selected in the note. */
  selected: boolean;
  /** Save a finished change; `merge` joins it to the undo step before. */
  onCommit: (d: Diagram, merge: boolean) => void;
  /** Select the block in the note (editing keeps it selected). */
  onSelectBlock: () => void;
  /** Leave with the caret on the line below. */
  onLeave: () => void;
  onUndo: (redo: boolean) => void;
  /** The note's text area, which takes the focus back after a menu click. */
  noteElement: () => Element | null;
}) {
  const { diagram, selected } = props;
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<EditState>(initialState);
  const [label, setLabel] = useState<LabelEdit | null>(null);
  const [measured, setMeasured] = useState(0);
  const [drag, setDrag] = useState<{ y: number; from: number; height: number } | null>(null);
  /** Pointing at the snap button shows where the box would go. */
  const [ghost, setGhost] = useState(false);
  /** The last click placed a polygon's corner, so a double-click there means "done", not "label it". */
  const placing = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  // Events can arrive faster than React redraws, so the truth is kept in refs.
  const now = useRef(state);
  /** Set at once on leaving, before React redraws, so the focus isn't taken back. */
  const drawing = useRef(false);
  const current = useRef(diagram);
  useLayoutEffect(() => {
    current.current = diagram;
  }, [diagram]);

  /** What's in the open label box. */
  const draft = useRef<{ id: string; text: string } | null>(null);
  const width = measured || diagram.width;
  const shown: Diagram = state.preview ?? (drag ? { ...diagram, height: drag.height } : diagram);
  const size = diagramSize(shown, width);

  const set = (s: EditState) => {
    now.current = s;
    setState(s);
  };
  const commit = (d: Diagram, merge = false) => {
    current.current = d;
    props.onCommit({ ...d, width: Math.round(measured || d.width) }, merge);
  };
  const apply = (r: Result) => {
    set(r.state);
    if (r.clipboard) clipboard.splice(0, clipboard.length, ...r.clipboard);
    if (r.commit) commit(r.commit, r.merge);
    if (r.editLabel) setLabel(r.editLabel);
    if (r.exit) {
      stopEditing();
      props.onLeave();
    }
  };
  const focusSurface = () => surface.current?.focus({ preventScroll: true });

  const startEditing = () => {
    props.onSelectBlock();
    drawing.current = true;
    setEditing(true);
    requestAnimationFrame(() => {
      focusSurface();
      // Bring it into view if it isn't (Chromium's scroll anchoring can push a new one off the top).
      root.current?.scrollIntoView({ block: "nearest" });
    });
  };
  const withLabel = (d: Diagram, id: string, text: string): Diagram => {
    const item = d.items.find((i) => i.id === id);
    if (!item) return d;
    if (!text && item.type === "text") return removeItems(d, [id]);
    return text === item.label ? d : mapItems(d, [id], (i) => ({ ...i, label: text }));
  };
  /** Put a label still being typed into the note; the box stays open. */
  const keepDraft = () => {
    const open = draft.current;
    // Emptied text goes away when its box closes, not under the typing.
    if (!open?.text) return;
    const next = withLabel(current.current, open.id, open.text);
    if (next !== current.current) commit(next);
  };
  const stopEditing = () => {
    // A label still being typed is kept.
    const open = draft.current;
    draft.current = null;
    if (open) {
      const next = withLabel(current.current, open.id, open.text);
      if (next !== current.current) commit(next);
    }
    // So is a polygon that has enough corners.
    const polygon = finishPolygon(now.current, current.current);
    if (polygon.commit) commit(polygon.commit);
    drawing.current = false;
    setEditing(false);
    setLabel(null);
    set(initialState);
  };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    el.addEventListener(EDIT_EVENT, startEditing);
    el.addEventListener(KEEP_EVENT, keepDraft);
    return () => {
      el.removeEventListener(EDIT_EVENT, startEditing);
      el.removeEventListener(KEEP_EVENT, keepDraft);
    };
  });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => el.offsetWidth && setMeasured(el.offsetWidth);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  // A click anywhere else, or the note's selection moving away, ends the drawing.
  useEffect(() => {
    if (!editing) return;
    const outside = (e: globalThis.PointerEvent) => {
      const target = e.target as Element;
      // The math suggestion list floats outside the diagram.
      if (!root.current?.contains(target) && !target.closest?.(".suggestions")) stopEditing();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });
  useEffect(() => {
    if (!selected && editing) stopEditing();
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  // Undo can remove items; forget what's gone.
  useEffect(() => {
    const ids = new Set(diagram.items.map((i) => i.id));
    const s = now.current;
    if (s.selection.some((id) => !ids.has(id))) set({ ...s, selection: s.selection.filter((id) => ids.has(id)) });
    if (label && !ids.has(label.id)) setLabel(null);
  }, [diagram.items]); // eslint-disable-line react-hooks/exhaustive-deps

  const pointOf = (e: MouseEvent): Point => {
    const svg = surface.current?.querySelector(".dgm__svg");
    const r = svg?.getBoundingClientRect();
    if (!r || !r.width) return { x: 0, y: 0 };
    const k = size.width / r.width; // page zoom, or a narrower page
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  };
  const mods = (e: MouseEvent) => ({ shift: e.shiftKey, alt: e.altKey });

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!editing || e.button !== 0) return;
    e.preventDefault();
    focusSurface(); // also closes an open label, saving it
    e.currentTarget.setPointerCapture(e.pointerId);
    placing.current = now.current.gesture?.kind === "polygon";
    apply(pointerDown(now.current, current.current, pointOf(e), mods(e)));
  };
  const move = (e: PointerEvent) => {
    if (now.current.gesture) apply(pointerMove(now.current, current.current, pointOf(e), mods(e)));
  };
  const up = () => {
    if (now.current.gesture) apply(pointerUp(now.current, current.current));
  };

  const doubleClick = (e: MouseEvent) => {
    if (!editing) return startEditing();
    if (now.current.tool !== "select" || placing.current) return;
    const p = pointOf(e);
    const d = current.current;
    const hit = hitTest(d, [], p);
    if (hit.kind === "item") {
      set({ ...now.current, selection: [hit.id] });
      setLabel({ id: hit.id });
    } else {
      const id = newId();
      const text: Shape = { id, type: "text", x: p.x - 48, y: p.y - 12, w: 96, h: 24, label: "", color: "blue", dashed: false, fill: false };
      commit({ ...d, items: [...d.items, text] });
      set({ ...now.current, selection: [id] });
      setLabel({ id });
    }
  };

  const labelDone = (id: string, text: string, next: boolean, how: "key" | "blur") => {
    setLabel(null);
    draft.current = null;
    const d = current.current;
    const item = d.items.find((i) => i.id === id);
    if (!item) return;
    let after = withLabel(d, id, text);
    let open: LabelEdit | null = null;
    let selection = now.current.selection;
    if (next && isLine(item) && item.attached && item.a.glue) {
      // Tab on a force: on to the next one, or a new one.
      const forces = forceArrows(after, item.a.glue);
      const following = forces[forces.findIndex((f) => f.id === id) + 1];
      if (following) {
        open = { id: following.id };
        selection = [following.id];
      } else if (text) {
        const added = addForce(after, item.a.glue);
        if (added) {
          after = added.diagram;
          open = { id: added.id };
          selection = [added.id];
        }
      }
    }
    if (after !== d) commit(after);
    set({ ...now.current, selection });
    if (open) setLabel(open);
    else if (how === "key") focusSurface();
  };

  const keyDown = (e: KeyboardEvent) => {
    if (e.target !== surface.current) return; // a label box has its own keys
    if (!editing) return;
    const redoKey = !isMac && e.key.toLowerCase() === "y"; // Ctrl+Y
    if (mod(e) && (redoKey || e.key.toLowerCase() === "z") && now.current.gesture?.kind !== "polygon") {
      e.preventDefault();
      e.stopPropagation();
      props.onUndo(e.shiftKey || redoKey);
      return;
    }
    const r = keyPress(
      now.current,
      current.current,
      { key: e.key, meta: e.metaKey || e.ctrlKey, shift: e.shiftKey, alt: e.altKey, repeat: e.repeat },
      clipboard,
    );
    if (r.used) {
      e.preventDefault();
      e.stopPropagation();
    }
    apply(r);
  };

  const command = (cmd: Command) => {
    apply(runCommand(now.current, current.current, cmd));
    if (cmd !== "done" && cmd !== "force" && cmd !== "label") focusSurface();
  };
  const pick = (tool: Tool) => {
    // Another tool ends a polygon being clicked out: kept if it has enough corners.
    if (now.current.gesture) apply(finishPolygon(now.current, current.current));
    set({ ...now.current, tool });
    focusSurface();
  };

  // The bottom edge: drag (or ↑ ↓) to change the height.
  const heightFor = (inches: number) =>
    Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, neededHeight(current.current), inches)) * 16) / 16;
  const grip = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ y: e.clientY, from: current.current.height, height: current.current.height });
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!drag) return;
      const r = surface.current?.querySelector(".dgm__svg")?.getBoundingClientRect();
      const k = r?.width ? size.width / r.width : 1;
      setDrag({ ...drag, height: heightFor(drag.from + ((e.clientY - drag.y) * k) / PX_PER_INCH) });
    },
    onPointerUp: () => {
      if (drag && drag.height !== drag.from) commit({ ...current.current, height: drag.height });
      setDrag(null);
    },
    onKeyDown: (e: KeyboardEvent) => {
      const step = e.key === "ArrowDown" ? 0.25 : e.key === "ArrowUp" ? -0.25 : 0;
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      const height = heightFor(current.current.height + step);
      if (height !== current.current.height) commit({ ...current.current, height }, e.repeat);
    },
  };

  // A box near a slope can be snapped onto it, and a tilted one put straight again.
  const still = !state.gesture || state.gesture.kind === "move" || state.gesture.kind === "end";
  const offer = editing && !label && still ? snapOffer(shown, state.selection) : null;
  const snapId = offer?.id ?? (editing && !label && !state.gesture ? tilted(shown, state.selection)?.id : undefined);
  const snapAt = snapId ? buttonSpot(shown, snapId, size.width, size.height) : null;

  const labelItem = label && shown.items.find((i) => i.id === label.id);
  const classes = ["diagram", editing && "diagram--editing", selected && !editing && "is-selected"].filter(Boolean).join(" ");

  return (
    <div
      ref={root}
      className={classes}
      // Esc from a tool button goes back to the drawing.
      onKeyDown={(e) => {
        if (editing && e.key === "Escape" && (e.target as Element).closest(".diagram__tools, .diagram__grip")) focusSurface();
      }}
      // A menu item (Undo, Paste) focuses the note; while drawing, take the keys back.
      onBlur={(e) => {
        if (!editing || !e.relatedTarget || e.relatedTarget !== props.noteElement()) return;
        setTimeout(() => drawing.current && focusSurface());
      }}
    >
      {editing && <ToolStrip state={state} diagram={diagram} pick={pick} run={command} />}
      <div
        ref={surface}
        className={`diagram__surface diagram__surface--${state.tool}`}
        tabIndex={editing ? 0 : -1}
        role="application"
        aria-label={editing ? "Diagram drawing area. Tab picks shapes, Escape goes back." : "Diagram. Press Enter to draw."}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={doubleClick}
        onKeyDown={keyDown}
        onContextMenu={(e) => editing && e.preventDefault()}
      >
        <DiagramView diagram={shown} width={width} editing={label?.id}>
          {editing && <Overlay state={state} diagram={shown} />}
          {offer && ghost && (
            <polygon
              className="dgm__glue"
              points={pointList(outline(applySnap(shown, offer).items.find((i): i is Shape => i.id === offer.id && isShape(i))!)!)}
            />
          )}
          {selected && !editing && <Handles box={{ x: 0, y: 0, w: size.width, h: size.height }} />}
        </DiagramView>
        {snapAt && (
          <button
            type="button"
            className="diagram__snap"
            style={spotStyle({ ...snapAt, ax: 0, ay: 0 }, size.width, size.height)}
            title={offer ? "Turn the box to lie on the slanted line (/)" : "Turn the box straight again (/)"}
            // The drawing under it must not see this click, or lose the keys to it.
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseDown={(e) => e.preventDefault()}
            onDoubleClick={(e) => e.stopPropagation()}
            onPointerEnter={() => setGhost(true)}
            onPointerLeave={() => setGhost(false)}
            onClick={() => {
              setGhost(false);
              command("snap");
            }}
          >
            {offer ? "Snap" : "Straighten"}
          </button>
        )}
        {shown.items.length === 0 && !state.gesture && (
          <div className="diagram__hint">
            {editing ? "Drag to draw: r box, o ellipse, a arrow, t text. P clicks out a polygon. Esc goes back." : "Empty diagram. Double-click or press Enter to draw."}
          </div>
        )}
        {label && labelItem && (
          <DiagramLabel
            key={label.id}
            label={labelItem.label}
            seed={label.seed}
            style={spotStyle(labelSpot(shown, labelItem), size.width, size.height)}
            onDone={(text, next, how) => labelDone(label.id, text, next, how)}
            onDraft={(text) => (draft.current = { id: label.id, text })}
            onAim={(arrow) => {
              const aimed = pointForce(current.current, label.id, ARROWS[arrow]);
              if (aimed) commit(aimed);
            }}
          />
        )}
      </div>
      {(editing || selected) && (
        <div
          className="diagram__grip"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Diagram height"
          aria-valuenow={shown.height}
          aria-valuemin={MIN_HEIGHT}
          aria-valuemax={MAX_HEIGHT}
          tabIndex={0}
          title="Drag to change the height"
          {...grip}
        />
      )}
    </div>
  );
}

/** The eight squares of a selected object, as Draw and the graphs show them. */
function Handles({ box, shape }: { box: Box; shape?: Shape }) {
  const angle = shape?.angle;
  return (
    <g className="dgm__handles">
      {angle ? (
        <polygon className="dgm__outline" points={pointList(outline(shape)!)} />
      ) : (
        <rect className="dgm__outline" x={box.x} y={box.y} width={box.w} height={box.h} />
      )}
      {HANDLES.map((_, i) => {
        const p = angle ? shapeHandle(shape, i) : handlePoint(box, i);
        return <rect key={i} className="dgm__handle" style={{ cursor: handleCursor(i, angle) }} x={p.x - 3} y={p.y - 3} width={6} height={6} />;
      })}
    </g>
  );
}

/** The little square that means "at right angles", in the corner between an arrow and a tilted box's side. */
function SquareMark({ foot, out }: Square) {
  const size = 11;
  const at = (along: number, away: number): Point => ({
    x: foot.x - out.y * along + out.x * away,
    y: foot.y + out.x * along + out.y * away,
  });
  const side = [at(-28, 0), at(28, 0)];
  return (
    <g data-square>
      <polyline className="dgm__side" points={pointList(side)} />
      <polygon className="dgm__square" points={pointList([at(0, 0), at(size, 0), at(size, size), at(0, size)])} />
    </g>
  );
}

function Overlay({ state, diagram }: { state: EditState; diagram: Diagram }) {
  const picked = diagram.items.filter((i) => state.selection.includes(i.id));
  const one = picked.length === 1 ? picked[0] : null;
  const hint = state.glueHint ? diagram.items.find((i) => i.id === state.glueHint) : null;
  const knob = (p: Point, key: string) => <rect key={key} className="dgm__handle" x={p.x - 3.5} y={p.y - 3.5} width={7} height={7} />;
  let marks: ReactNode = picked.map((item) => {
    const b = itemBox(diagram, item);
    if (isLine(item)) {
      const e = lineEnds(diagram, item);
      return (
        <g key={item.id}>
          {knob(e.a, "a")}
          {knob(e.b, "b")}
        </g>
      );
    }
    return <rect key={item.id} className="dgm__outline" x={b.x - 1} y={b.y - 1} width={b.w + 2} height={b.h + 2} />;
  });
  if (one && one.type === "polygon") marks = <>{outline(one)!.map((p, i) => knob(p, String(i)))}</>;
  else if (one && isShape(one) && one.type !== "dot") marks = <Handles box={itemBox(diagram, one)} shape={one} />;
  const g = state.gesture;
  const drawn = g?.kind === "polygon" ? g : null;
  if (one && isLine(one) && one.type === "curve") {
    const mid = pointAt(lineEnds(diagram, one), 0.5);
    marks = (
      <>
        {marks}
        <circle className="dgm__handle" cx={mid.x} cy={mid.y} r={4} />
      </>
    );
  }
  return (
    <>
      {hint && isShape(hint) && (
        <>
          {hint.type === "polygon" || hint.angle ? (
            <polygon className="dgm__glue" points={pointList(outline(hint)!)} />
          ) : (
            <rect className="dgm__glue" x={hint.x - 3} y={hint.y - 3} width={hint.w + 6} height={hint.h + 6} />
          )}
        </>
      )}
      {state.guides.map((g) =>
        g.axis === "x" ? (
          <line key={`x${g.at}`} className="dgm__guide" x1={g.at} x2={g.at} y1={0} y2="100%" />
        ) : (
          <line key={`y${g.at}`} className="dgm__guide" x1={0} x2="100%" y1={g.at} y2={g.at} />
        ),
      )}
      {marks}
      {state.square && <SquareMark {...state.square} />}
      {drawn && (
        <g data-drawing={drawn.points.length}>
          <polyline className="dgm__draft" points={pointList([...drawn.points, drawn.at])} />
          {drawn.points.map((p, i) => knob(p, String(i)))}
          {/* The first corner fills in when a click would close the shape. */}
          <circle className={closes(drawn.points, drawn.at) ? "dgm__close is-ready" : "dgm__close"} cx={drawn.points[0]!.x} cy={drawn.points[0]!.y} r={7} />
        </g>
      )}
      {state.marquee && (
        <rect className="dgm__marquee" x={state.marquee.x} y={state.marquee.y} width={state.marquee.w} height={state.marquee.h} />
      )}
    </>
  );
}

const TOOLS: { tool: Tool; name: string; key: string; path: string }[] = [
  { tool: "select", name: "Select", key: "V", path: "M4 2l9 6-4 1-2 4z" },
  { tool: "rect", name: "Box", key: "R", path: "M2 4h12v8H2z" },
  { tool: "ellipse", name: "Ellipse", key: "O", path: "M8 3.5c3.6 0 6 2 6 4.5s-2.4 4.5-6 4.5-6-2-6-4.5 2.4-4.5 6-4.5z" },
  { tool: "polygon", name: "Polygon", key: "P", path: "M8 2l6 4.5-2.3 7H4.3L2 6.5z" },
  { tool: "text", name: "Text", key: "T", path: "M3 4V3h10v1M8 3v10M6 13h4" },
  { tool: "dot", name: "Dot", key: "D", path: "M8 6a2 2 0 1 0 .01 0z" },
  { tool: "line", name: "Line", key: "L", path: "M3 13L13 3" },
  { tool: "arrow", name: "Arrow", key: "A", path: "M3 13L13 3M7 3h6v6" },
  { tool: "curve", name: "Curved arrow", key: "C", path: "M3 13C3 7 7 4 13 4M10 1.5L13 4l-3 3" },
];

function ToolStrip(props: { state: EditState; diagram: Diagram; pick: (t: Tool) => void; run: (c: Command) => void }) {
  const picked = props.diagram.items.filter((i) => props.state.selection.includes(i.id));
  const none = picked.length === 0;
  const canForce = picked.some(isShape) || picked.some((i) => isLine(i) && i.a.glue);
  const color = picked[0]?.color;
  const button = (cmd: Command, name: string, key: string, content: ReactNode, disabled = none, pressed?: boolean) => (
    <button
      type="button"
      className="diagram__btn"
      aria-label={name}
      aria-pressed={pressed}
      title={`${name} (${key})`}
      disabled={disabled}
      onClick={() => props.run(cmd)}
    >
      {content}
    </button>
  );
  return (
    // Clicking a button must not take the keys away from the drawing.
    <div className="diagram__tools" role="toolbar" aria-label="Diagram tools" onMouseDown={(e) => e.preventDefault()}>
      {TOOLS.map((t) => (
        <button
          key={t.tool}
          type="button"
          className="diagram__btn"
          aria-label={t.name}
          aria-pressed={props.state.tool === t.tool}
          title={`${t.name} (${t.key})`}
          onClick={() => props.pick(t.tool)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d={t.path} />
          </svg>
        </button>
      ))}
      <span className="diagram__sep" />
      {button(
        "color",
        "Color",
        "K",
        <span className="diagram__swatch" style={{ background: `var(--horse-${!color || color === "blue" ? "shape-line" : color})` }} />,
      )}
      {button("dashed", "Dashed", "H", "Dashed", none, picked[0]?.dashed ?? false)}
      {button("fill", "Fill", "I", "Fill", !picked.some(isShape), picked.find(isShape)?.fill ?? false)}
      <span className="diagram__sep" />
      {button("front", "Bring to front", "]", "Front")}
      {button("back", "Send to back", "[", "Back")}
      {button("delete", "Delete", "⌫", "Delete")}
      <span className="diagram__sep" />
      {button("force", "Add force arrow", "F, then Option+arrows to aim", "+ Force", !canForce)}
      <span className="diagram__spacer" />
      {button("done", "Done", "Esc", "Done", false)}
    </div>
  );
}
