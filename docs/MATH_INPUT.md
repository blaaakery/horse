# Math input spec

This is the most important part of horse. Every rule here should have a test.

## Entering and leaving Math Mode
| Action | Result |
|---|---|
| Type `$` in Text Mode | Creates an empty inline math field at the cursor and enters Math Mode. The `$` itself is not inserted. |
| Type `$` twice (`$$`) at the start of an empty paragraph | Converts the paragraph to a display math block (D-017). The second `$` has to come right after the first, before anything else is typed. After text, `$$` stays inline. |
| ⌘M | Toggles the mode. In Text Mode it creates an inline math field; in Math Mode it leaves the field, putting the cursor right after it. |
| Esc or Enter in Math Mode (no suggestion open) | Leaves the field; the cursor goes after it. With a suggestion open, Enter inserts the command instead. |
| → at the end of the field, or ← at the start | Leaves the field in that direction. |
| Letters typed right after `$`, `$$` or ⌘M | Go into the formula, however fast you type (D-034). |
| `\$` in Text Mode | Inserts a literal dollar sign. |
| Backspace into a math field from the right | Selects it first; a second Backspace deletes it. |

## Typing in Math Mode
- Single letters are italic variables: `x`, `M`.
- Digits and operators are upright.
- Spaces are optional and never needed for layout.
- Function names are upright automatically: `sin cos tan log ln exp lim max min`.
- `*` shows as `·`, and `<=` `>=` `!=` become `≤ ≥ ≠`. All replacements come from `replacements` in `spec/commands.json`; ⌘Z right after one gives back the typed characters.

## Autocomplete
1. While letters are typed, the current run of letters is matched against `spec/commands.json` triggers by prefix.
2. When at least one command matches **and** the run is at least 2 letters, a suggestion list appears under the run. The best match is selected. Rank exact matches first, then by `priority` in the JSON, then alphabetically.
3. While the list is open, the raw letters show with field shading, so it's clear they haven't become anything yet.
4. Keys while the list is open:
   - **Tab** or **Enter**: insert the selected command's structure.
   - **↑ / ↓**: change the selection.
   - **Esc**: close the list and **keep the letters as variables**. A variable named `int` must stay possible.
   - Any non-letter: close the list and keep the letters.
5. **Exact-match auto-insert (D-009):** any trigger inserts as soon as its whole word is typed and no longer trigger starts with it, because there is nothing left to choose. Example: `alpha` becomes α and `int` becomes ∫ right away, but `in` shows the list (∫, ∞) and waits. **⌘Z right after an auto-insert** brings the letters back as plain variables, so a variable named `int` still works (D-006).

## Structures and slots
- An inserted structure has **slots** (empty placeholders drawn as dashed boxes).
- The cursor goes to the first slot (`slotOrder` in the JSON).
- **Space** goes to the next slot and **Shift-Space** to the previous one (D-010). Tab and Shift-Tab do the same.
- **Space from the last slot** leaves the structure, with the cursor right after it.
- Space inside something nested in a slot (an exponent, a `/` fraction) leaves that first, one level at a time. In `GMm/r^2` inside an integral: Space leaves the exponent, then the fraction, then goes to the next slot. So `x^2` Space `+1` gives x²+1.
- Outside any slot, Space in the *middle* of a formula only separates words (at the very end it leaves the formula, see below). Greek names and commands need no Space: `rtheta` is rθ.
- **Space at the very end of the formula** (outside any slot) leaves it: back to Text Mode with the cursor right after the formula, and no space is typed (D-011). So `$` `pir^2` Space Space `,` gives "πr²," and one more Space starts the next word. Space in the middle of a formula still only separates words.
- A Greek name at the end of a word becomes its letter, so no space is needed: `rtheta` → rθ, `dphi` → dφ. It waits while the end could still become a longer name (`xepsi` waits for `epsilon`). Letters typed fast enough to arrive together work too: `pir` → πr.
- The slot or part you're in has a faint orange dotted box around it, so you can see whether the next letter goes inside or after (D-077). Nested parts: only the innermost.
- Empty slots are allowed when leaving. For example, an integral with empty bounds is an indefinite integral.
- Empty slots render as faint boxes on screen and nothing in exports.

