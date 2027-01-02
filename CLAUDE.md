# horse — instructions for Claude Code

horse is a desktop note-taking app for macOS and Windows. Its core feature is math you can type without writing LaTeX: in Math Mode, typing `int` offers ∫, Tab inserts it with empty slots, and Space moves between slots (like Desmos, but under your thumb). The look takes some inspiration from LibreOffice Writer, and it is dark by default with a light theme.

## Read these first
1. `docs/PRODUCT.md`: what the app is and what matters most
2. `docs/ROADMAP.md`: build order. **Work on the current milestone only.**
3. `docs/ARCHITECTURE.md`: stack, document model, file format
4. `docs/MATH_INPUT.md`: the exact behavior of Math Mode and autocomplete
5. `docs/DESIGN.md`: the LibreOffice Writer look, colors, sizes, and screens
6. `docs/DECISIONS.md`: choices already made, and the open ones

`design/mockups/` has the design canvas source for every screen. `spec/commands.json` is the autocomplete command table. `design/tokens.json` has the colors.

## Stack (see docs/ARCHITECTURE.md)
- Tauri 2 shell (Rust) for the native window, menus, and file access
- React + TypeScript + Vite for the UI
- TipTap (ProseMirror) for the rich-text document
- MathLive for the inline and display math fields
- Vitest for unit tests and Playwright for end-to-end tests

The stack is locked (Milestone 0 is done). See DECISIONS.md D-001.

## Conventions
- TypeScript strict mode. No `any` unless commented why.
- Components in `src/ui/`, editor extensions in `src/editor/`, math logic in `src/math/`, file I/O in `src/io/`.
- All colors come from theme tokens (CSS variables generated from `design/tokens.json`). Never hard-code a hex in a component.
- Anything that differs between macOS and Windows goes through `src/platform.ts` (keys, key names) or a `#[cfg]` part in Rust. Write key names the Mac way inside `keyText("⌘S")`.
- Every autocomplete command lives in `spec/commands.json`. Don't hard-code commands in components.
- Write a test with each math-input behavior in `docs/MATH_INPUT.md`; that doc is the spec.
- Commit messages: imperative, short ("Add Tab navigation between slots").

## Commands
- `npm run tauri dev`: run the app
- `npm run app`: build the release app and install it to `/Applications/horse.app`. **Run this after every change that compiles** (after tests pass), so the owner's installed copy is always current.
- `npm test`: unit tests
- `npm run test:e2e`: browser tests for the math behaviors (Playwright; first time only: `npx playwright install chromium`)
- `npm run lint`
