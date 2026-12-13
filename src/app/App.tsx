import { useCallback, useEffect, useState } from "react";
import { EditorContent } from "@tiptap/react";
import { useDocumentStats } from "../editor/useDocumentStats";
import { useMathMode } from "../editor/useMathMode";
import { useNoteEditor } from "../editor/useNoteEditor";
import { useOutline } from "../editor/useOutline";
import { useTheme } from "../theme/useTheme";
import { BrandBar } from "../ui/BrandBar";
import { FormattingToolbar } from "../ui/FormattingToolbar";
import { Page } from "../ui/Page";
import type { JumpTarget } from "../ui/Navigator";
import { Sidebar, type DeckId } from "../ui/Sidebar";
import { StartCenter } from "../ui/StartCenter";
import { StatusBar } from "../ui/StatusBar";
import { inTauri } from "./inTauri";
import { loadSidebarPrefs, saveSidebarPrefs } from "./sidebarPrefs";
import type { AppCommandId } from "./menuSpec";
import { useAppMenu } from "./useAppMenu";
import { useDocument } from "./useDocument";
import "../ui/Note.css";
import "./App.css";

export function App() {
  const { theme, setTheme } = useTheme();
  const editor = useNoteEditor();
  const stats = useDocumentStats(editor);
  const mode = useMathMode(editor);
  const outline = useOutline(editor);
  const note = useDocument(editor);
  // The Start Center opens with the app. (In a plain browser it's off unless
  // you add ?start to the address, so the editor tests start on the page.)
  const [startOpen, setStartOpen] = useState(() => inTauri() || new URLSearchParams(location.search).has("start"));
  // The sidebar is open at first, like Writer, and then stays how you left it.
  const [sidebarOpen, setSidebarOpen] = useState(() => loadSidebarPrefs().open);
  const [deck, setDeck] = useState<DeckId>(() => loadSidebarPrefs().deck);
  useEffect(() => saveSidebarPrefs({ open: sidebarOpen, deck }), [sidebarOpen, deck]);
  // A click in the Navigator: move to that heading, or select that equation, and scroll it into view.
  const jump = (target: JumpTarget): void => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (target.kind === "heading") chain.setTextSelection(target.pos + 1);
    else chain.setNodeSelection(target.pos);
    chain.scrollIntoView().run();
  };
  const closeStart = useCallback(() => setStartOpen(false), []);
  // When the Start Center goes away, put the cursor back in the page so you can type at once.
  // (An effect, because the page is only `inert` until this render finishes.)
  useEffect(() => {
    if (!startOpen && editor) editor.commands.focus();
  }, [startOpen, editor]);
  // Opening or starting a note from anywhere (the File menu, Recent Documents,
  // the Start Center itself) ends the Start Center, so it never covers the note you just opened.
  const thenLeaveStart = (done: Promise<boolean>): void => {
    done.then((went) => went && closeStart()).catch((err: unknown) => console.error("Could not open the note", err));
  };
  const run = (id: AppCommandId): void => {
    if (id === "file.startCenter") setStartOpen(true);
    else if (id === "file.new") thenLeaveStart(note.newNote());
    else if (id === "view.sidebar") setSidebarOpen((open) => !open);
    else if (id === "view.navigator") {
      // Like Writer's F5: show the Navigator deck, opening the sidebar if it was hidden.
      setDeck("navigator");
      setSidebarOpen(true);
    }
    else if (id === "file.open") thenLeaveStart(note.openNote(null));
    else note.run(id);
  };
  const recent = { ...note.recent, open: (path: string) => thenLeaveStart(note.openNote(path)) };
  useAppMenu(editor, theme, setTheme, run, recent);

  return (
    <>
      {/* inert: while the Start Center is open, the page underneath can't take focus or keys. */}
      <div className="app" inert={startOpen}>
        <BrandBar />
        {editor && <FormattingToolbar editor={editor} mode={mode} />}
        <div className="app__body">
          <main className="app__document">
            <Page>
              <EditorContent editor={editor} />
            </Page>
          </main>
          {sidebarOpen && <Sidebar deck={deck} onDeck={setDeck} outline={outline} onJump={jump} />}
        </div>
        <StatusBar stats={stats} mode={mode} />
      </div>
      {startOpen && note.files && (
        <StartCenter
          files={note.files}
          recentPaths={note.recent.entries.map((e) => e.path)}
          onOpen={note.openNote}
          onNew={note.newNote}
          onClose={closeStart}
        />
      )}
    </>
  );
}