**Display math** (D-017): a formula alone on a centered line. Everything in Math Mode works the same inside it. Leaving it puts the caret on the line **below** (Esc, Space at the end, → or ↓ at the end), or on the line **above** (← or ↑ at the start, or Backspace at the start). If there's no line there, an empty one is made. Backspace in an empty display formula turns it back into a normal paragraph. From a line above or below, ↓ / ↑ (or → / ←) walk into the formula.

**Equation numbers** (D-041): ⌘⇧N (Math ▸ Number This Equation), in the formula or with it selected, or a click at its right margin, turns the number on or off.

**A derivation, line by line** (D-031): ⌘↵ in a formula makes a display formula below it that starts as a copy of this one, without a number.

**Selecting outward:** ⌘↑ selects the structure the caret is in; pressed again, the one around it, up to the whole formula. It works on the page and in scratch.

**Hopping over a formula** (D-016): **↓** leaves a formula to its end and **↑** to its start, when there's nothing lower or higher left inside it. In a fraction, ↓ goes from the numerator to the denominator first, and the next ↓ leaves. Together with → entering a formula from before it, that's the quick way from before a formula to after it.

**Units and words: `unit` or `text`** (D-015). Both open a group whose contents are typed upright, not italic, but still inside the formula, so fractions and exponents work: `g=9.8unit m/s2` gives g = 9.8 m/s². (No Space before `unit`: a Space right at the end of the formula would leave it.) The group is separate from what's before it, so `/` only takes the unit (9.8 · m/s², not 9.8m over s²). The digit-exponent shortcut works in it (`s2` is s²). Space leaves the group like any slot, and what you type after it is normal math again. The bracket around the group is invisible.

