# Design

**Look (D-029, panes):** a window made of flat panes: the page on the left, one column on the right. Square corners (2 px at most), 1 px borders, small 16 px stroke icons, monospace headers and status bar, lowercase interface text (D-024). No gradients, glows, pills or soft colored cards. Dense and practical, in the spirit of LibreOffice Writer. The design is direction "c · panes" on the redesign canvas (https://claude.ai/artifact/VRZnELR9JtrnoTMcofwqiH, `Bench.dc.html`).

**Theme:** dark by default, light available (View ▸ Appearance, plus a setting). Colors are in `design/tokens.json`. Never hard-code a hex value.

Live design canvas: https://claude.ai/artifact/23n3Jo64e5WYYV4HAR6xNV. The source for each screen is in `design/mockups/*.dc.html`. Those files are a design-tool format (HTML with `{{holes}}` and `<sc-for>` loops), not app code. Read them for layout, sizes and copy, and rebuild in React.

## Typography
- UI: system font (`-apple-system`), 13 px; toolbar and sidebar text 12 px; status bar 11 px.
- Document body: **STIX Two Text** (bundled), 12 pt (16 px), line height 1.5. Tinos is still in the font list.
- Pane headers, status bar and scratch pane: **IBM Plex Mono** (bundled), 11 px. Headings: Heading 1 is 24 px bold and Heading 2 is 18 px bold.
- Math: MathLive's default math font, or STIX Two for symbols. Variables italic, functions upright.

## Window anatomy (top to bottom)
1. **macOS menu bar** (system): horse, File, Edit, View, Insert, Format, Math, Table, Tools, Window, Help (on Windows, without horse and Window; D-079)
2. **Title bar**, 28 px: traffic lights, centered document name
3. **Standard toolbar**, 32 px: New, Open, Save | Export PDF, Print | Cut, Copy, Paste, Clone Formatting | Undo, Redo | Find & Replace, Spelling, Formatting Marks | Table, Image, Chart, **Graph**, Formula, **Diagram**, Special Character, Hyperlink, Comment | Full Screen
4. **Formatting toolbar**, 32 px: Paragraph Style box (170 px), Font box (140 px), Size box (60 px) | B I U S, superscript, subscript | Font Color, Highlight | Align ×4 | Lists, Indent ×2 | **Math Lock** toggle (pressed when on)
5. **The page pane**: a 20 px header (page, ¶ style, font, mode), then the page
6. **The right column** (D-032), 380 px and resizable: *scratch* (the default), *structure* or one deck: Properties, Symbols, Styles, Navigator, Math. A tab strip at the far right picks; clicking the open tab hides the column.
7. **Status bar**, 22 px: page, words · mode · where the caret is in the formula, like `(2) › integral › lower` (D-033) · focus time · zoom

Buttons are 26 × 26 px, transparent with a 1 px border on hover; pressed buttons get a darker fill and a border. Combo boxes are 22 px tall with a separate ▼ section.

## Math visuals
- A math field being edited gets **Writer's field shading** (token `shade`), not a colored outline.
- The autocomplete list is a plain square list box: 1 px border, rows about 22 px tall, the selected row in `sel` with white text, a small shadow, and a key-hint footer.
- Empty slots are 1 px dashed boxes. The active slot gets a `sel` dashed border and `shade` fill. The part of a formula you're typing in (a vector, a unit, an exponent, a bound) has a faint dotted `brand` box with a `brand` tint, on screen only (D-077).
- Display equations are centered with an optional number, like (2), at the right margin.

## Panes and blocks
- **Structure**: the formula as a tree with 1 px connector lines; the caret's row is `brand` mixed 80/20 with `text`, so it reads in light too. Under it, the letters not defined yet.
- **Symbols deck**: a row per letter (meaning, value, unit), a box to add one, then the searchable constants.
- **Graph**: 8 handles when selected; fit / + / − at the top left on hover or selection; sliders underneath, with space kept so nothing jumps; a legend from two expressions up.
- **Diagram**: a slim tool strip above it while you draw, and a height grip below. A small Snap button appears beside a box that is near a slanted line; pointing at it outlines where the box would go.
- **Barn**: the pick-up row (orange left edge), stalls as flat boxes with an orange lintel, notes as page miniatures 176 px wide. Search replaces these with rows grouped by stall.

## Screens
These are the original mockups. D-029 and D-032 replaced their window layout; they are still right about what each part holds.

| Mockup | Screen | Notes |
|---|---|---|
| Main.dc.html | Editor | Math Mode on, autocomplete open on `int`, Properties deck |
| Navigator.dc.html | Editor + Navigator | Equations category, the selected equation highlighted on the page |
| Graphs.dc.html | Graph block | Selected chart object with 8 handles, Graph deck (Expressions, Variables, Axes and Grid, Position and Size). Chart colors are LibreOffice defaults. Diagram in Draw default blue. |
| Library.dc.html | barn | Left: Open File, Remote Files, Recent Documents, Templates, Create. Right: thumbnail grid. |
| Focus.dc.html | Full Screen | Page only, plus a small floating "Full Screen" toolbar: exit, Math Lock, timer, session word count. Earlier paragraphs slightly dimmed. |
| Autocomplete.dc.html | Help page | The 4-step autocomplete walkthrough and the starter commands |

## Focus and ADHD-friendly details
These are deliberate choices, not decoration:
- The mode is always visible in three places: the status bar, the page pane's header, and the shading on the formula being edited. The toolbar's Math Lock button shows the math lock (D-030). Not knowing which mode you're in is a constant small friction.
- Full Screen hides everything except the page. The timer is opt-in and shows time *left*, which works as an external time cue.
- A session word count gives visible progress.
- No modal dialogs in the middle of typing. Suggestions never steal keys other than Tab, Enter, the arrow keys and Esc.

## Brand (Horse logo)
- App icon: `design/app-icon.svg` (the horse-of-math-symbols on navy). Regenerate the icon files with `npx tauri icon design/app-icon.svg`, then delete the `android/` and `ios/` folders and `64x64.png` it adds.
- A 30px strip at the very top of the window holds the wordmark (`src/ui/BrandBar.tsx`, art in `src/assets/horse-wordmark.svg`). Its letters use the `ink` token and its θ the `brand` token, so it works in both themes. It is hidden when printing.
- Orange (`brand`) is used sparingly: the text caret, the box around the part of a formula being typed in, the open sidebar deck's tab mark, and the θ. Never for text.
