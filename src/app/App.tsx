import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { EditorContent } from "@tiptap/react";
import { useDocumentStats } from "../editor/useDocumentStats";
import { useMathMode } from "../editor/useMathMode";
import { SCROLL_PROPS, useNoteEditor } from "../editor/useNoteEditor";
import { useOutline } from "../editor/useOutline";
import { ACTIONS, type ActionId } from "../editor/actions";
import { insertMath } from "../editor/insertMath";
import { pickImage } from "../editor/image";
import { setMathSettings } from "../math/mathSettings";
import { useTheme } from "../theme/useTheme";
import { BrandBar } from "../ui/BrandBar";
import { FindBar } from "../ui/FindBar";
import { FocusBar } from "../ui/FocusBar";
import { FormattingToolbar } from "../ui/FormattingToolbar";
import { Page } from "../ui/Page";
import { PageFacts } from "../ui/PageInfo";
import { Pane } from "../ui/Pane";
import type { JumpTarget } from "../ui/Navigator";
import { Sidebar, type DeckId } from "../ui/Sidebar";
import { StartCenter } from "../ui/StartCenter";
import { StatusBar } from "../ui/StatusBar";
import { Modal } from "../ui/Modal";
import { CharacterDialog } from "../ui/dialogs/CharacterDialog";
import { CommentDialog } from "../ui/dialogs/CommentDialog";
import { HelpDialog } from "../ui/dialogs/HelpDialog";
import { LinkDialog } from "../ui/dialogs/LinkDialog";
import { PageStyleDialog } from "../ui/dialogs/PageStyleDialog";
import { ParagraphDialog } from "../ui/dialogs/ParagraphDialog";
import { SettingsDialog } from "../ui/dialogs/SettingsDialog";
import { ShortcutsDialog } from "../ui/dialogs/ShortcutsDialog";
import { SpecialCharacterDialog } from "../ui/dialogs/SpecialCharacterDialog";
import { TableDialog } from "../ui/dialogs/TableDialog";
import { WordCountDialog } from "../ui/dialogs/WordCountDialog";
import { currentLatex, printNote, setWindowFullScreen } from "./commands";
import { inTauri } from "./inTauri";
import { PAPER, loadPrefs, savePrefs, stepZoom, type Prefs } from "./prefs";
import { loadSidebarPrefs, saveSidebarPrefs } from "./sidebarPrefs";
import type { AppCommandId } from "./menuSpec";
import { useAppMenu } from "./useAppMenu";
import { useDocument } from "./useDocument";
import "../ui/Note.css";
import "./App.css";

declare global {
  interface Window {
    /** Runs a menu command (plain browser only; for Playwright). */
    __horseRun?: (id: AppCommandId) => void;
    /** Runs an editor action (Format, Table…) the way the menu would (plain browser only). */
    __horseAction?: (id: ActionId) => void;
  }
}

/** The dialogs a menu item can open (one at a time). */
type DialogId =
  | "settings"
  | "wordCount"
  | "shortcuts"
  | "help"
  | "specialCharacter"
  | "hyperlink"
  | "comment"
  | "table"
  | "character"
  | "paragraph"
  | "pageStyle"
  | "notice";

