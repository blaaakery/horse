import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { EditorContent } from "@tiptap/react";
import { useDocumentStats } from "../editor/useDocumentStats";
import { useSelectedBlock } from "../editor/useSelectedBlock";
import { useMathLock, useMathMode } from "../editor/useMathMode";
import { SCROLL_PROPS, useNoteEditor } from "../editor/useNoteEditor";
import { useOutline } from "../editor/useOutline";
import { ACTIONS, type ActionId } from "../editor/actions";
import { insertMath } from "../editor/insertMath";
import { pickImage } from "../editor/image";
import { openEquationReference } from "../editor/referenceList";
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
import { Sidebar, TabStrip, type ColumnView } from "../ui/Sidebar";
import { ScratchPane } from "../ui/ScratchPane";
import { FileNotice } from "../ui/FileNotice";
import { StructurePane } from "../ui/StructurePane";
import { StartCenter } from "../ui/StartCenter";
import { Splitter } from "../ui/Splitter";
import { StatusBar } from "../ui/StatusBar";
import { focusTimer } from "../ui/focusTimer";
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
import { TemplatesDialog, type TemplateContent } from "../ui/dialogs/TemplatesDialog";
import { SaveTemplateDialog } from "../ui/dialogs/SaveTemplateDialog";
import { TableDialog } from "../ui/dialogs/TableDialog";
import { WordCountDialog } from "../ui/dialogs/WordCountDialog";
import { copyPng, copyText } from "./clipboard";
import { sendToScratch } from "../scratch/scratch";
import { formulaToPng } from "../math/formulaImage";
import { noteSymbols } from "../math/symbols";
import { currentLatex, printNote, setWindowFullScreen } from "./commands";
import { inTauri } from "./inTauri";
import { PAPER, loadPrefs, savePrefs, stepZoom, type Prefs } from "./prefs";
import {
  COLUMN_MAX,
  COLUMN_MIN,
  DEFAULT_LAYOUT,
  STRUCTURE_MAX,
  STRUCTURE_MIN,
  loadLayout,
  pickTab,
  saveLayout,
  showView,
  toggleBench,
  type LayoutPrefs,
} from "./layoutPrefs";
import type { AppCommandId } from "./menuSpec";
import { useAppMenu } from "./useAppMenu";
import { useDocument } from "./useDocument";
import { useOpenedFiles } from "./useOpenedFiles";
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
  | "templates"
  | "saveTemplate"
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
  // The right column (structure and scratch, or a deck) stays how you left it.
  const [layout, setLayout] = useState<LayoutPrefs>(loadLayout);
  useEffect(() => saveLayout(layout), [layout]);
  // While a graph or diagram is selected, the column shows its settings, then
  // goes back to what it showed before. Picking a tab yourself wins.
  const blockSelected = useSelectedBlock(editor);
  const [peekOff, setPeekOff] = useState(false);
  if (!blockSelected && peekOff) setPeekOff(false);
  const shown = blockSelected && !peekOff ? "properties" : layout.view;
  const pick = (view: ColumnView) => {
    setPeekOff(true);
    setLayout((l) => pickTab({ ...l, view: shown }, view));
  };
  const show = (change: (l: LayoutPrefs) => LayoutPrefs) => {
    setPeekOff(true);
    setLayout((l) => change({ ...l, view: shown }));
  };
  const locked = useMathLock(editor);
  const structureBox = useRef<HTMLDivElement>(null);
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
  const showMathDeck = () => show((l) => showView(l, "math"));

  /** Start a new note from a template. It's an edit, so it's saved like anything you type. */
  const startFromTemplate = (t: TemplateContent) => {
    closeDialog();
    thenLeaveStart(
      note.newNote().then((ok) => {
        if (!ok || !editor) return ok;
        editor.chain().setMeta("addToHistory", false).setContent(t.content).run();
        // Separately, so "start" means the start of the new content. Then show it from the top.
        editor.commands.focus("start", { scrollIntoView: false });
        editor.view.dom.closest(".pane__body")?.scrollTo(0, 0);
        t.symbols.forEach((s) => noteSymbols.put(s));
        return true;
      }),
    );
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
        return setLayout((l) => ({ ...l, open: !l.open }));
      case "view.navigator":
        // Like Writer's F5: show the Navigator deck, opening the column if it was hidden.
        return show((l) => showView(l, "navigator"));
      case "view.symbols":
        return show((l) => showView(l, "symbols"));
      case "view.structure":
        return show((l) => toggleBench(l, "structure"));
      case "view.scratch":
        return show((l) => toggleBench(l, "scratch"));
      case "view.toolbar":
        return setLayout((l) => ({ ...l, toolbar: !l.toolbar }));
      case "tools.focusTimer":
        return focusTimer.choose(true);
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
        return void copyText(latex).catch(failed("Copying"));
      }
      case "insert.reference":
        if (editor && !openEquationReference(editor)) tell("There are no equations yet. Type $$ on an empty line to make one.");
        return;
      case "math.copyImage": {
        const latex = editor && currentLatex(editor);
        if (!latex) return tell("Put the cursor in a formula (or select one) first.");
        return void formulaToPng(latex)
          .then((image) => copyPng(image.png))
          .catch(failed("Copying"));
      }
      case "math.toScratch": {
        const latex = editor && currentLatex(editor);
        if (!latex) return tell("Put the cursor in a formula (or select one) first.");
        show((l) => ({ ...showView(l, "bench"), scratch: true }));
        return sendToScratch(latex);
      }
      case "file.newFromTemplate":
        return setDialog("templates");
      case "file.saveAsTemplate":
        return setDialog("saveTemplate");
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
  useOpenedFiles(note.files !== null, recent.open);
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
        {editor && layout.toolbar && <FormattingToolbar editor={editor} />}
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
          {editor && layout.open && (
            <>
              <Splitter
                label="Right column width"
                orientation="vertical"
                size={() => layout.width}
                min={COLUMN_MIN}
                max={COLUMN_MAX}
                grows={-1}
                onSize={(width) => setLayout((l) => ({ ...l, width }))}
                onReset={() => setLayout((l) => ({ ...l, width: DEFAULT_LAYOUT.width }))}
              />
              <div className="app__column" style={{ width: layout.width }}>
                {shown === "bench" ? (
                  <>
                    {layout.structure && (
                      <div
                        ref={structureBox}
                        className={[
                          "app__structurebox",
                          !layout.scratch && "app__structurebox--alone",
                          layout.structureHeight !== null && "app__structurebox--sized",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        style={layout.scratch && layout.structureHeight !== null ? { height: layout.structureHeight } : undefined}
                      >
                        <StructurePane editor={editor} onSymbols={() => run("view.symbols")} />
                      </div>
                    )}
                    {layout.structure && layout.scratch && (
                      <Splitter
                        label="Structure pane height"
                        orientation="horizontal"
                        size={() => structureBox.current?.offsetHeight ?? STRUCTURE_MIN}
                        min={STRUCTURE_MIN}
                        max={STRUCTURE_MAX}
                        grows={1}
                        onSize={(structureHeight) => setLayout((l) => ({ ...l, structureHeight }))}
                        onReset={() => setLayout((l) => ({ ...l, structureHeight: null }))}
                      />
                    )}
                    {layout.scratch && <ScratchPane editor={editor} />}
                  </>
                ) : (
                  <Sidebar
                    deck={shown}
                    outline={outline}
                    onJump={jump}
                    onInsertMath={(entry) => insertMath(editor, entry.trigger)}
                    editor={editor}
                    mode={mode}
                    prefs={prefs}
                    onPrefs={setPrefs}
                  />
                )}
              </div>
            </>
          )}
          <TabStrip view={layout.open ? shown : null} onPick={pick} />
        </div>
        <StatusBar
          stats={stats}
          mode={mode}
          locked={locked}
          editor={editor}
          saved={!note.state.dirty}
          zoom={prefs.zoom}
          onZoomReset={() => run("view.zoomReset")}
        />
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
          onTemplates={() => setDialog("templates")}
          onSave={note.saveNow}
        />
      )}
      {note.state.notice && <FileNotice text={note.state.notice} onClose={note.dismissNotice} />}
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
      {dialog === "templates" && <TemplatesDialog onPick={startFromTemplate} onClose={closeDialog} />}
      {editor && dialog === "saveTemplate" && (
        <SaveTemplateDialog content={editor.getJSON()} symbols={noteSymbols.getSnapshot()} noteName={note.state.name} onClose={closeDialog} />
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
