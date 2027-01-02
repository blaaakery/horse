# Product

## One sentence
horse is a Mac and Windows notes app where typing math feels like typing text: Desmos-style autocomplete turns words like `int`, `sum` and `sqrt` into real notation, inside a detailed LibreOffice Writer–style document editor.

## Who it's for
The first user is the developer: a high school senior taking STEM classes and competing in Science Olympiad (Astronomy, Dynamic Planet). The notes are full of formulas, such as Kepler's laws, magnitudes and orbital energy. Existing tools make math slow (Word's equation editor), ugly (plain text), or require LaTeX (Obsidian, Notion).

## Principles
1. **Math is first-class, not an insert.** Switching into math is one keystroke (`$` or ⌘M), and you never leave the keyboard.
2. **No LaTeX required, LaTeX available.** Nobody has to type `\frac{}{}`. Export and copy-as-LaTeX still work.
3. **Detailed, not minimal.** Endless formatting options, like a real word processor. Writer's density is a feature.
4. **Always know which mode you're in.** Text Mode vs Math Mode must be visible: field shading, a pressed toolbar button, and the status bar.
5. **Built for focus.** There's a full screen mode with an optional session timer. No notifications and no clutter.

## Features by priority

### Must have (v1)
- Rich-text documents: headings, paragraph styles, bold/italic/underline, lists, alignment, font, size, color, highlight
- Inline math (in a sentence) and display math (own line, optionally numbered)
- Math Mode with autocomplete (see MATH_INPUT.md): commands, slots, Space (or Tab) to move between slots, Esc to keep letters
- Text Mode ⇄ Math Mode with `$` and ⌘M
- Save and open `.horse` files; autosave
- Stalls (folders) and a barn listing recent notes with page thumbnails
- Dark (default) and light themes
- Export to PDF

### Should have
- Navigator sidebar: jump between headings, equations, graphs and comments; search inside equations
- Graph blocks: plot an equation from the note, linked both ways, with sliders for variables (Desmos-like)
- Full Screen focus mode with a session timer and a word count for the session
- Copy any equation as LaTeX or as an image
- Export to `.docx` and `.tex`

### Could have
- Diagram blocks (boxes and arrows, LibreOffice Draw–style)
- User-defined autocomplete commands
- Equation numbering and cross-references ("see (2)")
- Templates, such as a Science Olympiad formula sheet
- iCloud sync

### Not now
- Collaboration or sharing
- Handwriting or pen input
- Mobile apps

## Possible future
horse might become part of a larger all-in-one productivity app: blocking, pomodoro, and Schoology or PowerSchool integration. Keep the editor self-contained so it could be embedded later, but don't build for that now.
