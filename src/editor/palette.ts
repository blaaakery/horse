// Colors a user can put *in a document* (font color, highlighting).
//
// These are not theme tokens: they're part of the note's content and must look
// the same in dark and light themes, and in an exported PDF. Values and names
// are LibreOffice's "standard" palette, so they match Writer.

export interface NamedColor {
  name: string;
  value: string;
}

export const FONT_COLORS: readonly NamedColor[] = [
  { name: "Dark Red 2", value: "#C9211E" },
  { name: "Red", value: "#FF0000" },
  { name: "Brick", value: "#FF4000" },
  { name: "Orange", value: "#FF8000" },
  { name: "Gold", value: "#FFBF00" },
  { name: "Yellow", value: "#FFFF00" },
  { name: "Lime", value: "#81D41A" },
  { name: "Green", value: "#00A933" },
  { name: "Teal", value: "#158466" },
  { name: "Blue", value: "#2A6099" },
  { name: "Indigo", value: "#55308D" },
  { name: "Purple", value: "#800080" },
  { name: "Magenta", value: "#BF0041" },
  { name: "Gray", value: "#808080" },
  { name: "Black", value: "#000000" },
  { name: "White", value: "#FFFFFF" },
];

export const HIGHLIGHT_COLORS: readonly NamedColor[] = [
  { name: "Yellow", value: "#FFFF00" },
  { name: "Gold", value: "#FFBF00" },
  { name: "Light Gold 2", value: "#FFE994" },
  { name: "Lime", value: "#81D41A" },
  { name: "Light Lime 2", value: "#E8F2A1" },
  { name: "Light Green 2", value: "#AFD095" },
  { name: "Light Teal 2", value: "#A9D5C1" },
  { name: "Light Blue 2", value: "#B4C7DC" },
  { name: "Light Indigo 2", value: "#B7B3CA" },
  { name: "Light Magenta 2", value: "#EC9BA4" },
  { name: "Light Orange 2", value: "#FFD7D7" },
  { name: "Light Gray 3", value: "#DDDDDD" },
];

/** What the split buttons apply before the user picks anything (Writer's defaults). */
export const DEFAULT_FONT_COLOR = FONT_COLORS[0];
export const DEFAULT_HIGHLIGHT = HIGHLIGHT_COLORS[0];
