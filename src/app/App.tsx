import { EditorContent } from "@tiptap/react";
import { useDocumentStats } from "../editor/useDocumentStats";
import { useMathMode } from "../editor/useMathMode";
import { useNoteEditor } from "../editor/useNoteEditor";
import { useTheme } from "../theme/useTheme";
import { FormattingToolbar } from "../ui/FormattingToolbar";
import { Page } from "../ui/Page";
import { StatusBar } from "../ui/StatusBar";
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
  useAppMenu(editor, theme, setTheme, note.run, note.recent);

  return (
    <div className="app">
      {editor && <FormattingToolbar editor={editor} mode={mode} />}
      <main className="app__document">
        <Page>
          <EditorContent editor={editor} />
        </Page>
      </main>
      <StatusBar stats={stats} mode={mode} />
    </div>
  );
}
