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
*Structure and scratch are now separate tabs (D-073).*

The owner picked direction "c · panes" from the redesign canvas (https://claude.ai/artifact/VRZnELR9JtrnoTMcofwqiH, artboard `Bench.dc.html`), in its STIX Two + monospace version, over "a · tag lines" and "b · folio". This replaces D-005's Writer look.

- **Why panes:** the two things you most need while typing math are *where am I in this formula* and *a place to try a number*. Writer hides both. The structure pane answers the first all the time, and the scratch pane answers the second without putting junk in the note.
- **Fonts:** the page is STIX Two Text, the same family as the math symbols, so text and formulas match. Pane headers, the status bar and the scratch pane are IBM Plex Mono. Both are bundled (`@fontsource/stix-two-text`, `@fontsource/ibm-plex-mono`, two new dependencies) so the page looks the same on every Mac, offline too. Tinos stays in the font list.
- **The page on screen has no paper edge, shadow or corner marks.** It's a text column exactly as wide as the paper's text area, so lines break where they will in the PDF. Printing and PDF are unchanged.
- Built in steps (ROADMAP, Milestone 7). Until the last step, the formatting toolbar and the old sidebar decks stay, so nothing stops working mid-way.

## D-030: The Math Mode button is a lock; ⌘M stays the one-formula toggle (decided 2026-12-18)
*The button and its menu item are called "Math Lock" since 2026-12-22, because that's what they do.*

The owner wanted to write several formulas in a row without pressing ⌘M each time. Clicking the toolbar's Σ Math Mode button now keeps math on until it's clicked again (MATH_INPUT.md, "Keeping Math Mode on").

- **Each line is its own display formula,** not one big formula with line breaks. Why: only the line being edited is shaded (what the owner asked for), each line can be graphed, numbered or copied as LaTeX on its own, and the Navigator lists each one. MathLive has no real multi-line editing anyway.
- **Enter makes the next line; Space at the end stays.** Those are the two keys that kicked you out before. Esc still leaves, but the lock stays on, so the next key starts a new formula. That keeps Esc as a way to step out without having to find the button.
- **⌘M turns the lock off too,** so the shortcut you already know always gets you back to text.
- **The button shows the lock, not the mode.** It used to be pressed whenever a formula had the keyboard. Now it's pressed only while the lock is on, so you can see that math will stay on. The mode itself still shows in the status bar, the page pane's header and the field shading.

## D-031: ⌘↵ in a formula starts the next line of a derivation (decided 2026-12-22)
⌘↵ makes a new display formula right below, starting as a copy of the one you're in, with the caret at its end.

- **Why:** most lines of a derivation are the line above with one thing changed. Retyping the whole line is slow and is where copying mistakes come from.
- **Not Enter:** Enter still leaves the formula (or, with the math lock on, starts an empty line), so nothing you already know changes.
- **Trade-off:** you sometimes delete more than you'd have typed. Plain Enter with the lock on is there for that.

## D-032: The right column shows one thing at a time (decided 2026-12-22)
*The bench is split into two tabs, scratch and structure (D-073).*

This answers ROADMAP Milestone 7, step 5. The old sidebar sat beside structure and scratch, so with both open the page was squeezed from two sides. Now there is one right column, and the strip of tabs at the window's edge picks what's in it: the bench (structure over scratch), or one deck (Navigator, Math, Symbols, Styles, Properties). Clicking the open tab closes the column.

- **Nothing was thrown away.** Every deck still exists, one click away, and the formatting toolbar stays. It can be hidden (View ▸ Formatting Toolbar) for people who use shortcuts.
- **Graphs and diagrams bring their settings with them.** While one is selected, the column shows Properties, then goes back to what it showed before. Picking a tab yourself wins.
- **Sizes are yours.** Drag the line between page and column, or between structure and scratch. Arrow keys work on it too, and a double-click resets it. The page never gets narrower than 420 px. All of it is remembered.
- **Trade-off:** you can't see a deck and the scratch pane at the same time. The page is what the window is for, so it won.

## D-033: The status bar says where you are in the formula (decided 2026-12-22)
Words · mode · place in the formula (`(2) › integral › lower`) · focus timer · saved or not · zoom.

- Page number, paragraph style and font moved out: the page pane's header already shows them, and saying a thing twice makes both easier to ignore.
- "Not saved yet" is quiet text, not a warning. Autosave does the work.
- The focus timer lives here as well as in focus mode. It's the same timer, so going into focus mode doesn't lose it.

## D-034: Keys typed while a formula is opening are held for it (decided 2026-12-22)
Making a formula and giving it the keyboard takes up to a tenth of a second. A fast typist's next letter landed in the paragraph: `$W=` came out as `=` in the formula and a stray W after it. Those keys are now held and typed into the formula once it's ready (`mathView.ts`, `holdKeys`). If the formula never gets the keyboard, they go on the page, so nothing typed is lost.

## D-035: The structure pane reads MathLive's items, not the LaTeX (decided 2026-12-22)
The pane has to say where the caret is, and the caret is a MathLive offset. So `src/math/structure.ts` builds the tree from `getElementInfo()` (each item's LaTeX and depth) instead of parsing the LaTeX. Command and slot names come from `spec/commands.json`.

- **Why:** a second parser would have to agree with MathLive offset for offset, and would drift on the first unusual formula.
- **Trade-off:** an integral's body and `dx`, a sum's body and the like are not parts in MathLive, only what follows the sign. horse groups them: an integral runs to its `d`, a sum, product or limit to the next `=` (or `<`, `≤`…), a log to the next `+` or relation. `∑ a_i + b` therefore shows `+ b` inside the sum.
- Plain content is one row (`body x+1`); only structures open up into more rows. `f(x)` and `F⃗` stay part of the symbols around them.
- Unknown shapes show as one plain row, never an error.

## D-036: A letter counts as defined if the note says what it is (decided 2026-12-22)
Defined means: in the note's symbols, left of the first `=` of some formula, or a summation index / variable of integration where it's used. `π`, `e`, `i` and the `d` of `dx` never count. Units and `\text` are skipped.

- **Why calm:** it's a line of information under the tree, recounted after a short pause, never an error.
- **Trade-off:** it can't know meaning. A two-letter name like "AU" reads as A times U, and `a_i` is listed as its own letter.

## D-037: Some constants use different letters than textbooks (decided 2026-12-22)
The elementary charge is `q_e`, because a value for `e` would replace Euler's number. The astronomical unit, parsec and light year are `d_AU`, `d_pc`, `d_ly`, because `AU` typed in a formula means A·U. Values are CODATA 2022 and IAU 2015 nominal values, in SI (`spec/constants.json`). H₀ is Planck 2018 (67.4 km/s/Mpc = 2.184e-18 1/s).

## D-038: The evaluator parses to a tree, shared by graphs and scratch (decided 2026-12-22)
`src/graph/tokens.ts` and `parse.ts` turn a formula into a small tree. `evaluate.ts` turns the tree into number closures for graphs, and `scratch/quantity.ts` works it out with units. Why: units, functions and sums need a structure that closures alone can't give, and one parser means a formula reads the same on the page and in scratch. Precedence, loosest first: + and −; × ÷ and writing side by side (left to right, so a typed a/bc is (a/b)c; a real fraction has no doubt); a leading −; powers and !. A function without brackets takes what is written side by side after it and stops at + − · ÷ (this changed: sin x·y is now (sin x)·y, not sin(xy)). `sin(x)^2` is (sin x)². A sum's body is the next product: ∑aᵢ + b is (∑aᵢ) + b. Trade-off: horse's own integrator (adaptive Gauss–Kronrod) and derivative (Ridders), no dependency; an integral inside an integral gets fewer refinements.

## D-039: Units in scratch, and numbers that didn't say their unit (decided 2026-12-22)
Everything is converted to SI (number plus powers of the seven base units). A number typed in a line is a plain number. A value set without a unit (`r = 6.4e6`) has no unit *said*: if the line has a `unit` typed in it, it counts as a plain number (so `n·2 m` with n = 3 is 6 m); otherwise an answer it is multiplied into shows no unit, rather than a wrong one (G with units times M over a bare r). Added to something with a unit, it is taken to be in that unit. A typed number plus a quantity with a unit is an error. Trade-off: you only see units when every value in the line had one. MathLive drops spaces inside a unit group, so `Nm` is split into N·m but `ms` is a millisecond; type `m*s` for metre-seconds. After a `/`, everything written beside it is underneath (J/kg K).

## D-040: Scratch is a sheet, worked out top to bottom, never saved (decided 2026-12-22)
Return re-works every line in order, so a change above reaches the lines below. While you type, a dim answer shows if the line already works; problems are only shown after Return. `e` right after a number is ×10ⁿ (`6.674e-11`), and the digit-exponent shortcut is off there and right after `plot`. `ee` types ×10^□ anywhere. Trade-off: on the page or in scratch, typing exactly `ee` for e·e gives ×10 (⌘Z brings the letters back). `ans` is read as one name in scratch.

## D-041: Equation numbers are counted, never stored (decided 2026-12-22)
A ProseMirror plugin counts numbered display formulas from the top after each change and hands the numbers to the formula and reference views as decorations (CSS counters couldn't give references their number). Only views whose number changed are redrawn. With 300 equations and 300 references the state work is about 0.3 ms a keystroke, a whole keystroke about 1.6 ms, and renumbering everything about 25 ms (Chromium).

## D-042: `@` points at an equation (decided 2026-12-22)
`@` at the start of a word lists the note's display formulas, numbered first. It never opens in an email address or in a note without equations. Picking an un-numbered formula numbers it. A reference stores only the formula's `mathId`; if the formula is deleted or un-numbered it shows (?) and a tooltip says why. Trade-off: `@` followed straight by Tab or Enter picks an equation, so typing a lone `@` before Enter needs Esc first.

## D-043: A pasted copy of a formula gets a new `mathId` (decided 2026-12-22)
The formula that was already there keeps the id; a cut and pasted one keeps it too. References copied together with their formula point at the copy. A copied graph still plots the original formula.

## D-044: Copy as Image draws the formula itself (decided 2026-12-22)
WebKit taints a canvas drawn from SVG foreignObject, so `formulaImage.ts` typesets with MathLive off screen and repaints the laid-out letters, rules and SVG pieces. It matches the browser's rendering pixel for pixel (within 2 px) on 16 test formulas in Chromium. Trade-off: a new kind of CSS in a MathLive update (rotation, gradients) would need adding.

## D-045: Pasted `$…$` becomes math, carefully (decided 2026-12-22)
`$$…$$`, `\(…\)`, `\[…\]` and `$…$` in pasted text turn into formulas. A single `$` must hug its contents and not be followed by a digit, so "$5 and $10" stays text. ⇧⌘V and copies from inside horse are left as they are. Plain-text copies out of horse carry `$latex$`, `$$latex$$` and "(2)".

## D-046: A graph is moved by previewing, then written once (decided 2026-12-22)
Why: panning, zooming, resizing, a slider and the play button all change the graph many times a second. Writing each step would flood undo and autosave. While something moves, the change lives in a small preview shared by the graph and the Graph panel (`src/graph/change.ts`); it is written when it stops, as one undo step. Trade-off: a note saved mid-play has the value from before play began.

## D-047: A thin layer decides what each graph expression means (decided 2026-12-22)
Why: points, x = 3, parametric pairs, shading, ranges after a comma and f(x) used across expressions are about what a line means, not how to compute it, so `src/graph/expression.ts` splits the line and hands each piece to `toPlottable`. f(…) is swapped for a placeholder name whose value is computed from the definition. A formula with no x whose left side is a name (K = ½mv²) puts one of its letters along the bottom (t, v, r, d, n, else the first) and names the axis. Trade-off: that letter is a guess, and inequalities are only y or x compared with something.

## D-048: One drawing for screen and export (decided 2026-12-22)
Why: `src/graph/svg.ts` makes the SVG markup for both; the screen passes theme variables as colors, `graphToSvg` the light theme's values, so an export can't drift from what you see. Trade-off: the picture is built as a string and set as innerHTML (all text is escaped).

## D-049: Clicking a graph gives it the arrow keys; dragging pans it (decided 2026-12-22)
Why: arrows that always panned a selected graph would trap a caret arrowing through the note. Arrows pan after a click (Esc gives them back) or with Option; + − 0 work whenever the graph is selected. A selected graph pans when dragged, so to move it as a block, click elsewhere first and then drag it. Trade-off: typing +, -, = or 0 over a selected graph no longer replaces it.

## D-050: Six series colors, and dashes for the ones color can't carry (decided 2026-12-22)
l4–l6 were chosen to stay apart from l1–l3 for red-green color blindness and pass contrast on the chart background in both themes. The existing l2 (orange) and l3 (green) are close for deuteranopes, so l3, l5 and l6 are also dashed when a graph has more than one curve, and there is a legend.

## D-051: A diagram is one JSON list of shapes and lines on its own block (decided 2026-12-22)
- **What:** `diagramBlock` stores `items` (rect, ellipse, text, dot, line, arrow, curve), `height` in inches and `width` in px (the text width it was last drawn at). The list order is the drawing order. A line end can be glued to a shape and then touches its outline. All logic is pure in `src/diagram/`; every finished gesture is one step in the note's undo (attribute steps, so the block stays selected through undo).
- **Why:** one list makes front/back, copy and tolerant reading simple, and one undo history means ⌘Z does what you expect.
- **Trade-offs:** no groups, rotation or multi-shape resize.

## D-052: Diagram labels are HTML over the SVG; exports use plain SVG text (decided 2026-12-22)
- **What:** `DiagramView` draws shapes in SVG and lays labels over it as HTML typeset by MathLive. `diagramToSvg` turns LaTeX into Unicode and raised or lowered text.
- **Why:** WebKit places MathLive's positioned markup wrongly inside `<foreignObject>`, and a canvas can't draw it at all.
- **Trade-offs:** exported formulas are plainer (fractions become a/b).

## D-053: Diagram keys (decided 2026-12-22)
- **What:** V R O T D L A C pick tools; K color, H dashed, I fill, ] front, [ back, F force. With one item selected, any other character starts its label (Enter always does). With two shapes selected, L, A or C joins them. A plain word with `_` or `^` in a label (F_g, v^2) is math.
- **Why:** single-key tools and type-to-label were both wanted.
- **Trade-offs:** a label starting with a lowercase tool letter (r, o, t, f, …) needs Enter first or a capital.

## D-054: Free-body forces (decided 2026-12-22)
- **What:** F adds an arrow from the shape's edge: down, up, right, left, then diagonals, with its label open; Tab moves to the next. Forces follow their body; dragging or nudging one moves only its tip; ⌥+arrow aims it.
- **Why:** a free-body diagram takes seconds without the mouse.
- **Trade-offs:** to take a force off its body, drag its foot.

## D-055: Word export is written by hand, and formulas become Word equations (decided 2026-12-22)
File ▸ Export as Word writes the .docx itself (WordprocessingML zipped with fflate; no new dependency). Formulas go out as OMML, so they can be edited in Word. They are not pictures. horse reads the LaTeX with its own small reader (src/io/tex.ts) instead of going through MathLive's MathML, because Word needs things MathML doesn't say (what an integral or sum covers, where a unit group is) and our reader can't throw: an unknown command shows up as its own text.
Trade-offs: the reader knows the LaTeX horse produces plus common extras, not all of TeX. What an integral covers is worked out (up to its dx, or the next =), and a sum or product covers up to the next + or =. Equations use Cambria Math, Word's own font, not STIX. Programs without Word equation support (macOS Quick Look, TextEdit) show the text but not the formulas.

## D-056: Numbered equations are a tabbed line in Word (decided 2026-12-22)
The formula sits on a centre tab and its number on a right tab, not in a borderless table or Word's equation-array "#" numbering. It is the simplest thing that other programs also open. Trade-off: the numbers and references are plain text; they don't renumber inside Word.

## D-057: Pictures in Word exports are drawn from the screen (decided 2026-12-22)
A graph or diagram is copied from the page, restyled with the light theme's colours, and painted to a PNG. SVG and WebP images are converted the same way. If that fails, the file gets a line like "[graph: y = x²]" and the export still succeeds. Trade-off: it depends on the block being an SVG on the page.

## D-058: Markdown keeps LaTeX, and uses a little HTML (decided 2026-12-22)
GitHub / Obsidian flavour: $ and $$ math with \tag for numbered equations, pipe tables, task lists. Underline, highlight, superscript and page breaks are small HTML tags; comments are <!-- -->. Fonts, colours, sizes and alignment are dropped, merged cells are split, graphs and diagrams become a line saying so, and pictures over 200 kB of data are named instead of embedded.

## D-059: Your own commands are made in the Math deck, not in a JSON file (decided 2026-12-22)
"Your commands" sits at the top of the Math deck. A command is a word (letters, 2 to 24), a name and a formula written in a real math field; its empty boxes are its slots, left to right. In that field `?` (or "Add a box") makes a box, over whatever is selected. "Make a command from this formula" fills the form with the formula you were last in (or the one selected). They act exactly like built-in ones: list, D-009, slots, ⌘Z, dictionary, recent list, equation search. They belong to the app (localStorage `horse.commands`); notes only hold the LaTeX, so they open anywhere.
Why: editing JSON means writing LaTeX, which horse exists to avoid.
Trade-offs: a longer word makes a built-in wait (`integral` makes `int` wait for Tab); the form says so but allows it. Commands don't sync or export yet. MathLive deletes a box when you type right after it, so the form puts an empty group behind each box while editing and strips it on save.

## D-060: Templates are ordinary documents; yours live in templates.json (decided 2026-12-22)
File ▸ New from Template… shows page miniatures (typeset from the template's own content); File ▸ Save as Template… keeps the current note with its symbols. Built-in ones are code (src/templates/). Yours are in `templates.json` in the app data folder (localStorage in the browser), because pictures would overflow localStorage.
Why: a template needs no new file format, and everything it puts in a note is normal and editable.
Trade-offs: previews are a small renderer of their own (first page only, no graphs or diagrams). A deleted template can be undone only until the dialog closes. A damaged templates.json is set aside as templates.damaged-<time>.json, never written over.

## D-061: Saves are all-or-nothing, through a small Rust command (decided 2026-12-22)
- **What:** Notes and exports (.horse, .docx, .md, .tex) are written to a hidden temporary file beside the target, flushed to disk, then swapped in (`replaceItemAtURL`, with a plain rename as fallback). The command only writes inside ~/Documents/horse or to files you picked in a dialog.
- **Why:** The fs plugin writes over a file in place, so a crash or full disk mid-write destroyed the note. A temporary file beside a file picked outside the barn is out of the plugin's scope.
- **Trade-offs:** More Rust. The folder needs room for a second copy while saving.

## D-062: A note changed elsewhere gets a kept copy, not a question (decided 2026-12-22)
- **What:** Before writing, horse compares the file with what it last read or wrote. If someone else changed it, theirs stays and yours is saved as "Name (kept copy)", which becomes the open note; a one-line notice says so. A note with no unsaved typing just reloads when the window comes back to the front.
- **Why:** Autosave happens while you're thinking; a dialog then is the worst moment. Nothing is lost either way.
- **Trade-offs:** You may have to merge two files by hand. Each autosave reads the file first.

## D-063: Deleting in the barn goes to the Trash (decided 2026-12-22)
- **What:** Horses and empty stalls move to the macOS Trash (only paths inside ~/Documents/horse). Undeletion is Finder's job. Untitled drafts that are empty or saved elsewhere are still removed outright.
- **Why:** "This can't be undone" is a bad thing to get wrong once.

## D-064: The barn draws pages, it doesn't store pictures (decided 2026-12-22)
- **What:** A miniature is the note's first page laid out at full size (static HTML, MathLive markup) and scaled with CSS, only when near the screen. Cards are cached in memory by path and file time.
- **Why:** Always crisp, right in both themes, nothing to go stale.
- **Trade-offs:** Every note is read once per run so search can cover all stalls. Line breaks can differ slightly from the editor.

## D-065: Where you were is remembered by the app, not the note (decided 2026-12-22)
- **What:** Caret position and heading per note, in app storage (last 200 notes). Opening a note puts the caret back; the barn's top row returns to the last one with Return.
- **Why:** Looking at a note shouldn't change its file.
- **Trade-offs:** Doesn't follow a note to another Mac, or through a rename done in Finder.

## D-066: `|` is horse's key, not MathLive's (decided 2026-12-22)
`|` opens |□|, and typed again inside one it steps out, so `|x2|+1` is |x²|+1. Left to MathLive, that key switches into its raw-LaTeX mode, and the whole formula then saved as nothing.

- **Trade-off:** a single bar, as in "such that", needs the command `mid`.

## D-067: Every key checks that the formula can really hear it (decided 2026-12-22)
Clicking a formula and pressing a key before the click settled left it looking focused while every letter was lost: the browser's own cursor had been cleared. `wakeKeyboard` (`mathInput.ts`) puts it back before each key.

## D-068: Diagrams become TikZ in the LaTeX export (decided 2026-12-22)
`src/diagram/tikz.ts` writes a diagram's shapes, lines and labels as a `tikzpicture`, so it can be edited in the .tex file and its formulas are typeset by LaTeX. Graphs stay a comment listing what they plot.

- **Trade-off:** it needs the `tikz` package (part of every full TeX install). Never compiled on the machine it was written on.

## D-069: Scratch would rather refuse than be wrong (decided 2026-12-22)
A wrong number that looks right is the worst thing a calculator can do. So:

- Integrals look closely near both ends and in between before they start, and an integral that finds nothing but zeros over a huge range is refused.
- A slope is only given when two step sizes agree, and never at a corner.
- `tan 90°`, `200!` and `10⁻⁴⁰⁰` say what's wrong.
- Letters stuck together only make a product of units for common pairs (Nm, kWh); anything else is an unknown unit. Celsius is refused, because it isn't a multiple of kelvin.
- **Trade-off:** some integrals that do have an answer (sin x / x to infinity) are refused.

## D-070: A formula too long for its line is drawn smaller (decided 2026-12-22)
`fitFormula.ts` shrinks it until it fits, down to 40%, and keeps it clear of its equation number. Before, it ran off the page and was cut off in print.

- **Trade-off:** no automatic line breaks. For a long derivation, ⌘↵ onto the next line reads better.

## D-071: Typing doesn't replace a selected graph or diagram (decided 2026-12-22)
Selected text is replaced by what you type; a graph or diagram isn't, because one stray key would throw away a drawing. Backspace, Delete and Cut still remove it.

## D-072: `$$` in a list goes under the bullet's line (decided 2026-12-22)
The first thing in a list item has to be a line of text, so there the display formula goes right under that line instead of replacing it. Leaving it empty puts you back on the line.

## D-073: Scratch and structure are separate panes (decided 2026-12-22)
They used to share the right column, structure above scratch. The owner wanted scratch by default and structure only when asked for, so each is its own tab now, with the whole column to itself. A new window opens on scratch.

- **Why:** the formula on the page already shows its parts, so the tree is something to look up now and then, not to have in view all the time.
- The place in the formula stays in the status bar, so you can see where you are without the pane.
- **Trade-off:** you can't see both at once.

## D-074: Polygons are clicked out corner by corner (decided 2026-12-22)
P, then a click for each corner. Clicking the first corner, Enter or a double-click closes it; Delete takes back a corner; Esc drops it. Enter before any click places a ramp. Drag a corner to reshape it.

- Corners are stored from 0 to 1 inside the usual x/y/w/h box, so moving, copying and lining up work as for any shape.
- Labels, glued lines and forces use its balance point, or the widest part at that height if that falls outside it.
- **Trade-off:** no handles to scale the whole polygon, and corners can't be added afterwards.

## D-075: Snapping a box onto a slanted line (decided 2026-12-22)
When a box is within 48 px (half an inch) of a line, an arrow or a side of a polygon that isn't level or upright, a Snap button appears beside it (or press `/`). It turns the box parallel to the line and moves it to touch, on the side it was already on. If the line is steep, whichever side of the box needs the smaller turn goes on it. Forces come along. Once it's resting, the button says Straighten.

- **Why a button:** snapping by itself would fight with putting a box near a line on purpose.
- Boxes have an `angle` for this. Only boxes turn.
- After a snap, F adds gravity straight down, then the normal, then up and down the slope.
- **Trade-off:** the box doesn't stay attached; move the line and you snap again. There's no handle to turn a box freely.

## D-076: Arrows snap square to a tilted box (decided 2026-12-24)
When you draw an arrow from a tilted box, or drag a force on one, and its tip is within 12 px of being at right angles to a side, it snaps to exactly that. While it's held there, a right-angle mark shows in the corner between arrow and box, and the side lights up. Its length goes in 8 px steps, so equal forces are easy.

- All four sides count, so forces along the slope snap too.
- Option turns it off, and Shift still means 15° steps.
- A force's tip snaps square before it sticks to a shape under it; on a ramp, the ramp is always under it. Other arrows stick first.

## D-077: A faint box around the part being typed in (decided 2026-12-24)
While the caret is inside part of a formula (under a vector's arrow, in a unit, an exponent, a bound, a fraction's half, an integrand), that part has a dotted orange outline and a light orange tint. Only the innermost part has one, and only in the formula with the keyboard. It isn't printed or exported.

- **Why:** nothing showed whether the next letter would go inside the vector or unit, or after it.
- It's drawn from the caret's place in the formula after each redraw, not by the slot tracker, so it also works in formulas typed earlier.
- **Trade-off:** an integrand isn't a separate part in the LaTeX, so it's only boxed while you fill in a new integral.

## D-078: What the first public version is (decided 2026-12-24)
Version 1.0.0, as a disk image on GitHub Releases. `docs/RELEASING.md` has the steps.

- **horse never goes online by itself.** Help ▸ Look for a New Version and Report a Problem open GitHub in your browser. **Trade-off:** nobody is told about an update; they have to look.
- **The window has a content security policy** (`tauri.conf.json`): only horse's own code runs, and it can't connect to other servers. Inline styles are allowed because the editor and MathLive need them. Web addresses are allowed for pictures only, because a picture pasted from a web page keeps its address.
- **macOS 13.3 or later**, the first with a web view that knows every feature horse's styles and code use (Safari 16.4). It has only been tried on the version it's built on.
- **If horse breaks while drawing**, it says so and offers to start again, instead of leaving an empty window.
- **Third-party licenses** are collected by `npm run notices` and shown under Help.
- **Not signed by Apple yet**: that needs a paid developer account, so the first launch takes a trip to System Settings.

## D-079: horse on Windows (decided 2027-01-01)
One code base. `src/platform.ts` says which computer it is, and the Rust files have a Windows part beside the Mac part.

- **Keys:** ⌘ is Ctrl, ⌥ is Alt. All text that names a key goes through `keyText`, written the Mac way. Full screen is F11, redo is Ctrl+Y, and Delete deletes in the barn, because that's what Windows people press.
- **The page listens for the menu's shortcuts** (`useMenuKeys.ts`), from the same table as the menu. Why: on Windows the web view has the keyboard, so the menu bar never hears them. The menu only shows them. AltGr is left alone, since it types letters on many keyboards.
- **The menu bar** has no horse or Window menu there. Options is under Tools, Exit under File and About under Help. Focus mode hides the bar, because on Windows it's part of the window.
- **PDF** comes from WebView2's own "print to PDF". Print uses the web view's print window, with the paper and margins as CSS.
- **Only one horse runs at a time.** A note opened from Explorer goes to the one already open, so two can't save over each other.
- **Names Windows can't store** (`what?`, `con`) are refused on Windows only. **Trade-off:** a Mac note with such a name can't be copied to a PC until it's renamed.
- **The installer** is per person, so it needs no administrator. It isn't signed yet, so SmartScreen warns about it.
