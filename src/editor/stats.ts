// Word, character and page counts for the status bar. Pure functions, so they
// can be tested without an editor or a window.
import { tokens } from "../theme/tokens";

/** Height of one page's text area: the page minus its top and bottom margins. */
export const TEXT_AREA_HEIGHT = tokens.sizes.pageHeight - 2 * tokens.sizes.pageMargin;

/**
 * Words are runs of non-space characters that contain at least one letter or
 * digit, so a lone "—" or "-" doesn't count. This matches how Writer counts.
 */
export function countWords(text: string): number {
  let n = 0;
  for (const token of text.split(/\s+/)) {
    if (/[\p{L}\p{N}]/u.test(token)) n++;
  }
  return n;
}

/**
 * Characters including spaces, like Writer's status bar. Line breaks between
 * paragraphs don't count. Counts code points, so an emoji counts as one.
 */
export function countCharacters(text: string): number {
  return Array.from(text.replace(/\n/g, "")).length;
}

/**
 * How many pages a note fills, with page breaks. `breaks` are how far down
 * (px) each break is, in order: whatever is after one starts a new page.
 */
export function pagesWithBreaks(contentHeight: number, breaks: readonly number[], pageTextHeight = TEXT_AREA_HEIGHT): number {
  let pages = 0;
  let from = 0;
  for (const b of breaks) {
    pages += estimatePages(b - from, pageTextHeight);
    from = b;
  }
  return pages + estimatePages(contentHeight - from, pageTextHeight);
}

/** Which page (1-based) a point falls on, with page breaks. */
export function pageAtWithBreaks(offsetY: number, totalPages: number, breaks: readonly number[], pageTextHeight = TEXT_AREA_HEIGHT): number {
  const above = breaks.filter((b) => b <= offsetY);
  const from = above[above.length - 1] ?? 0;
  const before = above.length === 0 ? 0 : pagesWithBreaks(from, above.slice(0, -1), pageTextHeight);
  return Math.min(before + pageAt(offsetY - from, Infinity, pageTextHeight), totalPages);
}

/** How many pages a continuous document of this height would fill. */
export function estimatePages(contentHeight: number, pageTextHeight = TEXT_AREA_HEIGHT): number {
  return Math.max(1, Math.ceil(contentHeight / pageTextHeight - 0.001));
}

/** Which page (1-based) a point `offsetY` px from the top of the text falls on. */
export function pageAt(offsetY: number, totalPages: number, pageTextHeight = TEXT_AREA_HEIGHT): number {
  const page = Math.floor(Math.max(0, offsetY) / pageTextHeight) + 1;
  return Math.min(page, totalPages);
}

const number = new Intl.NumberFormat("en-US");

export function formatCount(n: number, singular: string, plural: string): string {
  return `${number.format(n)} ${n === 1 ? singular : plural}`;
}
