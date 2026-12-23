// The focus timer: opt-in, and it shows time *left*, which works as an outside
// cue for when to stop (DESIGN.md "Focus and ADHD-friendly details"). There is
// one timer for the whole app, shown in the status bar and in focus mode.
import { useSyncExternalStore } from "react";

/** The lengths you can pick, in minutes. */
export const TIMER_MINUTES = [10, 15, 25, 45, 60] as const;

interface TimerState {
  /** When it runs out (ms since 1970), or null when it's off. */
  endsAt: number | null;
  /** Is the menu of lengths open? */
  choosing: boolean;
}

class FocusTimer {
  private state: TimerState = { endsAt: null, choosing: false };
  private readonly listeners = new Set<() => void>();
  startedAt = 0;

  getSnapshot = (): TimerState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  start(minutes: number, now = Date.now()): void {
    this.startedAt = now;
    this.set({ endsAt: now + minutes * 60_000, choosing: false });
  }
  stop(): void {
    this.set({ endsAt: null, choosing: false });
  }
  /** Tools ▸ Focus Timer…: open (or close) the menu of lengths. */
  choose(open: boolean): void {
    this.set({ ...this.state, choosing: open });
  }

  private set(next: TimerState): void {
    this.state = next;
    this.listeners.forEach((l) => l());
  }
}

export const focusTimer = new FocusTimer();

export function useFocusTimer(): TimerState {
  return useSyncExternalStore(focusTimer.subscribe, focusTimer.getSnapshot);
}

/** 1_080_000 ms -> "18:00"; anything at or below zero -> "0:00". Rounds up, so it never shows 0:00 early. */
export function formatLeft(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Words written since the session started (never negative: deleting old text doesn't count against you). */
export function sessionWords(now: number, atStart: number): number {
  return Math.max(0, now - atStart);
}
