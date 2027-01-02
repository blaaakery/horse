# Roadmap

Build in this order. Each milestone ends with something that runs and can be shown. Don't start the next milestone until the current one's "done when" list is true.

## Milestone 0: Skeleton (1–2 sessions) ✅ Done 2026-12-10
- Scaffold Tauri 2 + React + TypeScript + Vite
- One window, titled "horse", with a page-on-gray layout (no toolbars yet)
- Theme tokens from `design/tokens.json` turned into CSS variables, with a dark/light toggle
- Vitest and lint set up

**Done when:** `npm run tauri dev` opens a dark window with a white (or dark) page and the theme can be switched.

## Milestone 1: Text editor (2–4 sessions) ✅ Done 2026-12-10
- TipTap editor on the page: paragraphs, headings, bold/italic/underline/strike, lists, alignment
- Formatting toolbar wired to the editor (style, font and size boxes, B I U S, align, lists)
- Status bar: page count (estimated), word and character count
- Native macOS menu bar (File, Edit, View, Insert, Format, Math, Table, Tools, Window, Help); stub items are fine

**Done when:** you can write and format a page of notes.

## Milestone 2: Math (the core; take your time) ✅ Done 2026-12-11
- Inline math node and display math node in TipTap, rendered by MathLive
- `$` and ⌘M enter Math Mode; Esc and the arrow keys leave it
- Autocomplete from `spec/commands.json`, following MATH_INPUT.md exactly
- Math Mode toolbar button (pressed state), field shading, and a status-bar indicator
- Tests for every behavior in MATH_INPUT.md

**Done when:** you can type the Kepler and orbital-energy notes from the mockups without touching the mouse or typing any LaTeX.

## Milestone 3: Files ✅ Done 2026-12-12
- `.horse` save/open (see ARCHITECTURE.md), autosave, recent files
- Start Center: stalls, recent documents grid with thumbnails
- Export to PDF

**Done when:** notes survive quitting the app and can be opened from the Start Center.

