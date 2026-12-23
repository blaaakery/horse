// 16 px stroke icons (Colibre-style), paths taken from design/mockups/Main.dc.html.

export const ICON_PATHS = {
  alignLeft: "M2 3h12M2 6h8M2 9h12M2 12h8",
  alignCenter: "M2 3h12M4 6h8M2 9h12M4 12h8",
  alignRight: "M2 3h12M6 6h8M2 9h12M6 12h8",
  alignJustify: "M2 3h12M2 6h12M2 9h12M2 12h12",
  bulletList: "M6 4h8M6 8h8M6 12h8M2.5 4h.5M2.5 8h.5M2.5 12h.5",
  orderedList: "M6 4h8M6 8h8M6 12h8M2.5 3v2.5M2 12.5h2l-2-2.5h2",
  indent: "M2 3h12M7 6.5h7M7 9.5h7M2 13h12M2 6l2.5 2L2 10",
  outdent: "M2 3h12M7 6.5h7M7 9.5h7M2 13h12M4.5 6L2 8l2.5 2",
  // Start Center (from design/mockups/Library.dc.html)
  folder: "M1.5 4h5l1.5 1.5h6.5v8h-13z",
  recent: "M8 2a6 6 0 1 0 .01 0 M8 4.5V8l2.5 1.5",
  document: "M4 1.5h5l3 3v10H4z M9 1.5v3h3 M6 8.5h4 M6 11h4",
  stall: "M3.5 1.5h9v13h-9z M6 1.5v13",
  search: "M7 2.5a4.5 4.5 0 1 0 .01 0 M10.3 10.3L14 14",
  // The scratch pane: a prompt.
  scratch: "M2 2.5h12v11H2z M4.5 5.5L7 8l-2.5 2.5 M8.5 10.5h3",
  // The structure pane: a tree.
  structure: "M2 2.5h4v3H2z M9.5 6.5h4v3h-4z M9.5 11h4v3h-4z M4 5.5v7h5.5 M4 8h5.5",
  // Sidebar decks (from design/mockups/Main.dc.html)
  properties: "M3 4h10M3 8h10M3 12h10M6 2.5v3M10 6.5v3M5 10.5v3",
  styles: "M3 13l2-7 3 3-5 4z M8 9l5-6",
  navigator: "M8 1.5a6.5 6.5 0 1 0 .01 0 M10.5 5.5L9 9l-3.5 1.5L7 7z",
  math: "M12 3H4l5 5-5 5h8",
  // A tag with a letter on it: what a symbol means.
  symbols: "M2 3h7l5 5-5 5H2z M4.5 6.5h3 M6 6.5v3.5",
  back: "M10 3L5 8l5 5",
  forward: "M6 3l5 5-5 5",
  up: "M4 10l4-4 4 4",
  down: "M4 6l4 4 4-4",
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
