<p align="center">
  <img src="docs/images/logo.png" width="100%" alt="horse: math as fast to type as text">
</p>

horse is a notes app for mac and windows, made for classes full of formulas. you type math the way you'd say it, `int` for an integral and `/` for a fraction, and it turns into real notation as you go. you never write latex.

graphs, diagrams and a calculator live in the same window and understand the same math.

![a page about orbits. typing "in" inside a formula offers an integral, and the scratch pane on the right works out an orbital speed.](docs/images/page.png)

**contents:** [get it](#get-it) · [typing math](#typing-math) · [equations](#equations) · [scratch](#scratch-the-calculator) · [structure and symbols](#structure-and-symbols) · [graphs](#graphs) · [diagrams](#diagrams) · [the page](#the-page) · [the barn](#the-barn) · [exporting](#exporting) · [files and privacy](#files-and-privacy) · [shortcuts](#shortcuts) · [build it yourself](#build-it-yourself)

## get it

on a mac (macos 13.3 or later):

1. download the `.dmg` from [releases](https://github.com/blaaakery/horse/releases), open it, and drag horse to applications.
2. open horse. macos will say it can't check it for malware. this is because horse isn't registered with apple yet.
3. if you're happy to go on, open **system settings ▸ privacy & security**, scroll down to security, and click **open anyway** next to horse. you do this once per download.

on windows (10 or 11):

1. download the `-setup.exe` from [releases](https://github.com/blaaakery/horse/releases) and open it. it installs just for you, so it needs no administrator password.
2. windows may say it protected your pc, because horse isn't signed. if you're happy to go on, click **more info**, then **run anyway**.

this page names keys the mac way. on windows, `⌘` is `ctrl`, `⌥` is `alt` and `⇧` is `shift`. full screen is `f11`, redo is `ctrl+y`, and `delete` deletes a note in the barn.

apple [advises against this](https://support.apple.com/en-us/102445) for apps you don't trust. if you'd rather not, you can read the code here and [build it yourself](#build-it-yourself).

## typing math

press `$` or `⌘m` anywhere in a sentence to start a formula. type `$$` on an empty line to give the formula a line of its own. then type words:

![six steps of typing an integral: w = in opens a list, t completes it, a fills the lower bound, then space moves to the upper bound, the function and the variable.](docs/images/typing.png)

the orange dotted box shows which part you're in, so you always know whether the next letter goes inside or after. **space** moves to the next box, then out of the structure, then out of the formula. **esc** leaves at once.

### what happens to each word

```mermaid
flowchart TD
    A["you type letters in a formula"] --> B{"do they spell<br/>a word it knows?"}
    B -->|"yes, and no longer word<br/>starts the same way"| C["the symbol goes in"]
    B -->|"they could still<br/>become one"| D["a list opens"]
    B -->|no| E["they stay as variables"]
    D -->|"tab or return"| C
    D -->|"keep typing"| B
    D -->|esc| E
    C -->|"⌘z"| E
    C --> F["you're in its first empty box"]
    F -->|space| G["next box, then out"]
```

so `alpha` becomes α by itself, while `in` waits, because it could be an integral or infinity.

### things you can type

| you type | you get |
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
<summary><b>every built-in word</b></summary>

| kind | words |
|---|---|
| calculus | `int` ∫, `iint` ∬, `oint` ∮, `sum` ∑, `prod` ∏, `lim`, `deriv`, `pderiv`, `partial` ∂, `nabla` ∇, `dot`, `ddot` |
| structures | `frac`, `sqrt` √, `nthroot`, `abs`, `norm`, `floor`, `ceil`, `binom`, `matrix` (2×2), `log` with a base |
| over a letter | `vec`, `hat`, `bar` |
| comparing | `neq` ≠, `leq` ≤, `geq` ≥, `approx` ≈, `equiv` ≡, `sim` ∼, `propto` ∝ |
| operators | `pm` ±, `times` ×, `div` ÷ |
| geometry | `deg` °, `angle` ∠, `triangle` △, `perp` ⊥, `parallel` ∥ |
| logic | `forall` ∀, `exists` ∃, `neg` ¬, `implies` ⇒, `iff` ⇔, `therefore` ∴, `because` ∵, `mid` ∣ |
| sets | `elem` ∈, `notin` ∉, `subset` ⊂, `subseteq` ⊆, `superset` ⊃, `cup` ∪, `cap` ∩, `emptyset` ∅ |
| number sets | `reals` ℝ, `naturals` ℕ, `zahlen` ℤ, `rationals` ℚ, `complexes` ℂ |
| arrows | `rarr` →, `larr` ←, `uarr` ↑, `darr` ↓, `mapsto` ↦ |
| physics and dots | `hbar` ℏ, `ell` ℓ, `sun` ☉, `inf` ∞, `cdots` ⋯, `ldots` … |
| greek | `alpha` α to `omega` ω by name, and capitals like `Omega` Ω |

</details>

### your own words

the math deck lists everything you can type, and you can click any of it to insert it. you can also make your own at the top: pick a word, build its formula in a normal math field, and type `?` wherever you want an empty box. it then works exactly like the built-in ones. "make a command from this formula" starts from the one you were just in.

![the math deck beside a page, with your own commands at the top, then the typing rules and every structure.](docs/images/commands.png)

### writing a lot of math

- **math lock** (the Σ button) keeps you in math. return then starts the next formula on the line below. this suits a long derivation.
- **⌘↵** copies the formula you're in to a new line below, ready for the next step.
- **⌘↑** selects the structure around the caret. press it again to select the one around that.

## equations

**numbers.** press `⌘⇧n` in a display formula, or click at its right margin, to number it. numbers are counted from the top, so they stay right when you add, move or delete an equation.

**references.** type `@` in your text and pick an equation. if its number changes, so does the reference. ⌘-click it to jump there.

![typing @ in a sentence lists the equations on the page, each with its number.](docs/images/reference.png)

**in and out.** pasting text with `$x^2$` in it gives you a real formula, and prices like $5 stay text. math ▸ copy as latex and copy as image take a formula somewhere else.

## scratch, the calculator

the pane beside the page is a calculator that types like the page. press return to work a line out. a dim answer shows while you type if the line already makes sense.

![the scratch pane: g and r are set with units, the escape speed comes out as 2372.3 m/s, a function is defined and used, and sin x is plotted.](docs/images/scratch.png)

| type | to |
|---|---|
| `r = 6.4e6` | keep a value for the lines below |
| `f(x) = x2` | define a function |
| `ans` | use the last answer |
| `9.8 unit m/s2` | work with units |
| `in unit km/s` at the end | convert the answer |
| `plot` and then a formula | draw it, with a button to put the graph on the page |

it also does sums, integrals and derivatives. changing a line works out everything below it again. **⌘↵** puts a line on the page and **⌥↵** copies its answer.

scratch would rather refuse than be wrong. `tan 90°`, adding metres to seconds, or an integral it can't settle gets an explanation, not a number. nothing in scratch is saved with your horse.

## structure and symbols

**structure** draws the formula you're in as a tree and marks where you are. click a row to select that part. underneath, it lists the letters you haven't explained yet.

![the structure pane shows an integral as a tree, with "you are here" next to the power in the denominator.](docs/images/structure.png)

**symbols** is where you explain them. give a letter a meaning, a value and a unit, or add one of 30 constants with a click. they're saved with the horse.

![the symbols deck, with the gravitational constant and the solar mass added.](docs/images/symbols.png)

## graphs

put the caret in a formula and choose insert ▸ graph. the graph stays linked to the formula: change one and the other follows.

![a graph of a wave packet under its formula. the letter a has a slider, and the panel on the right sets the axes.](docs/images/graph.png)

- **sliders.** every letter that isn't an axis gets one. press ▶ to sweep through its values.
- **moving around.** click the graph, then drag to pan, and pinch or ⌘-scroll to zoom. `0` fits everything back in.
- **reading values.** point at a curve and it snaps to zeros, peaks and crossings.
- **axes.** set the ranges, name them, use the same scale on both, or count in π.

| expression | what it draws |
|---|---|
| `y = x²` or `f(x) = x²` | a curve |
| `x = 3` | a vertical line |
| `(2, 3)` | a point |
| `(cos t, sin t)` | a path that follows t |
| `r = 1 + cos θ` | a polar curve |
| `y > x` | a shaded region |
| `y = x², 0 < x < 5` | part of a curve |

one graph can hold several expressions, with a legend.

## diagrams

insert ▸ diagram opens a drawing space right on the page, made for physics sketches. labels take math, and one letter picks each tool.

![a box resting on a ramp with its weight mg, the normal force n and friction f.](docs/images/diagram.png)

| key | tool | key | tool |
|---|---|---|---|
| `r` | box | `l` | line |
| `o` | ellipse | `a` | arrow |
| `p` | polygon, corner by corner | `c` | curved arrow |
| `t` | text | `d` | dot |
| `f` | a force on the selected shape | `/` | snap a box onto a slope |

- **free-body diagrams.** select a shape and press `f`. type the force's name, then tab for the next one. forces move with their shape.
- **boxes on slopes.** put a box near a slanted line and press snap. it turns to lie on the line, touching it.
- **square forces.** near a right angle to a tilted box, an arrow snaps to it and shows a right-angle mark while it's held. hold `⌥` to turn snapping off.
- **glue.** an arrow drawn from one shape to another stays attached when you move either.
- **labels.** press return on a shape to name it. `F_g` becomes math by itself, and `$` starts any other formula.

## the page

around the math is a full word processor: headings and paragraph styles, fonts, sizes, colors and highlights, lists and checklists, tables, pictures, links, comments, page breaks, find and replace, spelling, and letter or a4 pages.

the buttons at the right edge choose what the side column shows:

| tab | what it's for |
|---|---|
| scratch | working things out |
| structure | the formula you're in, as a tree |
| navigator | jumping between headings, equations, graphs and diagrams, and searching inside equations |
| math | every word you can type, and your own |
| symbols | what each letter means, and constants |
| styles | paragraph styles |
| properties | everything about the text, page or graph you've selected |

**templates** (`⌥⌘n`) start you off with class notes, a problem set, a derivation, a lab report, a study plan, or a formula sheet for astronomy, earth science, mechanics or calculus. any horse of yours can become a template too.

![the template picker, showing a small page for each one.](docs/images/templates.png)

**focus mode** (`⌃⌘f`) hides everything but the page and dims what you've already written. it counts the words you write in the session, and there's a timer if you want one. it never makes a sound.

![focus mode: only the page is left, and everything above the current line is dimmed.](docs/images/focus.png)

everything is dark by default. view ▸ appearance has a light theme.

![the same page in the light theme.](docs/images/light.png)

## the barn

`⇧⌘o` opens the barn, where all your horses live in stalls. each horse shows a small picture of its first page.

![the barn: the last horse to go back to, five stalls and two loose horses.](docs/images/barn.png)

just start typing to search every stall. it looks inside the horses as well as at their names. return takes you back to your last horse, with the caret where you left it. drag a horse onto a stall to move it. you can also put a stall inside a stall.

## exporting

exporting never changes the original.

| | formulas | graphs | diagrams |
|---|---|---|---|
| **pdf** | as on the page | as on the page | as on the page |
| **word** | equations you can edit in word | pictures | pictures |
| **latex** | latex | a comment saying what's plotted | tikz you can edit |
| **markdown** | latex between `$` signs | a line saying what's there | a line saying what's there |

## files and privacy

### what's in a horse

a `.horse` file is an ordinary zip of readable json, so your work can outlive the app. they're kept in the `horse` folder in your documents, where finder and time machine treat them like any other file. if your documents folder is in icloud drive, they sync too.

```mermaid
flowchart LR
    subgraph window["the window"]
        page["the page<br/>text, formulas, graphs, diagrams"]
        symbols["symbols"]
        scratch["scratch"]
    end
    scratch -->|"⌘↵"| page
    page --> file[(".horse file")]
    symbols --> file
    page --> out["pdf · word · latex · markdown"]
```

### how saving works

it saves two seconds after you stop typing. it never writes over your horse directly:

```mermaid
flowchart LR
    A["you stop typing"] --> B{"did something else<br/>change the file?"}
    B -->|no| C["write a new file beside it"]
    C --> D["swap it in,<br/>all at once"]
    B -->|yes| E["leave it alone, and save<br/>yours as a kept copy"]
```

if your mac loses power halfway through, you have either the old horse or the new one, never half of each. deleting one in the barn moves it to the trash (the recycle bin on windows).

### what it sends

nothing. there's no account, no tracking and no server, and it doesn't check for updates. help ▸ look for a new version opens the releases page in your browser.

two things can reach the internet: links you click, which open in your browser, and a picture you pasted from a web page, which loads from that page. use insert ▸ image to keep the picture in the horse instead.

## shortcuts

| keys | |
|---|---|
| `$` or `⌘m` | start a formula |
| `$$` on an empty line | a formula on its own line |
| `space`, `⇧space` | next box, previous box |
| `esc` | leave the formula |
| `⌘z` right after a symbol appears | get your letters back |
| `⌘↵` | copy the formula to a new line |
| `⌘↑` | select outward |
| `⌘⇧n` | number an equation |
| `@` | point at an equation |
| `⇧⌘c` | copy as latex |
| `⇧⌘o` | the barn |
| `⌥⌘n` | new from template |
| `⌃⌘f` | focus mode |

help ▸ keyboard shortcuts has the rest, and help ▸ horse help explains each part of the app.

## build it yourself

you need node.js and rust (`brew install node rustup && rustup default stable`), and xcode's command line tools (`xcode-select --install`).

```
npm install
npm run app         # build horse and put it in /Applications
```

for working on it:

```
npm run tauri dev   # run it with live changes
npm test            # unit tests
npm run test:e2e    # browser tests (once: npx playwright install chromium)
npm run lint
npm run dmg         # make the disk image people download (on windows: npx tauri build)
```

it's a [tauri](https://tauri.app) app: a small rust part handles files, printing and the clipboard, and the rest is typescript and react. the page is built on [tiptap](https://tiptap.dev) and the formulas on [mathlive](https://mathlive.io). the [docs](docs) explain [what it's for](docs/PRODUCT.md), [how it fits together](docs/ARCHITECTURE.md), [exactly how typing math behaves](docs/MATH_INPUT.md), [why things are the way they are](docs/DECISIONS.md) and [how to release a version](docs/RELEASING.md).

## if something's wrong

help ▸ report a problem opens [issues](https://github.com/blaaakery/horse/issues). they're public, so leave out anything private.

horse is built on other people's open-source work. the [third-party notices](THIRD-PARTY-NOTICES.txt) list all of it.
