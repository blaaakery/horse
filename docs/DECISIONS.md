# Decisions

## Made

**D-001: Tauri + React + TipTap + MathLive, not native SwiftUI.**
SwiftUI would feel the most native, but macOS has no rich-text editor with embedded editable math, and building one on TextKit 2 is a project in itself. MathLive already solves Desmos-style input. Tauri still gives a native menu bar and window, and keeps the app small. *Locked 2026-12-10 when Milestone 0 was finished.*

**D-002: Math is stored as LaTeX strings.** Users never type LaTeX, but storing it keeps export and copy-as-LaTeX free and means the files aren't locked to horse.

**D-003: `.horse` is JSON inside a zip, with a version number.** It's readable, debuggable and extensible, the same idea as .odt and .docx.

**D-004: Stalls are folders on disk, with no database.** Files stay the user's own and work with Finder, Time Machine and iCloud Drive.

**D-005: The visual style copies LibreOffice Writer, dark by default.** It's dense and detailed on purpose. See DESIGN.md. *Replaced by D-029 (panes) on 2026-12-17; dark by default still holds.*

**D-006: Esc keeps typed letters.** Autocomplete must never make it impossible to type a plain multi-letter variable.

**D-007: The native menu bar is built from TypeScript, not Rust.** Each command's label and shortcut live once in `src/editor/actions.ts`, and that one table drives the menu, the editor's key bindings, and toolbar tooltips. Building the menu in Rust would mean a second copy of every shortcut that could drift. Tauri's JS menu API still makes a real macOS menu bar. The menu's shape is data in `src/app/menuSpec.ts`, and tests check it for duplicate shortcuts.

**D-008: Standard Mac shortcuts win over editor defaults.** ⌘M is reserved for Math Mode, so Window ▸ Minimize has no shortcut. Strikethrough is ⌘⇧X (⌘⇧S is Save As). Superscript and subscript are ⌘⇧P and ⌘⇧B, as in Writer (TipTap's ⌘. and ⌘, clash with Cancel and Settings). Paragraph styles are ⌘0–⌘3, as in Writer.

**D-009: A complete, unique command word inserts at once.** Decided 2026-12-10. If you've typed a trigger's whole word and no longer trigger starts with it (`int`, `frac`, `sum`), it inserts without Tab, since the list could only offer that one thing. This replaces the per-command `"auto"` flag, which is now unused. To keep D-006 (a variable named `int`), ⌘Z right after an auto-insert puts the letters back and leaves them alone.

**D-010: Space moves between slots.** Decided 2026-12-11. In Math Mode, Space (Shift-Space back) does what Tab does: next slot, or out of the structure from the last one. It's under your thumb, so typing a formula never leaves the home row. MathLive draws no spaces, so nothing is lost; Tab still works too. Outside any slot, Space still separates words (`r theta` → r·θ). Inside a slot it moves on instead, so a Greek name at the end of a word turns into its letter on its own: `rtheta` → rθ (it waits while the end could still grow, so `xepsi` waits for `epsilon`).

## Open
- **App name:** "horse" (was "noted" until 2026-12-13). Lowercase everywhere. Check for conflicts before any public release.
- **Page model:** true pagination like Writer (page breaks, headers, footers), or one continuous page that looks paged? True pagination is much harder in ProseMirror. A suggestion: continuous at first, with "Page X of Y" estimated from height.
- **Graph library:** decided in D-028 (custom SVG and evaluator).
- **Sync:** iCloud Drive folder vs nothing. Probably nothing for v1.
- **Custom commands:** an in-app editor, or just editing a JSON file in the settings folder?

## D-011: Space at the end of a formula leaves it (decided 2026-12-11)
With Space already moving between slots, Space at the very end of a formula (not inside any slot) means "done": it goes back to Text Mode with the cursor right after the formula, without typing a space, so punctuation can follow directly ("πr²,"). Another Space types one. Space in the middle of a formula still separates words (`r theta`), so a variable after a space is still possible by moving the cursor back. Esc and ⌘M still leave without a space.

## D-012: Backspace at the start of a formula leaves Math Mode (decided 2026-12-11)
Backspace with nothing before the cursor used to do nothing, which left you stuck in Math Mode after a stray `$`. Now it backs out: an empty formula is deleted (the same as Esc on an empty one), a non-empty one stays and the cursor goes just before it. A selection is deleted first, as usual.

## D-013: A digit after a variable is its exponent (decided 2026-12-11)
In Math Mode, typing a digit straight after a variable (a Latin or Greek letter) opens an exponent: `x2` is x², `x12` is x¹². A digit before a variable stays a plain number, so `2x` is 2x. Why: nobody writes a constant after a variable when they're multiplied (it's `2x`, never `x2`), so the digit after a variable can only mean a power, and this saves pressing `^`. Not after numbers, brackets or function names, so `sin2`, `(x+1)2` and `22` are unchanged. A real "x sub 2" is still `x_2`. The exponent takes only the digits you type and closes on the next key, so `x2+1` is x²+1 with no Space; one typed with `^` stays open until Space or →. The cost: you can't type the two-letter name `x2` as a variable; use `x_2`.

