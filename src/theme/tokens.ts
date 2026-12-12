// Turns design/tokens.json into CSS variables.
//
// Why at runtime and not with a build script: tokens.json stays the single
// source of truth. There is no generated .css file that can drift out of date,
// and Vite hot-reloads the page when tokens.json changes.
import tokensJson from "../../design/tokens.json";

export type ThemeName = "dark" | "light";
export const THEMES: readonly ThemeName[] = ["dark", "light"];

type ColorMap = Record<string, string>;

export interface Tokens {
  default: ThemeName;
  themes: Record<ThemeName, ColorMap>;
  fonts: Record<string, string>;
  sizes: Record<string, number>;
}

export const tokens = tokensJson as Tokens;

/** `fieldBorder` -> `--noted-field-border` */
export function cssVarName(token: string): string {
  const kebab = token.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  return `--noted-${kebab}`;
}

function declarations(entries: [string, string][]): string {
  return entries.map(([k, v]) => `  ${cssVarName(k)}: ${v};`).join("\n");
}

/**
 * Builds the stylesheet text. Colors are scoped per theme with
 * `:root[data-theme="…"]`; fonts and sizes don't change between themes, so
 * they go on plain `:root`. Sizes are unitless in the JSON; everything is px
 * except `lineHeight` (a ratio) and `bodyPt` (points).
 */
export function themeToCss(t: Tokens): string {
  const fonts = Object.entries(t.fonts);
  const sizes = Object.entries(t.sizes).map(([k, v]): [string, string] => {
    if (k === "lineHeight") return [k, String(v)];
    if (k === "bodyPt") return [k, `${v}pt`];
    return [k, `${v}px`];
  });
  const blocks = [`:root {\n${declarations([...fonts, ...sizes])}\n}`];
  for (const name of THEMES) {
    const colors = Object.entries(t.themes[name]);
    blocks.push(
      `:root[data-theme="${name}"] {\n  color-scheme: ${name};\n${declarations(colors)}\n}`,
    );
  }
  // Paper is always the light theme, whichever theme is on screen: Export as
  // PDF and printing must not give you a black page. Same selector weight as
  // the theme blocks, and last, so it wins.
  const paper = Object.entries(t.themes.light);
  blocks.push(`@media print {\n:root[data-theme] {\n  color-scheme: light;\n${declarations(paper)}\n}\n}`);
  return blocks.join("\n\n") + "\n";
}

/** Adds the token stylesheet to <head> once. Call before React renders. */
export function installTokens(doc: Document = document): void {
  const id = "noted-tokens";
  if (doc.getElementById(id)) return;
  const style = doc.createElement("style");
  style.id = id;
  style.textContent = themeToCss(tokens);
  doc.head.prepend(style);
}
