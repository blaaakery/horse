import type { Editor } from "@tiptap/react";
import type { DocumentStats } from "../editor/useDocumentStats";
import { formatCount } from "../editor/stats";
import type { Mode } from "../editor/mathMode";
import { TimerControl } from "./TimerControl";
import { useFormulaPath } from "./useFormulaPath";
import "./StatusBar.css";

interface Props {
  stats: DocumentStats;
  mode: Mode;
  /** The math lock (D-030): math stays on until the button is clicked again. */
  locked: boolean;
  editor: Editor | null;
  /** Has everything you've typed reached the file? */
  saved: boolean;
  zoom: number;
  onZoomReset: () => void;
}

/**
 * Where the caret is in the formula: "(2) › integral › lower". A component of
 * its own, because it's drawn again on every keystroke and the rest needn't be.
 */
function FormulaPath({ editor }: { editor: Editor | null }) {
  const path = useFormulaPath(editor);
  if (path.length === 0) return null;
  return (
    <span className="statusbar__cell statusbar__path" aria-label="Place in the formula">
      <bdi dir="ltr">{path.join(" › ")}</bdi>
    </span>
  );
}

/**
 * The 22 px bar at the bottom of the window (artboard Bench.dc.html): how much
 * you've written, which mode you're in and where the caret is in the formula,
 * then the focus timer, whether it's saved, and the zoom. The page number and
 * paragraph style are in the page pane's header, so they aren't repeated here.
 */
export function StatusBar({ stats, mode, locked, editor, saved, zoom, onZoomReset }: Props) {
  return (
    <footer className="statusbar">
      <span className="statusbar__cell">{formatCount(stats.words, "word", "words")}</span>
      <span className={`statusbar__cell statusbar__mode statusbar__mode--${mode}`} aria-live="polite">
        {mode}
      </span>
      {locked && <span className="statusbar__cell statusbar__quiet">math stays on</span>}
      <FormulaPath editor={editor} />
      <span className="statusbar__spacer" />
      <TimerControl up className="statusbar__timer" />
      <span className="statusbar__cell statusbar__quiet">{saved ? "Saved" : "Not saved yet"}</span>
      <button type="button" className="statusbar__cell statusbar__zoom" aria-label="Zoom" title="Back to 100%" onClick={onZoomReset}>
        {zoom}%
      </button>
    </footer>
  );
}
