# Design

**Being replaced (D-029, ROADMAP Milestone 7):** the window is moving to direction "c · panes" from the redesign canvas (https://claude.ai/artifact/VRZnELR9JtrnoTMcofwqiH, `Bench.dc.html`): page | structure / scratch. Where this file and that artboard disagree, the artboard wins. Done so far: panes, fonts, flat page.

**Look (before D-029):** copy LibreOffice Writer (Colibre icon style) on macOS. It should be dense, flat and practical: square corners (2 px at most), 1 px borders, small 16 px stroke icons, and no gradients, glows, pills or soft colored cards. If unsure, open Writer and match it.

**Theme:** dark by default, light available (View ▸ Appearance, plus a setting). Colors are in `design/tokens.json`. Never hard-code a hex value.

Live design canvas: https://claude.ai/artifact/23n3Jo64e5WYYV4HAR6xNV. The source for each screen is in `design/mockups/*.dc.html`. Those files are a design-tool format (HTML with `{{holes}}` and `<sc-for>` loops), not app code. Read them for layout, sizes and copy, and rebuild in React.

## Typography
- UI: system font (`-apple-system`), 13 px; toolbar and sidebar text 12 px; status bar 11 px.
- Document body: **STIX Two Text** (bundled), 12 pt (16 px), line height 1.5. Tinos is still in the font list.
- Pane headers, status bar and scratch pane: **IBM Plex Mono** (bundled), 11 px. Headings: Heading 1 is 24 px bold and Heading 2 is 18 px bold.
- Math: MathLive's default math font, or STIX Two for symbols. Variables italic, functions upright.

## Window anatomy (top to bottom)
1. **macOS menu bar** (system): horse, File, Edit, View, Insert, Format, Math, Table, Tools, Window, Help
2. **Title bar**, 28 px: traffic lights, centered document name
3. **Standard toolbar**, 32 px: New, Open, Save | Export PDF, Print | Cut, Copy, Paste, Clone Formatting | Undo, Redo | Find & Replace, Spelling, Formatting Marks | Table, Image, Chart, **Graph**, Formula, **Diagram**, Special Character, Hyperlink, Comment | Full Screen
4. **Formatting toolbar**, 32 px: Paragraph Style box (170 px), Font box (140 px), Size box (60 px) | B I U S, superscript, subscript | Font Color, Highlight | Align ×4 | Lists, Indent ×2 | **Math Mode** toggle (pressed when on)
5. **Ruler**, 20 px, over the page only
6. **Document area**: gray app background, US Letter page (816 × 1056 px at 100%), 1-inch margins, Writer's corner marks at the text-area corners
7. **Sidebar**, 250 px, with a **tab strip** (30 px) at the far right: Properties, Styles, Gallery, Navigator, Math. Panels collapse with ▼/▶ headers.
8. **Status bar**, 22 px: Page X of Y | words, characters | Page Style | Language | Mode | zoom slider and %

Buttons are 26 × 26 px, transparent with a 1 px border on hover; pressed buttons get a darker fill and a border. Combo boxes are 22 px tall with a separate ▼ section.

## Math visuals
- A math field being edited gets **Writer's field shading** (token `shade`), not a colored outline.
- The autocomplete list is a plain square list box: 1 px border, rows about 22 px tall, the selected row in `sel` with white text, a small shadow, and a key-hint footer.
- Empty slots are 1 px dashed boxes. The active slot gets a `sel` dashed border and `shade` fill.
- Display equations are centered with an optional number, like (2), at the right margin.

## Screens
| Mockup | Screen | Notes |
|---|---|---|
| Main.dc.html | Editor | Math Mode on, autocomplete open on `int`, Properties deck |
| Navigator.dc.html | Editor + Navigator | Equations category, the selected equation highlighted on the page |
| Graphs.dc.html | Graph block | Selected chart object with 8 handles, Graph deck (Expressions, Variables, Axes and Grid, Position and Size). Chart colors are LibreOffice defaults. Diagram in Draw default blue. |
| Library.dc.html | barn | Left: Open File, Remote Files, Recent Documents, Templates, Create. Right: thumbnail grid. |
| Focus.dc.html | Full Screen | Page only, plus a small floating "Full Screen" toolbar: exit, Math Mode, timer, session word count. Earlier paragraphs slightly dimmed. |
| Autocomplete.dc.html | Help page | The 4-step autocomplete walkthrough and the starter commands |

## Focus and ADHD-friendly details
These are deliberate choices, not decoration:
- The mode is always visible in three places: the status bar, the page pane's header, and the shading on the formula being edited. The toolbar's Math Mode button shows the math lock (D-030). Not knowing which mode you're in is a constant small friction.
- Full Screen hides everything except the page. The timer is opt-in and shows time *left*, which works as an external time cue.
- A session word count gives visible progress.
- No modal dialogs in the middle of typing. Suggestions never steal keys other than Tab, Enter, the arrow keys and Esc.

## Brand (Horse logo)
- App icon: `design/app-icon.svg` (the horse-of-math-symbols on navy). Regenerate the icon files with `npx tauri icon design/app-icon.svg`, then delete the `android/` and `ios/` folders and `64x64.png` it adds.
- A 30px strip at the very top of the window holds the wordmark (`src/ui/BrandBar.tsx`, art in `src/assets/horse-wordmark.svg`). Its letters use the `ink` token and its θ the `brand` token, so it works in both themes. It is hidden when printing.
- Orange (`brand`) is used sparingly: the text caret, the open sidebar deck's tab mark, and the θ. Never for text.