Steps (each one runs on its own; see D-018 and D-019 in DECISIONS.md):
1. **File format** (`src/io/horseNote.ts`): write and read the `.horse` zip, with `version` and migrations. Unit tests, including math round trips.
2. **Open and Save**: Tauri dialog and fs plugins; File ▸ New, Open, Save, Save As; the window title shows the name and an unsaved dot; a prompt before losing changes.
3. **Autosave**: a pause of 2 seconds after typing saves the note. A note with no file yet is saved loose in `~/Documents/horse/` (in no stall) as "Untitled"; the first ⌘S shows the Save dialog and then removes the draft.
4. **Stalls and recent files**: stalls are folders under `~/Documents/horse/`; the recent list lives in the app's data folder. (Done: File ▸ Recent Documents, `recent.json` in `~/Library/Application Support/app.horse.desktop/`, up to 20 entries; the Open and Save dialogs start in your stalls; stall list/create code and name rules exist and get their screen in step 5.)
5. **The barn** (the Start Center; Library mockup): all visual, no menus. (Done: it opens with the app and from File ▸ Start Center, ⌘⇧O. The main area has two levels: a grid of stall tiles (doors with an orange lintel and a horse count) followed by the loose horses (page cards, in no stall yet), then, after a click on a stall, a grid of page-shaped horse cards for that stall. A breadcrumb ("All stalls › Astronomy") and Back/Forward buttons show and walk the path. The left side has Open File, New horse, New stall and the 8 most recent horses. Search filters whichever level you are on. Click selects a horse, double-click or Return opens it, Esc goes back to the note. Right-click: a horse gets Open, Rename, Move to <stall> and Delete, a stall gets Open, Rename and Delete (a stall only deletes when empty; the horse open in the editor can't be renamed or deleted); the background gets New horse and New stall. Drag a horse card onto a stall tile to move it in, or onto "All stalls" in the trail to take it out. New horse made while you are inside a stall is created in that stall. Stalls can go inside stalls (with a telling-off, D-023). The editor has a Barn button at the top left. Formulas on the cards are typeset. Still to do: real page thumbnails, Templates and Remote Files from the mockup.)
6. **Export as PDF**: one click, written straight to a file. (Done: File ▸ Export as PDF… asks for a name, then writes a US Letter PDF with 1-inch margins, paginated, in light "paper" colors even in the dark theme; the toolbar, status bar and Start Center are left out. Not done yet: page numbers, headers, a page-size choice, and a plain-browser version that goes through the browser's print.)

All file access goes through `src/io/files.ts`, with a stand-in for the plain browser, so Playwright can still test saving and opening.

## Milestone 4: Sidebar and Navigator (done)
- Right sidebar with deck tabs (Properties, Styles, Navigator, Math). (Done: a 250 px deck and a 30 px tab strip, open the first time, then remembered; View ▸ Sidebar (⌥⌘S) hides it and View ▸ Navigator (F5) opens the Navigator deck. Gallery from DESIGN.md is left out until it has a use.)
- Properties deck: Character, Paragraph, Math, Page panels. (Done: panels fold with ▼/▶. Character: font, size, B I U, following the caret. Paragraph: space above and below in inches with ▲▼, line spacing. Math: a Text | Math switch, autocomplete / italic variables / upright function names switches (src/math/mathSettings.ts), and the 8 most recently used commands (click to insert). Page: Letter or A4 and margins, shared with Format ▸ Page Style….)
- Styles deck. (Done: the paragraph styles, each previewed in its own look; the current one is highlighted; click to apply.)
- Navigator: headings and equations tree, previous/next equation, search inside equations. (Done: Headings (indented by level) and Equations (typeset) with counts; click to jump; the heading you are under is highlighted; categories fold; previous/next equation buttons; the find box narrows by what is written or by a command word ("integral" finds ∫). Graphs/diagrams/tables/images and promote/demote come later.)
- Math deck (added): a searchable dictionary of every code you can type, click to insert.

(Menus, done early at the owner's request, D-025: every menu item works except Graph and Diagram, which are their own milestones. That includes Find & Replace, Print, tables, links, comments, images, Page Style and the Math Dictionary.)

## Milestone 5: Focus and polish (done)
- Full Screen mode with a floating toolbar: Math Mode, session timer, session word count, Exit. (Done: View ▸ Full Screen (⌃⌘F) hides everything but the page and turns on the window's full screen; the floating toolbar has × (or Esc in Text Mode), Σ Math Mode, an opt-in timer of 10/15/25/45/60 minutes that shows time left and says "time's up" at zero, and words written this session.)
- Optional dimming of earlier paragraphs. (Done: on by default in focus mode, switch on the toolbar, remembered.)
- Copy equation as LaTeX; export `.tex`. (Done: Math ▸ Copy as LaTeX (⇧⌘C); File ▸ Export as LaTeX… writes a .tex document that compiles with pdflatex: sections, bold/italic/underline/strike, lists, quotes, links, tables, inline `$…$` and display `\[…\]` math. Images and comments aren't exported.)

## Milestone 6: Graphs (done)
- Graph block that plots an equation from the note (function and polar first). (Done: Insert ▸ Graph plots the selected formula, or the nearest one above the caret, on its own line below it. y = f(x), f(x) = …, bare expressions, and polar r = f(θ); polar graphs fit themselves around the focus with equal scales. Curves break at gaps and asymptotes. A formula horse can't graph says why under the graph.)
- Graph deck: expressions, sliders for free variables, axes and grid options. (Done as the Properties deck's Graph panels, shown when a graph is selected: Expressions (editable, add, remove), Variables (slider, value, range per free letter), Axes and Grid (x and y ranges, grid), Position and Size.)
- Two-way link: editing the note's equation updates the graph. (Done: the graph follows its formula as you type; editing the expression in the Graph panel edits the formula in the note.)

## Milestone 7: Panes redesign (D-029) ✅ Done 2026-12-22
The window from `Bench.dc.html` in the redesign canvas: the page on the left, the structure pane over the scratch pane on the right, monospace pane headers and status bar.
- Step 1: the pane layout and fonts. (Done 2026-12-17: STIX Two page, IBM Plex Mono headers and status bar, page pane header with page, ¶ style, font and mode; structure and scratch panes show what they will hold.)
- Step 2: the structure pane. With the caret in a formula it shows the formula as a tree (equation › integral › lower…), marks the slot you're in, and lists letters not defined yet. Read only. (Done 2026-12-22: with a Symbols deck, a shelf of constants, and ⌘↑ to select the structure around the caret. D-035 to D-037.)
- Step 3: the scratch pane. Lines typed with the same math input as the page; Return works one out with the graph evaluator; `G = 6.674e-11` sets a value for later lines; `plot …` draws a small graph with a link to put it on the page. Not saved with the note. (Done 2026-12-22: with live answers, units, functions, sums, integrals and answers you can put on the page. D-038 to D-040.)
- Step 4: the status bar as in the mockup (words · mode · where the caret is, like `(2) › integral › lower` · focus time left · zoom). (Done 2026-12-22, D-033.)
- Step 5: decide what happens to the formatting toolbar and the old sidebar decks (Properties, Styles, Navigator, Math, the Graph panels), then update DESIGN.md's screens table and the mockups. (Done 2026-12-22, D-032: the decks share the right column with structure and scratch, one tab at a time. The mockup files are unchanged.)

**Changed after:** scratch and structure are separate tabs, and scratch is the default (D-073).

**Done when:** the structure pane follows a formula as you type it, and a number can be worked out in scratch without touching the note.

## Milestone 8: The "later" list ✅ Done 2026-12-22
- **Equations** (D-041 to D-045): numbers (⌘⇧N), `@` references that stay right as you edit, Copy as Image, and pasted `$…$` turned into formulas.
- **Graphs** (D-046 to D-050): pan, zoom, trace, sliders that play, several expressions, points, parametric curves, ranges, shading and f(x).
- **Diagrams** (D-051 to D-054): shapes and arrows drawn on the page, math labels, and free-body forces with F. Polygons and snapping a box onto a slanted line came later (D-074, D-075).
- **Exports** (D-055 to D-058): Word with real equations, Markdown, and a fuller LaTeX export.
- **Templates and your own commands** (D-059, D-060).
- **Files and the barn** (D-061 to D-065): saves that can't destroy a note, deleting to the Trash, page miniatures, search, "pick up where you left off", and opening .horse files from Finder.

## Milestone 9: Public release (D-078)
- One version number, a signed disk image, a security policy, a crash screen, license notices and Help links. (Done 2026-12-24.)
- A README for people who want to use horse, `CHANGELOG.md`, `docs/RELEASING.md`, and GitHub workflows for tests and releases. (Done 2026-12-24.)
- Left: choosing a license for horse itself, publishing the release, and signing with an Apple Developer certificate.

**Done when:** someone else can download horse from GitHub, open it and write a note.

## Milestone 10: Windows (D-079)
- The same app on Windows 10 and 11: Ctrl shortcuts, a Windows menu bar, PDF export, the Recycle Bin, the clipboard, safe saving, and .horse files from Explorer. (Written 2027-01-01.)
- An installer, and GitHub checks that install it and try the real app.

**Done when:** the Windows check passes on GitHub and someone has used horse on their own PC.

## Later
Sync (or simply pointing horse at an iCloud Drive folder), logarithmic axes on graphs, grouping shapes and turning them by hand in diagrams, true pagination.
