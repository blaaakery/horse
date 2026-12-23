// Escaping for the XML inside a Word file. One stray control character makes
// Word refuse the whole document, so those are removed, not just escaped.

/** Characters XML 1.0 doesn't allow at all, including unpaired surrogates. */
const ILLEGAL = /[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu;

export function xml(text: string): string {
  return text
    .replace(ILLEGAL, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
