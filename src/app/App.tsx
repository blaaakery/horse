import { useCallback, useState } from "react";
import { EditorContent } from "@tiptap/react";
import { useDocumentStats } from "../editor/useDocumentStats";
import { useMathMode } from "../editor/useMathMode";
import { useNoteEditor } from "../editor/useNoteEditor";
import { useTheme } from "../theme/useTheme";
import { FormattingToolbar } from "../ui/FormattingToolbar";
import { Page } from "../ui/Page";
import { StartCenter } from "../ui/StartCenter";
import { StatusBar } from "../ui/StatusBar";
import { inTauri } from "./inTauri";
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
  const note = useDocument(editor);
  // The Start Center opens with the app. (In a plain browser it's off unless
  // you add ?start to the address, so the editor tests start on the page.)
  const [startOpen, setStartOpen] = useState(() => inTauri() || new URLSearchParams(location.search).has("start"));
  const closeStart = useCallback(() => setStartOpen(false), []);
  const run = (id: AppCommandId): void => (id === "file.startCenter" ? setStartOpen(true) : note.run(id));
  useAppMenu(editor, theme, setTheme, run, note.recent);

  return (
    <>
      {/* inert: while the Start Center is open, the page underneath can't take focus or keys. */}
      <div className="app" inert={startOpen}>
        {editor && <FormattingToolbar editor={editor} mode={mode} />}
        <main className="app__document">
          <Page>
            <EditorContent editor={editor} />
          </Page>
        </main>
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
