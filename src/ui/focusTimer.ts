// Focus mode's session timer: opt-in, and it shows time *left*, which works as
// an outside cue for when to stop (DESIGN.md "Focus and ADHD-friendly details").

/** The lengths you can pick, in minutes. */
export const TIMER_MINUTES = [10, 15, 25, 45, 60] as const;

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
