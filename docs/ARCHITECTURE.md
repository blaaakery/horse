# Architecture

## Stack and why

| Layer | Choice | Why |
|---|---|---|
| App shell | **Tauri 2** (Rust) | Native macOS window and menu bar, small app size (~10 MB vs ~150 MB for Electron), native file dialogs. The Rust side stays thin. |
| UI | **React + TypeScript + Vite** | Huge ecosystem, fast reloads, and both TipTap and MathLive work well with it. |
| Document editor | **TipTap** (on ProseMirror) | A structured document model with custom nodes. Inline and display math become nodes, not strings. It handles undo, selection and copy/paste correctly. |
| Math input | **MathLive** | An open-source web component that already does Desmos-style editing: structures with slots, Tab between them, inline shortcuts, and LaTeX in and out. It saves months of work. |
| Graphs (M6) | Custom SVG or **Function Plot** | Start simple. Polar and function plots driven by the math AST. |
| Tests | **Vitest** + **Playwright** | Unit tests for math logic; end-to-end tests for typing behavior. |

Native SwiftUI was considered. It is better for "feeling" native, but it has no good rich-text-plus-math editor. Building one with TextKit would take most of the project. See DECISIONS.md D-001.

## Source layout (planned)

```
src/
  main.tsx
  app/            App shell, routing between Start Center, Editor, Full Screen
  ui/             Toolbars, sidebar decks, status bar, Start Center (presentational)
  editor/         TipTap setup and extensions
    nodes/        InlineMath, DisplayMath, GraphBlock, DiagramBlock
    modes.ts      Text Mode / Math Mode state
  math/
    commands.ts   Loads spec/commands.json, matches typed words
    autocomplete.ts  Suggestion ranking, Esc/Tab behavior
    latex.ts      Conversion to and from LaTeX (mostly via MathLive)
  io/
    mnote.ts      .mnote read/write, schema version
    export/       pdf, tex, docx
  theme/          Tokens → CSS variables, theme switching
src-tauri/        Rust: file dialogs, recent files, window state (menus are built from TS; see D-007)
```

## Document model
TipTap/ProseMirror JSON is the source of truth.
- `inlineMath` node: inline, atomic. Attribute `latex: string`.
- `displayMath` node: block. Attributes `latex: string` and `numbered: boolean`.
- `graphBlock` node: block. Attributes `expressions: {id, latex, color}[]`, `variables: {name, value, min, max}[]`, `view: {type: 'cartesian'|'polar', xmin, xmax, ymin, ymax}`, and `linkedMathIds: string[]`.

Math is stored as **LaTeX strings** even though users never type LaTeX. LaTeX is the standard, MathLive reads and writes it, and export is free.

## .mnote file format
A `.mnote` file is a zip (like `.odt` and `.docx`):

```
note.mnote
  manifest.json   { "format": "mnote", "version": 1, "app": "noted 0.1.0" }
  content.json    TipTap document JSON
  meta.json       { "title", "notebook", "created", "modified", "tags": [] }
  thumbnail.png   First page, for the Start Center
  assets/         Images
```

The format starts as JSON in a zip, so it stays readable and easy to debug. Always write `version`, and keep a migration function for each version bump.

Notebooks are plain folders on disk. The default location is `~/Documents/noted/<Notebook>/`. No database.

## Modes
One state value, `mode: 'text' | 'math'`, lives in the editor. It is shown in three places that must always agree: the toolbar button's pressed state, field shading on the active math node, and the status bar.