**A digit right after a variable is its exponent** (D-013): `x2` → x², `x12` → x¹² (more digits stay in the exponent, and the next key that isn't a digit closes it: `x2+1` is x²+1 with no Space). A digit before a variable is just a number: `2x` stays 2x. This applies after a single letter or a Greek letter (`theta2` → θ²). It does not apply after a number, a bracket, a function name (`sin2` stays sin 2), or anything else, and `_` still makes a subscript (`x_1`). An exponent typed with `^` is different: it stays open until Space or →, because you may be writing something longer (`x^2n`).

**A command word right after other letters works without a space** (D-014): `2xint` gives 2x then ∫, and `xsum` gives x then ∑. Only for command words of 3+ letters that nothing longer starts with (so `int`, `sum`, `frac`, `sqrt`; not `in`, which still waits, and not two-letter words like `pm`). If the letters on the way spelled a Greek name (`x`, `i` is `xi`, which becomes ξ), the next letters take it back as soon as they complete a command: ξ, `n`, `t` becomes x, ∫.

A **backslash is ignored** in Math Mode. horse has no LaTeX typing, and MathLive's raw-LaTeX mode pasted `\int_{...}` in as text.

**Keys never outrun the typing.** If a key (Tab, Space…) arrives before the last letters have been turned into a symbol, the letters are handled first: a fast `int` Tab inserts ∫ and then moves to its first bound; it never jumps out of the formula.

**Backspace at the very start of a formula** (cursor before everything, or a formula you just opened with `$`) leaves Math Mode (D-012): an empty formula is removed, otherwise the cursor goes just before the formula and the formula stays.

In Text Mode, Tab never jumps into a formula: in a list it indents the item (Shift-Tab outdents), anywhere else it types a tab, like Writer.

The **Σ Math Lock** toolbar button is the math lock (below). ⌘M is the one-formula toggle.

## Keeping Math Mode on (the math lock, D-030)
Clicking the **Σ Math Lock** toolbar button (or Math ▸ Math Lock, or the button on the Full Screen bar) turns the lock on. The button stays pressed, and math stays on until you click it again. It's for writing many formulas in a row, like the steps of a derivation, without pressing ⌘M before each one.

| Action, with the lock on | Result |
|---|---|
| Click the button | On an empty line, starts a display formula there; anywhere else, an inline formula at the caret. Already in a formula: just stays. |
| **Enter** (no suggestion open) | Starts a new display formula on the line below. Each line is its own formula, so only the line you're editing is shaded. On an empty formula, Enter does nothing. |
| **Space** at the end of a formula | Stays in the formula (it separates words, as in the middle). Space inside a slot still moves to the next slot. |
| **↓ / →** at the end, **↑ / ←** at the start | If the line below (above) is a display formula, goes into it: to its start going down, to its end going up. Otherwise leaves as usual. |
| **Backspace** at the start | If the line above is a display formula, goes to its end; an empty formula is removed on the way. Otherwise as usual (D-012). |
| Typing in text (after Esc, or a click in text) | The key starts a formula, as with the button: a display formula on an empty line, an inline one elsewhere. Spaces stay text. |
| **Esc** | Leaves the formula as usual. The lock stays on, so the next key starts a new formula. |
| **⌘M** | Leaves the formula and turns the lock off: ⌘M always gets you back to text. |
| Click the button again | Turns the lock off and leaves the formula. |

Note: the mockups' suggestion list shows a separate "Definite integral" entry. That was merged into `int`, whose bounds are optional.

## Special keys
| Typed | Result |
|---|---|
| `/` | Fraction. If there's a term right before the cursor (a number, variable, or bracketed group), it becomes the numerator and the cursor goes to the denominator. Otherwise both slots are empty and the cursor starts in the numerator. |
| `^` | Superscript slot on the previous term. |
| `_` | Subscript slot on the previous term. |
| `(`, `[`, `{` | Inserts the matching pair, which grows with its contents. |
| `\|` | Opens an absolute value; typed again inside one, steps out of it: `\|x2\|+1` is \|x²\|+1 (D-066). |
| `ee` | ×10 with a slot for the power. |
| `->` | → |

## References and pasting
| Action | Result |
|---|---|
| `@` at the start of a word | Lists the display equations; type a number, letters or a word like `integral` to narrow it (D-042). |
| ↑ ↓, Tab / Enter, Esc | Choose, insert the reference, or keep the `@` as text. A space also closes the list. |
| ⌘-click, double-click, or Enter on a selected reference | Goes to the equation. |
| Pasting text with `$…$`, `$$…$$`, `\(…\)` or `\[…\]` | Formulas. Money stays text (D-045). |

## Your own commands (D-059)
Commands made in the Math deck follow every autocomplete rule above and rank above the built-in ones. Empty boxes are slots, visited left to right. A code is two or more letters and not already taken. In the command form only, `?` makes an empty box.

## The scratch pane (D-038 to D-040)
Typing is the same as on the page, except:
- `e` right after a number, then digits, means ×10ⁿ (`6.674e-11`). No automatic exponent there or right after `plot`.
- Enter works the line out. ↑ / ↓, and ← / → past an edge, move between lines. Backspace on an empty line removes it.
- ⌘↵ puts the line on the page, ⌥↵ copies the answer, and Esc or ⌘M goes back to the page.

## In a diagram label (D-053)
`$` opens a formula with the same rules as the page. Space at the end, Esc or `$` returns to text. A plain word with `_` or `^` (`F_g`, `v^2`) becomes math without `$`.

## Test cases (start here)
1. `$` `T` `^` `2` → `T²` in an inline field, in Math Mode.
2. `int` → ∫ with the lower-bound slot focused (no Tab needed); Space → upper; Space → integrand; Space → differential; Space → cursor after the structure.
3. `int` + ⌘Z → the letters `i n t` as three italic variables; nothing re-inserts. (`in` + Esc closes the list and keeps `i n`.)
4. `alpha` → α immediately (auto), with no list shown.
5. `GMm/r^2` → a fraction GMm over r², with the cursor in the exponent.
6. ⌘M in Math Mode → Text Mode, cursor after the field, toolbar button unpressed, status bar says "Text Mode".
7. `sin` → upright "sin", not italic s·i·n.
