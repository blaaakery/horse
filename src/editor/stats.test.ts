import { describe, expect, it } from "vitest";
import {
  TEXT_AREA_HEIGHT,
  countCharacters,
  countWords,
  estimatePages,
  formatCount,
  pageAt,
} from "./stats";

describe("countWords", () => {
  it("counts nothing in an empty document", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   \n  ")).toBe(0);
  });

  it("counts words across spaces and paragraphs", () => {
    expect(countWords("Kepler's third law")).toBe(3);
    expect(countWords("First line\nSecond line")).toBe(4);
  });

  it("ignores lone punctuation", () => {
    expect(countWords("orbit — period")).toBe(2);
    expect(countWords("a - b")).toBe(2);
  });

  it("counts numbers and non-English words", () => {
    expect(countWords("T² = 4π²")).toBe(2); // a lone "=" is not a word
    expect(countWords("2026 orbits")).toBe(2);
    expect(countWords("été naïve")).toBe(2);
  });
});

describe("countCharacters", () => {
  it("counts spaces but not paragraph breaks", () => {
    expect(countCharacters("ab cd")).toBe(5);
    expect(countCharacters("ab\ncd")).toBe(4);
  });

  it("counts an emoji as one character", () => {
    expect(countCharacters("🪐")).toBe(1);
  });
});

describe("pages", () => {
  it("uses Letter minus 1-inch margins", () => {
    expect(TEXT_AREA_HEIGHT).toBe(864);
  });

  it("is never less than one page", () => {
    expect(estimatePages(0)).toBe(1);
    expect(estimatePages(864)).toBe(1);
  });

  it("starts a new page past the text area", () => {
    expect(estimatePages(865)).toBe(2);
    expect(estimatePages(864 * 3)).toBe(3);
  });

  it("finds the page the caret is on, clamped to the total", () => {
    expect(pageAt(0, 3)).toBe(1);
    expect(pageAt(900, 3)).toBe(2);
    expect(pageAt(99999, 3)).toBe(3);
    expect(pageAt(-5, 3)).toBe(1);
  });
});

describe("formatCount", () => {
  it("uses thousands separators and singular forms", () => {
    expect(formatCount(1, "word", "words")).toBe("1 word");
    expect(formatCount(2431, "character", "characters")).toBe("2,431 characters");
  });
});
