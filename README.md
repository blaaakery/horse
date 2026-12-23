# horse

A macOS note-taking app where math is as fast to type as text.

Type `int` in Math Mode and get ∫ with slots for the bounds. Type `/` and get a fraction. You never write LaTeX, though notes can still export to it. The page sits next to a scratch pane that works things out, and another pane can show the structure of the formula you're in.

**Status:** Milestones 0 to 8 are done. What's in it: math without LaTeX, graphs, diagrams, equation numbers and references, a calculator with units, templates, your own commands, and export to PDF, Word, LaTeX and Markdown. See `docs/ROADMAP.md` for what's left.

## Run it

```
npm install
npm run tauri dev   # open the app
npm test            # unit tests
npm run lint        # ESLint + type check
npm run test:e2e    # browser tests (once: npx playwright install chromium)
npm run app         # build and install /Applications/horse.app
```

Needs Node.js and Rust (`brew install node rustup && rustup default stable`).

## Layout of this folder

```
CLAUDE.md              Instructions for Claude Code (start here)
docs/
  PRODUCT.md           What horse is, who it's for, feature priorities
  ROADMAP.md           Milestones in build order
  ARCHITECTURE.md      Stack, document model, .horse file format
  MATH_INPUT.md        Math Mode and autocomplete behavior (the spec)
  DESIGN.md            Visual design: panes, screens, sizes
  DECISIONS.md         Decisions made and still open
design/
  tokens.json          Light and dark color tokens
  mockups/             Design canvas source for each screen (.dc.html)
spec/
  commands.json        Autocomplete command table
  constants.json       Constants for the Symbols deck
```

Design canvas (live, clickable): https://claude.ai/artifact/23n3Jo64e5WYYV4HAR6xNV
