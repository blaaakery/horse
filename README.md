# noted

A macOS note-taking app where math is as fast to type as text.

Type `int` in Math Mode and get ∫ with slots for the bounds. Type `/` and get a fraction. You never write LaTeX, though notes can still export to it. The look and feel copies LibreOffice Writer, dark by default.

**Status:** planning. Nothing is built yet. See `docs/ROADMAP.md`.

## Layout of this folder

```
CLAUDE.md              Instructions for Claude Code (start here)
docs/
  PRODUCT.md           What noted is, who it's for, feature priorities
  ROADMAP.md           Milestones in build order
  ARCHITECTURE.md      Stack, document model, .mnote file format
  MATH_INPUT.md        Math Mode and autocomplete behavior (the spec)
  DESIGN.md            Visual design: LibreOffice Writer style, screens, sizes
  DECISIONS.md         Decisions made and still open
design/
  tokens.json          Light and dark color tokens
  mockups/             Design canvas source for each screen (.dc.html)
spec/
  commands.json        Autocomplete command table
```

Design canvas (live, clickable): https://claude.ai/artifact/23n3Jo64e5WYYV4HAR6xNV
