<p align="center">
  <img src="docs/images/logo.png" width="100%" alt="horse: math as fast to type as text">
</p>

horse is a notes app for the Mac, made for classes full of formulas. You type math the way you'd say it, `int` for an integral and `/` for a fraction, and it turns into real notation as you go. You never write LaTeX. Graphs, diagrams and a calculator live in the same window as your notes and understand the same math.

![A note about orbits. Typing "in" inside a formula offers an integral, and the scratch pane on the right works out an orbital speed.](docs/images/page.png)

**Contents:** [Get it](#get-it) · [Typing math](#typing-math) · [Equations](#equations) · [Scratch](#scratch-the-calculator) · [Structure and symbols](#structure-and-symbols) · [Graphs](#graphs) · [Diagrams](#diagrams) · [The page](#the-page) · [The barn](#the-barn) · [Exporting](#exporting) · [Files and privacy](#files-and-privacy) · [Shortcuts](#shortcuts) · [Build it yourself](#build-it-yourself)

## Get it

horse needs macOS 13.3 or later.

1. Download the `.dmg` from [Releases](https://github.com/blaaakery/horse/releases), open it, and drag horse to Applications.
2. Open horse. macOS will say it can't check it for malware, because horse isn't registered with Apple yet.
3. If you're happy to go on, open **System Settings ▸ Privacy & Security**, scroll down to Security, and click **Open Anyway** next to horse. You do this once per download.

Apple [advises against this](https://support.apple.com/en-us/102445) for apps you don't trust. If you'd rather not, you can read the code here and [build it yourself](#build-it-yourself).

## Typing math

Press `$` or `⌘M` anywhere in a sentence to start a formula. Type `$$` on an empty line to give the formula a line of its own. Then type words:

![Six steps of typing an integral: W = in opens a list, t completes it, a fills the lower bound, then space moves to the upper bound, the function and the variable.](docs/images/typing.png)

The orange dotted box shows which part you're in, so you always know whether the next letter goes inside or after. **Space** moves to the next box, then out of the structure, then out of the formula. **Esc** leaves at once.

### What happens to each word

```mermaid
flowchart TD
    A["You type letters in a formula"] --> B{"Do they spell<br/>a word horse knows?"}
    B -->|"Yes, and no longer word<br/>starts the same way"| C["The symbol goes in"]
    B -->|"They could still<br/>become one"| D["A list opens"]
    B -->|No| E["They stay as variables"]
    D -->|"Tab or Return"| C
    D -->|"Keep typing"| B
    D -->|Esc| E
    C -->|"⌘Z"| E
    C --> F["You're in its first empty box"]
    F -->|Space| G["Next box, then out"]
```

So `alpha` becomes α by itself, while `in` waits, because it could be an integral or infinity.

### Things you can type

| You type | You get |
|---|---|
| `/` | a fraction, with whatever came before it on top |
| `x2` | x², because a digit after a letter is its power |
| `^` and `_` | a power or a subscript of any length |
| `(` `[` `{` and `\|` | matching brackets that grow with what's inside |
| `ee` | ×10 to a power |
| `<=` `>=` `!=` `~=` `->` `*` | ≤ ≥ ≠ ≈ → · |
| `unit` or `text` | upright letters, as in 9.8 m/s² |
| `sin`, `log`, `max` and other functions | upright names |

<details>
<summary><b>Every built-in word</b></summary>

| Kind | Words |
|---|---|
| Calculus | `int` ∫, `iint` ∬, `oint` ∮, `sum` ∑, `prod` ∏, `lim`, `deriv`, `pderiv`, `partial` ∂, `nabla` ∇, `dot`, `ddot` |
| Structures | `frac`, `sqrt` √, `nthroot`, `abs`, `norm`, `floor`, `ceil`, `binom`, `matrix` (2×2), `log` with a base |
| Over a letter | `vec`, `hat`, `bar` |
| Comparing | `neq` ≠, `leq` ≤, `geq` ≥, `approx` ≈, `equiv` ≡, `sim` ∼, `propto` ∝ |
| Operators | `pm` ±, `times` ×, `div` ÷ |
| Geometry | `deg` °, `angle` ∠, `triangle` △, `perp` ⊥, `parallel` ∥ |
| Logic | `forall` ∀, `exists` ∃, `neg` ¬, `implies` ⇒, `iff` ⇔, `therefore` ∴, `because` ∵, `mid` ∣ |
| Sets | `elem` ∈, `notin` ∉, `subset` ⊂, `subseteq` ⊆, `superset` ⊃, `cup` ∪, `cap` ∩, `emptyset` ∅ |
| Number sets | `reals` ℝ, `naturals` ℕ, `zahlen` ℤ, `rationals` ℚ, `complexes` ℂ |
| Arrows | `rarr` →, `larr` ←, `uarr` ↑, `darr` ↓, `mapsto` ↦ |
| Physics and dots | `hbar` ℏ, `ell` ℓ, `sun` ☉, `inf` ∞, `cdots` ⋯, `ldots` … |
| Greek | `alpha` α to `omega` ω by name, and capitals like `Omega` Ω |

</details>

### Your own words

The Math deck lists everything you can type, and you can click any of it to insert it. At the top are your own commands: pick a word, build its formula in a normal math field, and type `?` wherever you want an empty box. Your word then works exactly like the built-in ones. "Make a command from this formula" starts from the one you were just in.

![The Math deck beside a note, with your own commands at the top, then the typing rules and every structure.](docs/images/commands.png)

### Writing a lot of math

- **Math lock** (the Σ button) keeps you in math. Return then starts the next formula on the line below, which suits a long derivation.
- **⌘↵** copies the formula you're in to a new line below, ready for the next step.
- **⌘↑** selects the structure around the caret. Press it again to select the one around that.

## Equations

**Numbers.** Press `⌘⇧N` in a display formula, or click at its right margin, to number it. Numbers are counted from the top, so they stay right when you add, move or delete an equation.

**References.** Type `@` in your text and pick an equation. If its number changes, so does the reference. ⌘-click it to jump there.

![Typing @ in a sentence lists the note's equations, each with its number.](docs/images/reference.png)

**In and out.** Pasting text with `$x^2$` in it gives you a real formula, and prices like $5 stay text. Math ▸ Copy as LaTeX and Copy as Image take a formula somewhere else.

## Scratch, the calculator

The pane beside the page is a calculator that types like the page. Press Return to work a line out. A dim answer shows while you type if the line already makes sense.

![The scratch pane: g and r are set with units, the escape speed comes out as 2372.3 m/s, a function is defined and used, and sin x is plotted.](docs/images/scratch.png)

| Type | To |
|---|---|
| `r = 6.4e6` | keep a value for the lines below |
| `f(x) = x2` | define a function |
| `ans` | use the last answer |
| `9.8 unit m/s2` | work with units |
| `in unit km/s` at the end | convert the answer |
| `plot` and then a formula | draw it, with a button to put the graph on the page |

It also does sums, integrals and derivatives. Changing a line works out everything below it again. **⌘↵** puts a line on the page and **⌥↵** copies its answer.

Scratch would rather refuse than be wrong. `tan 90°`, adding metres to seconds, or an integral it can't settle gets an explanation, not a number. Nothing in scratch is saved with your note.

## Structure and symbols

**Structure** draws the formula you're in as a tree and marks where you are. Click a row to select that part. Underneath, it lists the letters your note hasn't explained yet.

![The structure pane shows an integral as a tree, with "you are here" next to the power in the denominator.](docs/images/structure.png)

**Symbols** is where you explain them. Give a letter a meaning, a value and a unit, or add one of 30 constants with a click. These are saved with the note.

![The symbols deck, with the gravitational constant and the solar mass added to the note.](docs/images/symbols.png)

## Graphs

Put the caret in a formula and choose Insert ▸ Graph. The graph stays linked to the formula: change one and the other follows.

![A graph of a wave packet under its formula. The letter a has a slider, and the panel on the right sets the axes.](docs/images/graph.png)

- **Sliders.** Every letter that isn't an axis gets one. Press ▶ to sweep through its values.
- **Moving around.** Click the graph, then drag to pan, and pinch or ⌘-scroll to zoom. `0` fits everything back in.
- **Reading values.** Point at a curve and it snaps to zeros, peaks and crossings.
- **Axes.** Set the ranges, name them, use the same scale on both, or count in π.

| Expression | What it draws |
|---|---|
| `y = x²` or `f(x) = x²` | a curve |
| `x = 3` | a vertical line |
| `(2, 3)` | a point |
| `(cos t, sin t)` | a path that follows t |
| `r = 1 + cos θ` | a polar curve |
| `y > x` | a shaded region |
| `y = x², 0 < x < 5` | part of a curve |

One graph can hold several expressions, with a legend.

## Diagrams

Insert ▸ Diagram opens a drawing space right on the page, made for the sketches in a physics notebook. Labels take math, and one letter picks each tool.

![A box resting on a ramp with its weight mg, the normal force N and friction f.](docs/images/diagram.png)

| Key | Tool | Key | Tool |
|---|---|---|---|
| `R` | box | `L` | line |
| `O` | ellipse | `A` | arrow |
| `P` | polygon, corner by corner | `C` | curved arrow |
| `T` | text | `D` | dot |
| `F` | a force on the selected shape | `/` | snap a box onto a slope |

- **Free-body diagrams.** Select a shape and press `F`. Type the force's name, then Tab for the next one. Forces move with their shape.
- **Boxes on slopes.** Put a box near a slanted line and press Snap. It turns to lie on the line, touching it.
- **Square forces.** Near a right angle to a tilted box, an arrow snaps to it and shows a right-angle mark while it's held. Hold `⌥` to turn snapping off.
- **Glue.** An arrow drawn from one shape to another stays attached when you move either.
- **Labels.** Press Return on a shape to name it. `F_g` becomes math by itself, and `$` starts any other formula.

## The page

Around the math is a full word processor: headings and paragraph styles, fonts, sizes, colors and highlights, lists and checklists, tables, pictures, links, comments, page breaks, find and replace, spelling, and US Letter or A4 pages.

The buttons at the right edge choose what the side column shows:

| Tab | What it's for |
|---|---|
| Scratch | working things out |
| Structure | the formula you're in, as a tree |
| Navigator | jumping between headings, equations, graphs and diagrams, and searching inside equations |
| Math | every word you can type, and your own |
| Symbols | what each letter means, and constants |
| Styles | paragraph styles |
| Properties | everything about the text, page or graph you've selected |

**Templates** (`⌥⌘N`) start a note from class notes, a problem set, a derivation, a lab report, a study plan, or a formula sheet for astronomy, earth science, mechanics or calculus. Any note of yours can become one.

![The template picker, showing a small page for each one.](docs/images/templates.png)

**Focus mode** (`⌃⌘F`) hides everything but the page and dims what you've already written. It counts the words you write in the session, and there's a timer if you want one. It never makes a sound.

![Focus mode: only the page is left, and everything above the current line is dimmed.](docs/images/focus.png)

horse is dark by default. View ▸ Appearance has a light theme.

![The same note in the light theme.](docs/images/light.png)

## The barn

Notes are called horses, folders are stalls, and `⇧⌘O` opens the barn where they all live. Each one shows a small picture of its first page.

![The barn: the last note to go back to, five stalls and two loose notes.](docs/images/barn.png)

Just start typing to search every stall, inside the notes as well as their names. Return takes you back to your last note, with the caret where you left it. Drag a note onto a stall to move it. You can put a stall inside a stall, but horse has opinions about that.

## Exporting

Your note never changes when you export it.

| | Formulas | Graphs | Diagrams |
|---|---|---|---|
| **PDF** | as on the page | as on the page | as on the page |
| **Word** | equations you can edit in Word | pictures | pictures |
| **LaTeX** | LaTeX | a comment saying what's plotted | TikZ you can edit |
| **Markdown** | LaTeX between `$` signs | a line saying what's there | a line saying what's there |

## Files and privacy

### What's in a note

A `.horse` file is an ordinary zip of readable JSON, so your notes can outlive the app. They sit in `Documents/horse`, where Finder and Time Machine treat them like any other file. If your Documents folder is in iCloud Drive, they sync too.

```mermaid
flowchart LR
    subgraph window["The horse window"]
        page["The page<br/>text, formulas, graphs, diagrams"]
        symbols["Symbols"]
        scratch["Scratch"]
    end
    scratch -->|"⌘↵"| page
    page --> file[(".horse file")]
    symbols --> file
    page --> out["PDF · Word · LaTeX · Markdown"]
```

### How saving works

horse saves two seconds after you stop typing. It never writes over your note directly:

```mermaid
flowchart LR
    A["You stop typing"] --> B{"Did something else<br/>change the file?"}
    B -->|No| C["Write a new file beside it"]
    C --> D["Swap it in,<br/>all at once"]
    B -->|Yes| E["Leave it alone, and save<br/>yours as a kept copy"]
```

If your Mac loses power halfway through, you still have either the old note or the new one, never half of each. Deleting a note in the barn moves it to the Trash.

### What horse sends

Nothing. There's no account, no tracking and no server, and horse doesn't check for updates. Help ▸ Look for a New Version opens the Releases page in your browser.

Two things can reach the internet: links you click, which open in your browser, and a picture you pasted from a web page, which loads from that page. Use Insert ▸ Image to keep the picture in the note instead.

## Shortcuts

| Keys | |
|---|---|
| `$` or `⌘M` | start a formula |
| `$$` on an empty line | a formula on its own line |
| `Space`, `⇧Space` | next box, previous box |
| `Esc` | leave the formula |
| `⌘Z` right after a symbol appears | get your letters back |
| `⌘↵` | copy the formula to a new line |
| `⌘↑` | select outward |
| `⌘⇧N` | number an equation |
| `@` | point at an equation |
| `⇧⌘C` | copy as LaTeX |
| `⇧⌘O` | the barn |
| `⌥⌘N` | new from template |
| `⌃⌘F` | focus mode |

Help ▸ Keyboard Shortcuts has the rest, and Help ▸ horse Help explains each part of the app.

## Build it yourself

You need Node.js and Rust (`brew install node rustup && rustup default stable`), and Xcode's command line tools (`xcode-select --install`).

```
npm install
npm run app         # build horse and put it in /Applications
```

For working on it:

```
npm run tauri dev   # run it with live changes
npm test            # unit tests
npm run test:e2e    # browser tests (once: npx playwright install chromium)
npm run lint
npm run dmg         # make the disk image people download
```

horse is a [Tauri](https://tauri.app) app: a small Rust part handles files, printing and the clipboard, and the rest is TypeScript and React. The page is built on [TipTap](https://tiptap.dev) and the formulas on [MathLive](https://mathlive.io). The [docs](docs) explain [what it's for](docs/PRODUCT.md), [how it fits together](docs/ARCHITECTURE.md), [exactly how typing math behaves](docs/MATH_INPUT.md), [why things are the way they are](docs/DECISIONS.md) and [how to release a version](docs/RELEASING.md).

## If something's wrong

Help ▸ Report a Problem opens [Issues](https://github.com/blaaakery/horse/issues). They're public, so leave out anything private.

horse is built on other people's open-source work. [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) lists all of it.
