import { EditorContent } from "@tiptap/react";
import { useDocumentStats } from "../editor/useDocumentStats";
import { useNoteEditor } from "../editor/useNoteEditor";
import { useTheme } from "../theme/useTheme";
import { FormattingToolbar } from "../ui/FormattingToolbar";
import { Page } from "../ui/Page";
import { StatusBar } from "../ui/StatusBar";
import "../ui/Note.css";
import "./App.css";

export function App() {
  const { theme, toggleTheme } = useTheme();
  const editor = useNoteEditor();
  const stats = useDocumentStats(editor);

  return (
    <div className="app">
      {editor && <FormattingToolbar editor={editor} />}
      <main className="app__document">
        <Page>
          <EditorContent editor={editor} />
        </Page>
      </main>
      <StatusBar stats={stats} theme={theme} onToggleTheme={toggleTheme} />
    </div>
  );
}
