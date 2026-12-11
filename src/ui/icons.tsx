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
