// The line between two panes: drag it to resize them, arrow keys when it has
// the keyboard, double-click to go back to the default size.
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import "./Splitter.css";

interface Props {
  label: string;
  /** "vertical" is an upright line between left and right panes. */
  orientation: "vertical" | "horizontal";
  /** The size now, measured when a drag starts (the pane may be sized to fit its content). */
  size: () => number;
  min: number;
  max: number;
  /** +1 if dragging right / down makes the pane bigger, −1 if it makes it smaller. */
  grows: 1 | -1;
  onSize: (px: number) => void;
  onReset: () => void;
}

const STEP = 16;

export function Splitter(p: Props) {
  const drag = useRef<{ at: number; size: number } | null>(null);
  const along = (e: PointerEvent) => (p.orientation === "vertical" ? e.clientX : e.clientY);
  const set = (px: number) => p.onSize(Math.round(Math.min(p.max, Math.max(p.min, px))));

  const onKey = (e: KeyboardEvent) => {
    const [less, more] = p.orientation === "vertical" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    if (e.key !== less && e.key !== more) return;
    e.preventDefault();
    set(p.size() + (e.key === more ? STEP : -STEP) * p.grows);
  };

  return (
    <div
      className={`splitter splitter--${p.orientation}`}
      role="separator"
      tabIndex={0}
      aria-label={p.label}
      aria-orientation={p.orientation}
      title="Drag to resize, double-click to reset"
      onPointerDown={(e) => {
        e.preventDefault(); // keep the caret in the page
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { at: along(e), size: p.size() };
      }}
      onPointerMove={(e) => drag.current && set(drag.current.size + (along(e) - drag.current.at) * p.grows)}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={p.onReset}
      onKeyDown={onKey}
    />
  );
}
