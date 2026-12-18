// Focus mode's small floating toolbar (design/mockups/Focus.dc.html): exit,
// Math Mode, the opt-in timer (time left), and words written this session.
// Everything else is hidden so only the page is left.
import { useEffect, useState, type MouseEvent } from "react";
import type { Editor } from "@tiptap/core";
import type { Mode } from "../editor/mathMode";
import { formatCount } from "../editor/stats";
import { useMathLock } from "../editor/useMathMode";
import { TIMER_MINUTES, formatLeft, sessionWords } from "./focusTimer";
import "./FocusBar.css";

// Clicking the bar mustn't take the caret out of the page.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

interface Props {
  editor: Editor;
  mode: Mode;
  /** The note's word count now, and when focus mode started. */
  words: number;
  wordsAtStart: number;
  dim: boolean;
  onDim: (dim: boolean) => void;
  onExit: () => void;
}

export function FocusBar({ editor, mode, words, wordsAtStart, dim, onDim, onExit }: Props) {
  // The Math Mode button is the math lock, as on the main toolbar (D-030).
  const locked = useMathLock(editor);
  // When the timer ends (ms since 1970), or null when it's off.
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [endsAt]);

  // Esc in Text Mode leaves focus mode. In Math Mode, Esc leaves the formula
  // first (the field stops that Esc from reaching here), and dialogs keep theirs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || mode === "math") return;
      if (choosing) return setChoosing(false);
      onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, choosing, onExit]);

  const left = endsAt === null ? null : endsAt - now;
  const done = left !== null && left <= 0;
  const written = sessionWords(words, wordsAtStart);

  return (
    <div className="focusbar" role="toolbar" aria-label="Full Screen" onMouseDown={keepEditorFocus}>
      <span className="focusbar__title">Full Screen</span>
      <button type="button" className="focusbar__btn" aria-label="Exit Full Screen" title="Exit Full Screen (Esc)" onClick={onExit}>
        ×
      </button>
      <span className="focusbar__sep" />
      <button
        type="button"
        className="focusbar__btn"
        aria-pressed={locked}
        title="Keep Math Mode On"
        onClick={() => editor.commands.toggleMathLock()}
      >
        <span className="user-text">Σ</span> Math Mode
      </button>
      <span className="focusbar__sep" />
      {endsAt === null ? (
        <span className="focusbar__timer">
          <button type="button" className="focusbar__btn" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            Timer
          </button>
          {choosing && (
            <span className="focusbar__menu" role="menu" aria-label="Timer length">
              {TIMER_MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setNow(Date.now());
                    setEndsAt(Date.now() + m * 60_000);
                    setChoosing(false);
                  }}
                >
                  {m} min
                </button>
              ))}
            </span>
          )}
        </span>
      ) : (
        <button
          type="button"
          className={done ? "focusbar__btn focusbar__btn--done" : "focusbar__btn"}
          aria-label={done ? "Time's up. Stop the timer" : `${formatLeft(left ?? 0)} left. Stop the timer`}
          title="Stop the timer"
          onClick={() => setEndsAt(null)}
        >
          {done ? "time's up" : formatLeft(left ?? 0)}
        </button>
      )}
      <span className="focusbar__sep" />
      <span className="focusbar__words" aria-live="polite">
        {formatCount(written, "word", "words")} this session
      </span>
      <span className="focusbar__sep" />
      <label className="focusbar__dim" title="Fade the paragraphs before the one you're writing">
        <input type="checkbox" checked={dim} onChange={(e) => onDim(e.target.checked)} />
        dim earlier
      </label>
    </div>
  );
}
