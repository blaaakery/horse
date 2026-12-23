// The Math panel's "Recently used": the last few commands and symbols that
// went into a formula (typed or picked from the Math deck), newest first,
// remembered between launches.
import { browserStorage, type ThemeStorage } from "../theme/theme";
import type { Trigger } from "./commands";
import { liveTriggers } from "./userCommands";

const KEY = "horse.recentMath";
export const MAX_RECENT_MATH = 8;

let list: string[] | null = null;
const listeners = new Set<() => void>();

/** Puts `trigger` first, without repeats, keeping at most MAX_RECENT_MATH. */
export function addToRecent(old: readonly string[], trigger: string): string[] {
  return [trigger, ...old.filter((t) => t !== trigger)].slice(0, MAX_RECENT_MATH);
}

function load(storage: ThemeStorage | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string").slice(0, MAX_RECENT_MATH) : [];
  } catch {
    return [];
  }
}

export function recentMath(storage: ThemeStorage | undefined = browserStorage()): string[] {
  list ??= load(storage);
  return list;
}

export function noteRecentMath(trigger: string, storage: ThemeStorage | undefined = browserStorage()): void {
  list = addToRecent(recentMath(storage), trigger);
  try {
    storage?.setItem(KEY, JSON.stringify(list));
  } catch {
    // Not saving is fine; it still works for this session.
  }
  listeners.forEach((l) => l());
}

export function onRecentMath(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What a code in the list inserts, or undefined if it was one of your commands and you removed it. */
export function findTrigger(code: string): Trigger | undefined {
  return liveTriggers().find((t) => t.trigger === code);
}
