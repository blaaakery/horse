// The telling-off you get for making a stall inside a stall (D-023).
// Built from three random parts, so it's rarely the same twice.

/** The finished telling-off, as one paragraph. */
export type Scolding = string;

export const OPENERS = [
  "Shame on you.",
  "Unbelievable.",
  "The horses saw that.",
  "I'm not angry. I'm just disappointed.",
  "Absolutely not.",
  "Every horse in this barn just gasped.",
  "Wow. Just wow.",
  "Somewhere, a pony is crying.",
] as const;

export const CHARGES = [
  "Cramming a stall inside another stall is animal cruelty, plain and simple.",
  "No horse deserves to live in a box inside a box.",
  "You've built a horse-sized nesting doll and called it housing.",
  "That isn't organizing, that's a tiny prison with extra steps.",
  "Your horses need room to gallop, not a closet inside a closet.",
  "The barn inspectors have been notified, and they are horrified.",
  "A horse in there can't even turn around, let alone think about calculus.",
  "This is a violation of at least four barn codes and one of the Geneva Conventions for horses.",
] as const;

export const CLOSERS = [
  "You should be ashamed of yourself.",
  "Think about what you've done.",
  "Sit with that for a while.",
  "The barn will remember this.",
  "Please reflect on your choices.",
  "Go apologize to the horses.",
  "Your oats privileges have been revoked.",
  "Neigh. Just neigh.",
] as const;

function pick<T>(list: readonly T[], rand: () => number): T {
  // Clamp, so a rand() that returns exactly 1 can't run off the end.
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))]!;
}

/** A new random telling-off. `rand` is there so tests can pick the parts. */
export function scold(rand: () => number = Math.random): Scolding {
  return `${pick(OPENERS, rand)} ${pick(CHARGES, rand)} ${pick(CLOSERS, rand)}`;
}
