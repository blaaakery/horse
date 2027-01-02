// Hyperlinks: ⌘-click opens one in your browser (a plain click just puts the
// caret there, so you can still edit the link's text, as in Writer).
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { openLink } from "../app/openLink";
import { mod } from "../platform";

export const LinkClick = Extension.create({
  name: "linkClick",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("linkClick"),
        props: {
          handleClick(view, _pos, event) {
            if (!mod(event)) return false;
            const a = (event.target as HTMLElement | null)?.closest("a[href]");
            const href = a?.getAttribute("href");
            if (!a || !href || !view.dom.contains(a)) return false;
            openLink(href).catch((err: unknown) => console.warn("Could not open the link", err));
            return true;
          },
        },
      }),
    ];
  },
});
