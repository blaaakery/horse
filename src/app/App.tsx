import { EditorContent } from "@tiptap/react";
import { useNoteEditor } from "../editor/useNoteEditor";
import { useTheme } from "../theme/useTheme";
import { Page } from "../ui/Page";
import { StatusBar } from "../ui/StatusBar";
import "../ui/Note.css";
import "./App.css";

export function App() {
  const { theme, toggleTheme } = useTheme();
  const editor = useNoteEditor();

  return (
    <div className="app">
      <main className="app__document">
        <Page>
          <EditorContent editor={editor} />
        </Page>
      </main>
      <StatusBar theme={theme} onToggleTheme={toggleTheme} />
    </div>
  );
}