## D-014: A command word works right after other letters (decided 2026-12-11)
Inside a slot, or at the end of a formula, Space can't separate words (it moves on or leaves), so `2xint` had no way to be read as 2x then ∫: the run "xint" matched nothing, and on the way `xi` had already turned into ξ. Now a command word of 3+ letters that nothing longer starts with (`int`, `sum`, `frac`, `sqrt`...) is recognised at the end of a run of letters, with the same wait-for-a-longer-word safety as Greek names. And when letters follow an auto-inserted Greek letter and now spell a command, the Greek letter is taken back (ξ, n, t becomes x, ∫). Cost: a variable name that ends in a command word, like `point`, becomes po∫; ⌘Z brings the letters back (D-006). A backslash is ignored in Math Mode so MathLive's raw-LaTeX mode can't be entered by accident.

## D-015: `unit` and `text` give upright text inside a formula (decided 2026-12-11)
Units like m/s must be upright (not italic) but stay inside the formula, because they need fractions and exponents. Both `unit` and `text` insert an invisible-bracket group (`\left.#0\right.`) with one slot. Why that shape: MathLive's `\mathrm{}` and `\operatorname{}` aren't real groups (the first is flattened into the letters around it, so `/` swallowed `9.8`; the second isn't editable), while an invisible bracket is a true group like the absolute-value bars, so `/` stays inside it. MathLive types letters in italic, so after each edit horse sets every such group to upright, found by scanning the formula, so it also works for groups from earlier, after a reload, and when you move back into one with the arrow keys. Both words exist because the owner wasn't sure which one he'd reach for; either can be dropped from spec/commands.json later.

## D-016: ↓ and ↑ leave a formula (decided 2026-12-11)
MathLive fires a `move-out` event for ↓/↑ when there's no lower or upper part to move to. horse used to ignore it, so the keys did nothing in a plain formula. Now ↓ leaves to the end and ↑ to the start, the same as → and ← past the edge. Inside structures they still move between parts first (numerator to denominator, upper bound to lower bound), so nothing that worked is lost.

## D-017: Display math is its own block node, made by `$$` (decided 2026-12-11)
`displayMath` is a block atom (`latex`, `numbered`), separate from `inlineMath`, as ARCHITECTURE.md describes. The field inside (autocomplete, slots, exponents, Space, arrows) is the *same code* for both kinds: it moved into `src/editor/nodes/mathView.ts`, so a fix to one is a fix to both. The only differences are where the caret goes on leaving, and the block layout. `$$` is detected inside the new empty inline field: a second `$`, with nothing typed yet and the field alone in its paragraph, swaps the paragraph for a display block. We don't time "quickly": needing no characters in between is the same rule and has no timer to get wrong.

## D-018: Export as PDF is one click, written straight to a file (decided 2026-12-11)
Export as PDF… asks for a file name and writes the PDF directly, rather than sending you through the macOS print dialog. Why: it's the nicer flow for notes you share. The cost is macOS-specific code on the Rust side (the web view can render itself to PDF). Print… stays a separate, later item.

How it ended up (step 6): Rust asks the web view for a print job that saves to a file with no dialog (`src-tauri/src/pdf.rs`), and `src/ui/print.css` plus a print block in the theme CSS make the page look like paper. Two things were learned the hard way: (1) the print service writes the file itself and is not allowed into folders like Documents ("returned -61"), so the PDF is printed into the system temp folder and then copied to the place you chose; (2) the print settings must be a copy of the app's shared ones, not a blank new object. It uses the `objc2*` crates directly on macOS only; they were already in the build through Tauri's window library, so nothing new was downloaded.

## D-019: Untitled notes autosave to the default stall; the first ⌘S still asks (decided 2026-12-11)
A new note is saved at once as "Untitled" in the default stall and kept up to date by autosave, so a crash or quit never loses it. ⌘S on a note that hasn't been saved by you yet shows the Save dialog, as if it were the first save; after you choose a name and place, the note lives there and the "Untitled" draft is removed. Why: nothing is ever lost, and saving still feels like saving.

How it works: the first edit of an untitled note creates `~/Documents/horse/Untitled.horse` (or `Untitled 2`, …), loose in no stall (changed by D-022; it used to go in a default "Notes" stall). After that, any note with a file is saved about 2 seconds after your last keystroke. Closing the window, quitting, New and Open save first and don't ask, because there's nothing to lose; the "save changes?" question only appears if the background save isn't possible or failed. A draft with nothing in it is deleted when you leave it. The plain-browser stand-in has no autosave (a download every 2 seconds would be unusable), so it still asks.

## D-020: Renamed to "horse"; notebooks are now "stalls"; notes are `.horse` (decided 2026-12-13)
The app, packages, CSS variables (`--horse-*`), notes folder (`~/Documents/horse/`), and file extension (`.horse`) all follow the logo. A notebook is now a **stall**. Why: one name everywhere beats a half-renamed codebase.

No backwards compatibility: old `.mnote` files are not read. The two existing notes were converted once by hand. Saved preferences (theme, sidebar) reset once.

## D-021: The Start Center is "the barn"; right-click can rename and delete (decided 2026-12-13)
The Start Center is now called **the barn** in the app (menu File ▸ Barn, ⇧⌘O, and a Barn button at the top left of the editor). The code still says `StartCenter`. Right-clicking in the barn gives Open / Rename / Delete on a horse or stall and New horse / New stall on the background.

Why delete is cautious: it is permanent (no Trash yet), so a native dialog confirms it, a stall can only be deleted when empty, and the horse open in the editor can't be renamed, moved or deleted from the barn (the editor would keep saving to the old path). Moving to the Trash needs a Rust command; it's a candidate for later.

## D-022: No default stall: new horses are loose, beside the stalls in the barn (decided 2026-12-13)
There is no "Notes" (or "The Field") stall any more. A new untitled horse is saved straight into `~/Documents/horse/`, in no stall, and the barn's top level shows those loose horses as page cards right beside the stall tiles. Right-click a horse ▸ **Move to <stall>** files it (and **Move out of this stall** undoes that). Save As also starts in `~/Documents/horse/`. Why: a default stall made every new horse look "filed" when it wasn't, and it was a name nobody picked. Your existing notes in the old "Notes" folder were moved out to the top level once, by hand. Old files still say `stall: "Notes"` in their metadata; nothing reads it.

Update: **New horse** pressed while you are inside a stall creates the horse in that stall; at the top level it is loose. Horses can also be dragged onto stall tiles (pointer events, not HTML drag-and-drop, which the Tauri web view handles badly).

## D-023: Stalls can go inside stalls, with a telling-off (decided 2026-12-13)
A stall can now hold other stalls (folders inside folders), to any depth. Every level of the barn shows its own stall tiles, then its horses, and the trail shows the whole path ("All stalls › Astronomy › Moons"). Each step you're not on is a link and a drop target. New horse, New stall, drag-and-drop and Move to… all work at whatever level you're on. **Move out of this stall** moves a horse up one level.

Making a stall inside a stall works, but it pops up "A stall in a stall? Seriously?" with a random telling-off (`src/ui/scolding.ts`: an opener, a charge and a closer) and a link to Wikipedia's "Cruelty to animals" page. The link opens in your browser through a small Rust command (`src-tauri/src/link.rs`, which uses macOS `open`) that only accepts `https://en.wikipedia.org/wiki/` links. I chose that over adding the opener plugin to avoid a new dependency for one link.

## D-024: All of horse's own text is lowercase (decided 2026-12-13)
Every label, button, menu item and message is lowercase. One CSS rule on `body` (`src/app/App.css`) does the app window. The native menu bar gets lowercase text in `src/app/nativeMenu.ts`, including our own labels for macOS's built-in items (cut, copy, hide horse…). Native dialogs are lowercased where they're sent (`src/io/lowercase.ts`). What you wrote keeps its real case: the page, math (MathLive's shadow DOM would inherit the rule, turning X into x), text boxes while you type, and names you chose (horse and stall names, Navigator headings, marked `.user-text`). Names in “quotes” inside a dialog keep their case too. Still capitalized: the window title's file name ("Untitled") and the source strings themselves, which stay readable for tests and code.

## D-025: Every menu item does something; one new dependency for tables (decided 2026-12-13)
The menu bar's placeholders are filled in, ahead of their milestones because the owner asked for it. Settings… / Options… (theme, zoom, open the barn on launch, spelling, formatting marks; saved in `src/app/prefs.ts`), Print… (the macOS print dialog, `print_page` in `src-tauri/src/pdf.rs`), Find & Replace (⌘F, `src/editor/find.ts`, skips formulas), Formatting Marks, Zoom In/Out/Actual Size (shown in the status bar), Full Screen, Display Formula, Image… (stored inside the note as a data: URL, so the file carries it), Table… and the Table menu, Special Character…, Hyperlink… (⌘K; ⌘-click opens it in the browser), Comment… (a mark with a hover note), Character…, Paragraph… (with line spacing), Page Style… (US Letter or A4, margins; used on screen, for Print and for PDF), Copy as LaTeX (⇧⌘C), Math Dictionary / Math Input Guide (the Math deck), Word and Character Count…, Check Spelling While Typing, horse Help and Keyboard Shortcuts (read from the menu itself).

Still greyed out: **Graph** (Milestone 6) and **Diagram** (Later). Each is a whole feature, not a menu item.

New dependency: `@tiptap/extension-table` (TipTap's own table support, same version as the rest of TipTap). Writing table editing from scratch would be a lot of code for no gain. Links use the Link extension that was already in StarterKit. Hyperlinks open through the Rust `open_link` command, which now allows http, https and mailto links only.

Known gap: the status bar's page count still assumes US Letter with 1-inch margins, so it's approximate on A4 or other margins.

Browser tests can't use the native menu, so outside the app `window.__horseRun(id)` and `window.__horseAction(id)` run menu commands (`e2e/menus.spec.ts`). They aren't set inside the app.

## D-026: Vector arrows are drawn by horse (decided 2026-12-13)
MathLive's `\vec` arrow is a combining character placed for one letter: it sat right of `v` and over one end of `34` or `AB`. It can't be measured reliably, so horse hides it and draws its own (→ from the same math font) over the measured middle of the base (`src/math/vectorArrow.ts`). The LaTeX stays `\vec{…}`.

(A box showing which structure the caret is in was added here too, then removed at the owner's request: it was more distracting than useful.)

## D-027: Full Screen is focus mode (decided 2026-12-13)
View ▸ Full Screen is the mockup's focus mode (design/mockups/Focus.dc.html), not just the window's full screen: it hides the toolbar, sidebar and status bar, shows the floating toolbar, and also puts the window in full screen. Esc in Text Mode leaves it. In a formula, Esc leaves the formula first, so a quick Esc never throws you out of focus mode mid-equation. The timer is opt-in and silent; it shows time left and "time's up" in the brand color, with no sound or pop-up (DESIGN.md: no modal dialogs while typing). Session words never go below zero, so deleting old text doesn't feel like losing progress.

## D-028: Graphs are drawn by horse itself: a small evaluator and SVG (decided 2026-12-13)
Graphs need two things: turning a formula's LaTeX into numbers, and drawing. For the first, MathLive's sister project Compute Engine is 31 MB and its version changes almost daily; Function Plot brings a dozen d3 packages. horse only ever graphs LaTeX that its own math fields produce, a small known set, so `src/graph/evaluate.ts` reads exactly that (fractions, roots, powers, functions, implicit multiplication, π, e, degrees, subscripted names) into closures, never eval. `src/graph/plot.ts` samples, finds round ticks and builds SVG paths; `src/ui/GraphView.tsx` draws them with theme tokens (chartBg, grid, l1–l3). No new dependency.

Linking: a formula gets a `mathId` attribute the first time a graph uses it; the graph's expression keeps that id and always shows the formula's current LaTeX (its own copy is a fallback if the formula is deleted). Copy-pasting a linked formula copies its id, so a graph follows the first one it finds.

`e` is Euler's number when raised to a power (e^x) and a variable otherwise (an orbit's eccentricity), because both come up in the owner's notes.

## D-029: The window becomes panes: page | structure / scratch (decided 2026-12-17)
The owner picked direction "c · panes" from the redesign canvas (https://claude.ai/artifact/VRZnELR9JtrnoTMcofwqiH, artboard `Bench.dc.html`), in its STIX Two + monospace version, over "a · tag lines" and "b · folio". This replaces D-005's Writer look.

- **Why panes:** the two things you most need while typing math are *where am I in this formula* and *a place to try a number*. Writer hides both. The structure pane answers the first all the time, and the scratch pane answers the second without putting junk in the note.
- **Fonts:** the page is STIX Two Text, the same family as the math symbols, so text and formulas match. Pane headers, the status bar and the scratch pane are IBM Plex Mono. Both are bundled (`@fontsource/stix-two-text`, `@fontsource/ibm-plex-mono`, two new dependencies) so the page looks the same on every Mac, offline too. Tinos stays in the font list.
- **The page on screen has no paper edge, shadow or corner marks.** It's a text column exactly as wide as the paper's text area, so lines break where they will in the PDF. Printing and PDF are unchanged.
- Built in steps (ROADMAP, Milestone 7). Until the last step, the formatting toolbar and the old sidebar decks stay, so nothing stops working mid-way.

## D-030: The Math Mode button is a lock; ⌘M stays the one-formula toggle (decided 2026-12-18)
The owner wanted to write several formulas in a row without pressing ⌘M each time. Clicking the toolbar's Σ Math Mode button now keeps math on until it's clicked again (MATH_INPUT.md, "Keeping Math Mode on").

- **Each line is its own display formula,** not one big formula with line breaks. Why: only the line being edited is shaded (what the owner asked for), each line can be graphed, numbered or copied as LaTeX on its own, and the Navigator lists each one. MathLive has no real multi-line editing anyway.
- **Enter makes the next line; Space at the end stays.** Those are the two keys that kicked you out before. Esc still leaves, but the lock stays on, so the next key starts a new formula. That keeps Esc as a way to step out without having to find the button.
- **⌘M turns the lock off too,** so the shortcut you already know always gets you back to text.
- **The button shows the lock, not the mode.** It used to be pressed whenever a formula had the keyboard. Now it's pressed only while the lock is on, so you can see that math will stay on. The mode itself still shows in the status bar, the page pane's header and the field shading.
