# Roadmap

Build in this order. Each milestone ends with something that runs and can be shown. Don't start the next milestone until the current one's "done when" list is true.

## Milestone 0: Skeleton (1–2 sessions) ✅ Done 2026-12-10
- Scaffold Tauri 2 + React + TypeScript + Vite
- One window, titled "noted", with a page-on-gray layout (no toolbars yet)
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

## Milestone 3: Files
- `.mnote` save/open (see ARCHITECTURE.md), autosave, recent files
- Start Center: notebooks, recent documents grid with thumbnails
- Export to PDF

**Done when:** notes survive quitting the app and can be opened from the Start Center.

## Milestone 4: Sidebar and Navigator
- Right sidebar with deck tabs (Properties, Styles, Navigator, Math)
- Properties deck: Character, Paragraph, Math, Page panels
- Navigator: headings and equations tree, previous/next equation, search inside equations

## Milestone 5: Focus and polish
- Full Screen mode with a floating toolbar: Math Mode, session timer, session word count, Exit
- Optional dimming of earlier paragraphs
- Copy equation as LaTeX; export `.tex`

## Milestone 6: Graphs
- Graph block that plots an equation from the note (function and polar first)
- Graph deck: expressions, sliders for free variables, axes and grid options
- Two-way link: editing the note's equation updates the graph

## Later
Diagrams, custom commands, equation numbering and cross-references, templates, `.docx` export, sync.
