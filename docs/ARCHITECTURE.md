# Architecture

## Stack and why

| Layer | Choice | Why |
|---|---|---|
| App shell | **Tauri 2** (Rust) | Native window and menu bar on macOS and Windows, small app size (~10 MB vs ~150 MB for Electron), native file dialogs. The Rust side stays thin. |
| UI | **React + TypeScript + Vite** | Huge ecosystem, fast reloads, and both TipTap and MathLive work well with it. |
| Document editor | **TipTap** (on ProseMirror) | A structured document model with custom nodes. Inline and display math become nodes, not strings. It handles undo, selection and copy/paste correctly. |
| Math input | **MathLive** | An open-source web component that already does Desmos-style editing: structures with slots, Tab between them, inline shortcuts, and LaTeX in and out. It saves months of work. |
| Graphs and scratch | Our own parser, evaluator and SVG | One reader for formulas everywhere, no dependency (D-028, D-038). |
| Word export | Written by hand, zipped with **fflate** | Formulas become real Word equations (D-055). |
| Tests | **Vitest** + **Playwright** | Unit tests for math logic; end-to-end tests for typing behavior. |

Native SwiftUI was considered. It is better for "feeling" native, but it has no good rich-text-plus-math editor. Building one with TextKit would take most of the project. See DECISIONS.md D-001.

## Source layout
```
src/
  app/        The app shell: windows, menus (menuSpec), actions, layout and preferences
  ui/         What you see: panes, decks, toolbars, status bar, dialogs
    barn/     The barn: miniatures, search, arrow keys
  editor/     TipTap setup, equation numbers and references, page breaks
    nodes/    Inline and display math, graph, diagram, equation reference
  math/       Autocomplete, slots, symbols, units, the formula tree (structure.ts)
              commands.ts reads spec/commands.json; userCommands.ts adds your own
  graph/      tokens → parse → evaluate: the shared evaluator (D-038)
              expression (what a line means), sample, special, fit, plot, scene + svg
  scratch/    The scratch sheet: lines, units, plots (pure except page.ts)
  diagram/    Shapes, glue, forces and drawing (pure)
  templates/  Built-in templates and the store for yours
  io/         .horse files, sessions and autosave, exports
  theme/      Tokens → CSS variables
src-tauri/    Rust: safe save and Trash (files.rs), clipboard pictures, files opened from Finder
spec/         commands.json (autocomplete), constants.json (the constants shelf)
```

Ask `liveTriggers()` for the command list each time; `TRIGGERS` is only the built-in ones. In the dev server, `?demo` gives a made-up barn in memory (`src/io/demoFiles.ts`) for tests; release builds don't have it.

## Document model
TipTap/ProseMirror JSON is the source of truth.
- `inlineMath` node: inline, atomic. Attribute `latex: string`.
- `displayMath` node: block. Attributes `latex: string` and `numbered: boolean`.
- `mathId` on both kinds of formula: a stable name for references. A pasted copy gets a new one (D-043).
- `equationRef` node: inline, atomic. `target` is a display formula's `mathId`. The number itself is counted, never stored (D-041).
- `graphBlock` node: block. `expressions: {id, latex, color}[]`, `variables: {name, value, min, max}[]`, `linkedMathIds: string[]`, and `view`: type, bounds, and the optional `equal`, `pi`, `xlabel`, `ylabel`, `manual`.
- `diagramBlock` node: block. `items` (rect, ellipse, text, dot, polygon, line, arrow, curve, in drawing order), `height` in inches, `width` in px. Read it through `readDiagram`, which repairs bad values.
- `pageBreak` node: block.

Math is stored as **LaTeX strings** even though users never type LaTeX. LaTeX is the standard, MathLive reads and writes it, and export is free.

## .horse file format
A `.horse` file is a zip (like `.odt` and `.docx`):

```
note.horse
  manifest.json   { "format": "horse", "version": 1, "app": "horse 0.1.0" }
  content.json    TipTap document JSON
  meta.json       { "title", "stall", "created", "modified", "tags": [] }
  assets/         Images
```

The format starts as JSON in a zip, so it stays readable and easy to debug. Always write `version`, and keep a migration function for each version bump.

Stalls are plain folders on disk. The default location is `~/Documents/horse/<Stall>/`. No database.

.horse is registered with macOS and Windows as a document type (`app.horse.note`). A save writes a new file and then swaps it in, so a crash can't leave half a note (D-061).

## Exports
`latexExport.ts`, `markdownExport.ts` and `docxExport.ts` in `src/io`. For Word, `tex.ts` reads LaTeX into a tree and `omml.ts` turns that into Word equations. **A new node type needs a case in all three exporters**; a new command in `spec/commands.json` is checked by their tests.

## Modes
One state value, `mode: 'text' | 'math'`, lives in the editor. It is shown in three places that must always agree: the toolbar button's pressed state, field shading on the active math node, and the status bar.
