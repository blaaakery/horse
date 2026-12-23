// The focus timer's button: pick a length, then it shows the time left. The
// status bar and focus mode's bar both show this one timer, so starting it in
// one and switching to the other never loses it.
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent as Key, type MouseEvent } from "react";
import { TIMER_MINUTES, focusTimer, formatLeft, useFocusTimer } from "./focusTimer";
import "./TimerControl.css";

const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

export function TimerControl({ up = false, className = "" }: { up?: boolean; className?: string }) {
  const { endsAt, choosing } = useFocusTimer();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [endsAt]);

  // The menu takes the keyboard while it's open, and gives it back to where you were.
  const menu = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!choosing || !menu.current) return;
    const before = document.activeElement;
    const box = menu.current;
    box.querySelector("button")?.focus();
    return () => {
      const now = document.activeElement;
      const mine = now === document.body || box.contains(now);
      if (mine && before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, [choosing]);
  const onKey = (e: Key<HTMLElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === "Escape") focusTimer.choose(false);
    else if (step) {
      const items = [...e.currentTarget.querySelectorAll("button")];
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(at + step + items.length) % items.length]?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) focusTimer.choose(false);
  };

  // `now` can be from before the timer started: never show more than its length.
  const left = endsAt === null ? 0 : endsAt - Math.max(now, focusTimer.startedAt);
  const done = endsAt !== null && left <= 0;

  return (
    <span className={`timer ${className}`} onMouseDown={keepEditorFocus}>
      {endsAt === null ? (
        <button type="button" className="timer__btn" aria-expanded={choosing} onClick={() => focusTimer.choose(!choosing)}>
          Timer
        </button>
      ) : (
        <button
          type="button"
          className={done ? "timer__btn timer__btn--done" : "timer__btn"}
          aria-label={done ? "Time's up. Stop the timer" : `${formatLeft(left)} left. Stop the timer`}
          title="Stop the timer"
          onClick={() => focusTimer.stop()}
        >
          {done ? "Time's up" : `${formatLeft(left)} left`}
        </button>
      )}
      {choosing && (
        <span className={up ? "timer__menu timer__menu--up" : "timer__menu"} role="menu" aria-label="Timer length" ref={menu} onKeyDown={onKey} onBlur={onBlur}>
          {TIMER_MINUTES.map((m) => (
            <button key={m} type="button" role="menuitem" onClick={() => focusTimer.start(m)}>
              {m} min
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
