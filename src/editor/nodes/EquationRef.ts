// "see (2)": a live reference to a numbered equation. It stores only the
// equation's `mathId`; the number shown comes from the numbering plugin, so it
// follows the equation around. ⌘-click, double-click or Enter goes there, and
// pointing at it shows the formula. Typing `@` inserts one (referenceList.ts).
import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import type { Decoration } from "@tiptap/pm/view";
import { convertLatexToMarkup } from "mathlive";
import "mathlive/static.css";
import { equationPlugin, equationsIn, refLabel } from "../equationPlugin";
import { refStates, refText, type RefState } from "../numbering";
import { referenceListPlugin } from "../referenceList";
import "./equations.css";
import { keyText, mod } from "../../platform";

const TOOLTIPS: Record<RefState["state"], string> = {
  ok: "",
  unnumbered: keyText("That equation isn't numbered now. ⌘-click to go to it, then press ⌘⇧N."),
  missing: "The equation this pointed to was deleted. Delete this, or type @ to pick another.",
};

const lookUp = (editor: Editor, node: PMNode): RefState => refStates(equationsIn(editor.state))(node.attrs.target);

/** Select the referenced equation and scroll to it. */
function jump(editor: Editor, node: PMNode): boolean {
  const ref = lookUp(editor, node);
  if (ref.state === "missing") return false;
  const { view } = editor;
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, ref.pos)).scrollIntoView());
  view.focus();
  return true;
}

/** The small picture of the formula shown while pointing at a reference. */
function showPreview(anchor: HTMLElement, editor: Editor, node: PMNode): HTMLElement | null {
  const ref = lookUp(editor, node);
  if (ref.state === "missing") return null;
  const latex = String(editor.state.doc.nodeAt(ref.pos)?.attrs.latex ?? "");
  const box = document.createElement("div");
  box.className = "eqref-preview";
  box.setAttribute("role", "tooltip");
  const formula = document.createElement("div");
  formula.className = "user-text";
  formula.innerHTML = convertLatexToMarkup(latex);
  const hint = document.createElement("div");
  hint.className = "eqref-preview__hint";
  hint.textContent = keyText("⌘-click to go there");
  box.append(formula, hint);
  document.body.append(box);
  const at = anchor.getBoundingClientRect();
  const above = at.top - box.offsetHeight - 4;
  box.style.top = `${above > 4 ? above : at.bottom + 4}px`;
  box.style.left = `${Math.max(4, Math.min(at.left, window.innerWidth - box.offsetWidth - 4))}px`;
  return box;
}

export const EquationRef = Node.create({
  name: "equationRef",
  group: "inline",
  inline: true,
  atom: true,
  // Its plugins' keys (the `@` list) come before Tab and Enter elsewhere.
  priority: 1100,

  addAttributes() {
    return {
      /** The equation's `mathId`. */
      target: { default: null, parseHTML: (el) => el.getAttribute("data-target"), renderHTML: (a) => ({ "data-target": a.target }) },
      /** Only set on a copy going to the clipboard, so other apps get the number. Never read back. */
      shown: { default: null, parseHTML: () => null, rendered: false },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="equation-ref"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "equation-ref" }), (node.attrs.shown as string | null) ?? "(?)"];
  },

  // The plain-text clipboard: the number as it reads now.
  renderText({ node }) {
    return refLabel(node);
  },

  addKeyboardShortcuts() {
    return {
      // Enter on a selected reference goes to its equation.
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        return selection instanceof NodeSelection && selection.node.type.name === this.name && jump(editor, selection.node);
      },
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    const name = this.name;
    const numberCopies = (fragment: Fragment): Fragment => {
      const out: PMNode[] = [];
      fragment.forEach((n) => {
        if (n.type.name === name) out.push(n.type.create({ ...n.attrs, shown: refText(lookUp(editor, n)) }, null, n.marks));
        else out.push(n.isLeaf ? n : n.copy(numberCopies(n.content)));
      });
      return Fragment.fromArray(out);
    };
    return [
      equationPlugin(),
      referenceListPlugin(),
      new Plugin({
        key: new PluginKey("equationRefCopy"),
        props: {
          transformCopied: (slice) => new Slice(numberCopies(slice.content), slice.openStart, slice.openEnd),
        },
      }),
    ];
  },

  addNodeView() {
    return ({ node, editor, decorations }) => {
      let current = node;
      let preview: HTMLElement | null = null;
      const dom = document.createElement("span");
      dom.className = "eq-ref";
      dom.contentEditable = "false";

      const show = (decos: readonly Decoration[]) => {
        const spec = decos.find((d) => d.spec.eqRef)?.spec as { eqRef: RefState["state"]; eqText: string } | undefined;
        const state = spec?.eqRef ?? "missing";
        dom.textContent = spec?.eqText ?? "(?)";
        dom.dataset.state = state;
        if (TOOLTIPS[state]) dom.title = TOOLTIPS[state];
        else dom.removeAttribute("title");
        dom.setAttribute("aria-label", state === "ok" ? `Equation ${dom.textContent}` : TOOLTIPS[state]);
      };
      show(decorations);

      const hide = () => {
        preview?.remove();
        preview = null;
        window.removeEventListener("scroll", hide, true);
      };
      dom.addEventListener("mouseenter", () => {
        hide();
        preview = showPreview(dom, editor, current);
        window.addEventListener("scroll", hide, true);
      });
      dom.addEventListener("mouseleave", hide);
      const go = (e: MouseEvent) => {
        e.preventDefault();
        hide();
        jump(editor, current);
      };
      dom.addEventListener("mousedown", (e) => {
        if (mod(e)) go(e);
      });
      dom.addEventListener("dblclick", go);

      return {
        dom,
        update(next, decos) {
          if (next.type !== current.type) return false;
          current = next;
          show(decos);
          return true;
        },
        stopEvent: (e) => e.type === "dblclick" || (e.type === "mousedown" && mod(e as MouseEvent)),
        ignoreMutation: () => true,
        destroy: hide,
      };
    };
  },
});
