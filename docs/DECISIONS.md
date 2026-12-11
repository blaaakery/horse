# Decisions

## Made

**D-001: Tauri + React + TipTap + MathLive, not native SwiftUI.**
SwiftUI would feel the most native, but macOS has no rich-text editor with embedded editable math, and building one on TextKit 2 is a project in itself. MathLive already solves Desmos-style input. Tauri still gives a native menu bar and window, and keeps the app small. *Locked 2026-12-10 when Milestone 0 was finished.*

**D-002: Math is stored as LaTeX strings.** Users never type LaTeX, but storing it keeps export and copy-as-LaTeX free and means the files aren't locked to noted.

**D-003: `.mnote` is JSON inside a zip, with a version number.** It's readable, debuggable and extensible, the same idea as .odt and .docx.

**D-004: Notebooks are folders on disk, with no database.** Files stay the user's own and work with Finder, Time Machine and iCloud Drive.

**D-005: The visual style copies LibreOffice Writer, dark by default.** It's dense and detailed on purpose. See DESIGN.md.

**D-006: Esc keeps typed letters.** Autocomplete must never make it impossible to type a plain multi-letter variable.

## Open
- **App name:** "noted" is the working name. Check for conflicts before any public release.
- **Page model:** true pagination like Writer (page breaks, headers, footers), or one continuous page that looks paged? True pagination is much harder in ProseMirror. A suggestion: continuous at first, with "Page X of Y" estimated from height.
- **Graph library:** custom SVG vs Function Plot vs a Desmos API embed (license?). Decide at Milestone 6.
- **Sync:** iCloud Drive folder vs nothing. Probably nothing for v1.
- **Custom commands:** an in-app editor, or just editing a JSON file in the settings folder?