export function App() {
  const { theme, setTheme } = useTheme();
  const editor = useNoteEditor();
  const stats = useDocumentStats(editor);
  const mode = useMathMode(editor);
  const outline = useOutline(editor);
  const note = useDocument(editor);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const setPrefs = (next: Prefs) => {
    setPrefsState(next);
    savePrefs(next);
  };
  // The barn (the Start Center) opens with the app, unless Settings says not to.
  // (In a plain browser it's off unless you add ?start to the address, so the
  // editor tests start on the page.)
  const [startOpen, setStartOpen] = useState(
    () => (inTauri() && loadPrefs().openBarnOnLaunch) || new URLSearchParams(location.search).has("start"),
  );
  // The sidebar is open at first, like Writer, and then stays how you left it.
  const [sidebarOpen, setSidebarOpen] = useState(() => loadSidebarPrefs().open);
  const [deck, setDeck] = useState<DeckId>(() => loadSidebarPrefs().deck);
  useEffect(() => saveSidebarPrefs({ open: sidebarOpen, deck }), [sidebarOpen, deck]);
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const [notice, setNotice] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  // Focus mode (View ▸ Full Screen): the page alone. Words are counted from when it started.
  const [focus, setFocus] = useState<{ wordsAtStart: number } | null>(null);
  const enterFocus = () => {
    setFocus({ wordsAtStart: stats.words });
    void setWindowFullScreen(true).catch(failed("Full screen"));
  };
  const exitFocus = useCallback(() => {
    setFocus(null);
    void setWindowFullScreen(false).catch((err: unknown) => console.error("Leaving full screen failed", err));
    editor?.commands.focus();
  }, [editor]);
  const closeDialog = useCallback(() => setDialog(null), []);
  // When a dialog closes, the cursor goes back to the page so you can type at
  // once. (An effect, because the dialog has to be gone first: focusing while
  // it's still there loses the focus when it's removed.)
  useEffect(() => {
    if (dialog === null && editor && !editor.isDestroyed && !startOpen) editor.commands.focus();
  }, [dialog, editor]); // eslint-disable-line react-hooks/exhaustive-deps
  const tell = (text: string) => {
    setNotice(text);
    setDialog("notice");
  };

  // The Math panel's switches, for the math fields (which live outside React).
  useEffect(
    () =>
      setMathSettings({
        autocomplete: prefs.mathAutocomplete,
        italicVariables: prefs.mathItalicVariables,
        uprightFunctions: prefs.mathUprightFunctions,
      }),
    [prefs.mathAutocomplete, prefs.mathItalicVariables, prefs.mathUprightFunctions],
  );

  // Spelling (Tools ▸ Check Spelling While Typing) is an attribute on the page.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setOptions({
      editorProps: { ...SCROLL_PROPS, attributes: { class: "note", "aria-label": "Document", spellcheck: String(prefs.spellcheck) } },
    });
  }, [editor, prefs.spellcheck]);

  // A click in the Navigator: move to that heading, or select that equation, and scroll it into view.
  const jump = (target: JumpTarget): void => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (target.kind === "heading") chain.setTextSelection(target.pos + 1);
    else if (target.kind === "comment") chain.setTextSelection({ from: target.from, to: target.to });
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
  const failed = (what: string) => (err: unknown) => {
    console.error(`${what} failed`, err);
    tell(`${what} didn’t work: ${err instanceof Error ? err.message : String(err)}`);
  };
  const showMathDeck = () => {
    setDeck("math");
    setSidebarOpen(true);
  };

  const run = (id: AppCommandId): void => {
    switch (id) {
      case "file.startCenter":
        return setStartOpen(true);
      case "file.new":
        return thenLeaveStart(note.newNote());
      case "file.open":
        return thenLeaveStart(note.openNote(null));
      case "file.print":
        return void printNote(prefs).catch(failed("Printing"));
      case "view.sidebar":
        return setSidebarOpen((open) => !open);
      case "view.navigator":
        // Like Writer's F5: show the Navigator deck, opening the sidebar if it was hidden.
        setDeck("navigator");
        return setSidebarOpen(true);
      case "view.formattingMarks":
        return setPrefs({ ...prefs, formattingMarks: !prefs.formattingMarks });
      case "view.zoomIn":
        return setPrefs({ ...prefs, zoom: stepZoom(prefs.zoom, 1) });
      case "view.zoomOut":
        return setPrefs({ ...prefs, zoom: stepZoom(prefs.zoom, -1) });
      case "view.zoomReset":
        return setPrefs({ ...prefs, zoom: 100 });
      case "view.fullScreen":
        return focus ? exitFocus() : enterFocus();
      case "tools.spelling":
        return setPrefs({ ...prefs, spellcheck: !prefs.spellcheck });
      case "edit.find":
        return setFindOpen(true);
      case "insert.image":
        if (editor) {
          void pickImage().then((img) => {
            if (img) editor.chain().focus().insertImage(img).run();
          });
        }
        return;
      case "math.copyLatex": {
        const latex = editor && currentLatex(editor);
        if (latex === null || latex === undefined) return tell("Put the cursor in a formula (or select one) first.");
        return void navigator.clipboard.writeText(latex).catch(failed("Copying"));
      }
      case "math.dictionary":
        return showMathDeck();
      case "app.settings":
        return setDialog("settings");
      case "tools.wordCount":
        return setDialog("wordCount");
      case "help.shortcuts":
        return setDialog("shortcuts");
      case "help.guide":
        return setDialog("help");
      case "insert.specialCharacter":
        return setDialog("specialCharacter");
      case "insert.hyperlink":
        return setDialog("hyperlink");
      case "insert.comment":
        return setDialog("comment");
      case "insert.table":
        return setDialog("table");
      case "format.character":
        return setDialog("character");
      case "format.paragraph":
        return setDialog("paragraph");
      case "format.pageStyle":
        return setDialog("pageStyle");
      default:
        return note.run(id);
    }
  };
  const recent = { ...note.recent, open: (path: string) => thenLeaveStart(note.openNote(path)) };
  useAppMenu(editor, theme, setTheme, run, recent);
  // Browser tests have no native menu: they run menu commands through this.
  // Never set inside the app.
  useEffect(() => {
    if (inTauri()) return;
    window.__horseRun = run;
    window.__horseAction = (id) => {
      if (editor) ACTIONS[id].run(editor);
    };
  });

  // Page Style and zoom, as CSS variables the page reads (Page.css).
  const paper = PAPER[prefs.paper];
  const pageVars = {
    "--horse-page-width": `${Math.round(paper.widthIn * 96)}px`,
    "--horse-page-height": `${Math.round(paper.heightIn * 96)}px`,
    "--horse-page-margin": `${prefs.marginInches * 96}px`,
  } as CSSProperties;

  return (
    <>
      {/* inert: while the Start Center is open, the page underneath can't take focus or keys. */}
      <div
        className={[
          "app",
          prefs.formattingMarks && "app--marks",
          focus && "app--focus",
          focus && prefs.focusDim && "app--dim",
        ]
          .filter(Boolean)
          .join(" ")}
        inert={startOpen}
      >
        {editor && focus && (
          <FocusBar
            editor={editor}
            mode={mode}
            words={stats.words}
            wordsAtStart={focus.wordsAtStart}
            dim={prefs.focusDim}
            onDim={(dim) => setPrefs({ ...prefs, focusDim: dim })}
            onExit={exitFocus}
          />
        )}
        <BrandBar onBarn={() => setStartOpen(true)} />
        {editor && <FormattingToolbar editor={editor} mode={mode} />}
        {editor && findOpen && <FindBar editor={editor} onClose={() => setFindOpen(false)} />}
        <div className="app__body">
          {/* Direction c (D-029): the page on the left, structure over scratch on the right. */}
          <Pane
            name="page"
            className="app__pagepane"
            info={
              <span>
                {stats.page} of {stats.pages}
              </span>
            }
            end={editor && <PageFacts editor={editor} mode={mode} />}
          >
            <main
              className="app__document"
              style={pageVars}
              // A click in the empty space around or under the note puts the caret at its end.
              onMouseDown={(e) => {
                if (e.target !== e.currentTarget || !editor) return;
                e.preventDefault();
                editor.chain().focus("end").scrollIntoView().run();
              }}
            >
              <div className="app__zoom" style={{ zoom: prefs.zoom / 100 }}>
                <Page>
                  <EditorContent editor={editor} />
                </Page>
              </div>
            </main>
          </Pane>
          <div className="app__panes">
            <Pane name="structure" className="app__structure" end={<span>read only</span>}>
              <p className="pane__empty">put the caret in a formula to see its parts here.</p>
            </Pane>
            <Pane name="scratch" className="app__scratch" end={<span>not saved</span>}>
              <p className="pane__empty">a calculator that types like the page. coming next.</p>
            </Pane>
          </div>
          {sidebarOpen && (
            <Sidebar
              deck={deck}
              onDeck={setDeck}
              outline={outline}
              onJump={jump}
              onInsertMath={(entry) => editor && insertMath(editor, entry.trigger)}
              editor={editor}
              mode={mode}
              prefs={prefs}
              onPrefs={setPrefs}
            />
          )}
        </div>
        <StatusBar stats={stats} mode={mode} zoom={prefs.zoom} />
      </div>
      {startOpen && note.files && (
        <StartCenter
          files={note.files}
          recentPaths={note.recent.entries.map((e) => e.path)}
          onOpen={note.openNote}
          onNew={note.newNote}
          onClose={closeStart}
          currentPath={note.state.path}
          onForget={note.recent.forget}
        />
      )}
      {dialog === "settings" && (
        <SettingsDialog prefs={prefs} onPrefs={setPrefs} theme={theme} onTheme={setTheme} onClose={closeDialog} />
      )}
      {dialog === "pageStyle" && <PageStyleDialog prefs={prefs} onPrefs={setPrefs} onClose={closeDialog} />}
      {dialog === "shortcuts" && <ShortcutsDialog onClose={closeDialog} />}
      {dialog === "help" && (
        <HelpDialog
          onClose={closeDialog}
          onMathGuide={() => {
            closeDialog();
            showMathDeck();
          }}
        />
      )}
      {dialog === "notice" && (
        <Modal title="horse" onClose={closeDialog}>
          <p className="modal__note">{notice}</p>
        </Modal>
      )}
      {editor && dialog === "wordCount" && <WordCountDialog editor={editor} onClose={closeDialog} />}
      {editor && dialog === "specialCharacter" && (
        <SpecialCharacterDialog onPick={(c) => editor.chain().focus().insertContent(c).run()} onClose={closeDialog} />
      )}
      {editor && dialog === "hyperlink" && <LinkDialog editor={editor} onClose={closeDialog} />}
      {editor && dialog === "comment" && <CommentDialog editor={editor} onClose={closeDialog} />}
      {editor && dialog === "table" && <TableDialog editor={editor} onClose={closeDialog} />}
      {editor && dialog === "character" && <CharacterDialog editor={editor} onClose={closeDialog} />}
      {editor && dialog === "paragraph" && <ParagraphDialog editor={editor} onClose={closeDialog} />}
    </>
  );
}
