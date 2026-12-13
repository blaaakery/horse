// horse is all lowercase (D-024). Native dialogs can't be styled with CSS, so
// their text is lowercased here, except names in “curly quotes”, which are
// the user's own (a horse or stall name) and keep their real case.

/** "Delete “Orbits”? This can’t be undone." → "delete “Orbits”? this can’t be undone." */
export function lowercaseOutsideQuotes(text: string): string {
  return text.replace(/“[^”]*”|[^“]+/g, (part) => (part.startsWith("“") ? part : part.toLowerCase()));
}
